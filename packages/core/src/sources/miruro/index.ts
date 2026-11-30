// Miruro (miruro.cx) — JSON API keyed by AniList IDs; only its own storage ("icarus"). Recon notes: ./README.md
import { gunzipSync } from 'node:zlib'
import { langCode } from '../../extractors/lang.ts'
import type { Fetcher } from '../../fetch/index.ts'
import { checkHealth } from '../health.ts'
import type { Episode, SearchResult, Server, Source, SourceDefinition, Subtitle } from '../types.ts'

const BASE = 'https://www.miruro.cx'
const BODY_KEY = new TextEncoder().encode('miruro/catalog')
const MAX_BYTES = 64 << 20
const SHOW_ID = /^[\w-]{32}$/
const TYPES: Record<string, string> = { TV_SHORT: 'TV', MUSIC: 'SPECIAL' }
/** The first hex digit of a subtitle file's name is its format; the API's own `format` always says "vtt". */
const SUB_FORMATS: Record<string, Subtitle['format']> = { 3: 'ass', 4: 'vtt', 5: 'srt' }
/** Labels langCode() doesn't know ("Middle English" is how the site marks tracks with honorifics). */
const LABELS: [string, string][] = [
  ['Middle English', 'en'],
  ['Bahasa Indonesia', 'id'],
  ['Tieng Viet', 'vi'],
]

interface ApiAnime {
  id: string
  external_ids: { anilist?: string[] }
  title: { romaji: string | null; english: string | null; native: string | null }
  format: string | null
  season_year: number | null
  episode_count: number | null
  /** `raw` = aired. `sub` and `dub` can be null for shows that have both, so they are no use. */
  episode_counts: { raw: number | null }
  is_adult: boolean
}

interface ApiEpisode {
  episode_number: number
  title: string | null
}

interface ApiRange {
  start: number
  end: number
}

interface ApiProvider {
  provider: string
  servers: { server: string; headers: Record<string, string> | null; streams: { url: string; format: string }[] }[]
  subtitles?: { label: string; file: string; default: boolean }[]
  intro?: ApiRange | null
  outro?: ApiRange | null
}

export interface ApiPlay {
  tracks: { track: string; providers: ApiProvider[] }[]
}

/** API bodies are gzipped JSON, XOR'd with a fixed key. */
export function decodeBody(bytes: Uint8Array): unknown {
  const plain = bytes.map((b, i) => b ^ (BODY_KEY[i % BODY_KEY.length] as number))
  return JSON.parse(gunzipSync(plain, { maxOutputLength: MAX_BYTES }).toString())
}

const mainTitle = (a: ApiAnime) => a.title.romaji ?? a.title.english ?? a.title.native ?? a.id
const anilistId = (a: ApiAnime) => Number(a.external_ids.anilist?.[0]) || undefined

/** The catalog is AniList-wide: entries with nothing aired are left out, and so are adult ones. */
export function parseAnime(list: ApiAnime[]): SearchResult[] {
  return list
    .filter((a) => !a.is_adult && !!a.episode_counts.raw)
    .map((a) => {
      const title = mainTitle(a)
      return {
        id: a.id,
        title,
        altTitles: [a.title.english, a.title.native].filter((t): t is string => !!t && t !== title),
        type: a.format ? (TYPES[a.format] ?? a.format) : undefined,
        year: a.season_year ?? undefined,
        episodes: a.episode_count ?? a.episode_counts.raw ?? undefined,
        anilistId: anilistId(a),
      }
    })
}

/** The list also has unaired episodes, and specials numbered from 20001: both are beyond the aired count. */
export function parseEpisodes(showId: string, list: ApiEpisode[], aired: number): Episode[] {
  return list
    .filter((e) => e.episode_number <= aired)
    .map((e) => ({
      number: e.episode_number,
      title: e.title ?? undefined,
      id: `${showId}/${e.episode_number}`,
    }))
    .sort((a, b) => a.number - b.number)
}

function serverName(server: string): string {
  if (server.includes('cloudflare')) return 'Cloudflare'
  const vault = server.match(/^vault-(\d+)/)?.[1]
  return vault ? `Vault ${vault}` : 'Icarus'
}

export function parseSubtitles(list: NonNullable<ApiProvider['subtitles']>, streamUrl: string): Subtitle[] {
  const subs = list.flatMap((s) => {
    const path = new URL(s.file).pathname
    const format = SUB_FORMATS[path.match(/^\/a\/([0-9a-f])/)?.[1] ?? '']
    if (!format) return []
    // every edge serves every file: take it from the server's own, so it doesn't depend on another one
    const url = new URL(path, streamUrl).href
    const lang = LABELS.find(([l]) => s.label.startsWith(l))?.[1] ?? langCode(s.label)
    return [{ lang, label: s.label, url, format, marked: s.default }]
  })
  const main =
    subs.find((s) => s.marked) ??
    subs.find((s) => s.lang === 'en' && !/forced|signs/i.test(s.label)) ??
    subs.find((s) => s.lang === 'en')
  return subs.map((s) => ({ lang: s.lang, label: s.label, url: s.url, format: s.format, default: s === main }))
}

/** The servers of one track's icarus provider. They are edges of the same storage, in the site's order. */
export function parseTrack(play: ApiPlay, track: string): Server[] {
  const range = (r?: ApiRange | null) => (r && r.end > r.start ? r : undefined)
  const providers = play.tracks.filter((t) => t.track === track).flatMap((t) => t.providers)
  return providers
    .filter((p) => p.provider === 'icarus')
    .flatMap((p) =>
      p.servers.flatMap((s): Server[] => {
        const stream = s.streams.find((x) => x.format === 'hls')
        if (!stream) return []
        const headers = Object.fromEntries(new Headers(s.headers ?? {}))
        return [
          {
            name: serverName(s.server) + (track === 'sub' ? ' (hardsub)' : ''),
            upstream: 'miruro',
            streams: [{ url: stream.url, type: 'hls', quality: 'auto', headers }],
            subtitles: parseSubtitles(p.subtitles ?? [], stream.url),
            intro: range(p.intro),
            outro: range(p.outro),
          },
        ]
      }),
    )
}

const audioLangs = (master: string) =>
  [...master.matchAll(/^#EXT-X-MEDIA:.*TYPE=AUDIO.*?LANGUAGE="([^"]+)"/gm)].map((m) => m[1] as string)

export function createMiruro(fetcher: Fetcher): Source {
  const api = async <T>(path: string): Promise<T> => {
    const res = await fetcher.request(`${BASE}/api${path}`)
    if (res.status !== 200) {
      await res.body.cancel()
      throw new Error(`miruro: HTTP ${res.status} for ${path}`)
    }
    try {
      return decodeBody(await res.body.bytes()) as T
    } catch (e) {
      throw new Error(`miruro: unreadable reply for ${path} (encoding changed?): ${(e as Error).message}`)
    }
  }

  const catalog = async (query: string) => parseAnime((await api<{ data: ApiAnime[] }>(`/v1/anime?${query}`)).data)

  /** All edges serve the same playlist, so one that answers tells the audio of the whole track. */
  async function master(servers: Server[]): Promise<string> {
    let error = ''
    // the vaults come last and have a fixed host, which the host rule covers
    for (const { name, streams } of servers.toReversed()) {
      try {
        const st = streams[0] as Server['streams'][number]
        const res = await fetcher.request(st.url, { headers: st.headers, untrusted: true, retry: false })
        const text = await res.body.text()
        if (res.status === 200 && text.startsWith('#EXTM3U')) return text
        error = `${name}: HTTP ${res.status}`
      } catch (e) {
        error = `${name}: ${(e as Error).message}`
      }
    }
    throw new Error(`no server answers (${error})`)
  }

  return {
    id: 'miruro',
    name: 'Miruro',
    baseUrl: BASE,
    kind: 'host',
    upstreams: ['miruro'],

    search: (query) => catalog(`q=${encodeURIComponent(query)}&limit=15`),

    async lookup({ anilistId }) {
      const found = await catalog(`anilist_id_in=${anilistId}&limit=100`)
      return found.find((r) => r.anilistId === anilistId) ?? null
    },

    async getShow(id) {
      if (!SHOW_ID.test(id)) throw new Error(`miruro: bad show id "${id}"`)
      const anime = await api<ApiAnime>(`/v1/anime/${id}`)
      const { data } = await api<{ data: ApiEpisode[] }>(`/v1/anime/${id}/episodes?limit=10000`)
      return {
        id,
        title: mainTitle(anime),
        episodes: parseEpisodes(id, data, anime.episode_counts.raw ?? 0),
        anilistId: anilistId(anime),
      }
    },

    episodeId: (showId, n) => `${showId}/${n}`,

    async getStreams(episodeId, { audio = 'sub' } = {}) {
      const [id = '', n = ''] = episodeId.split('/')
      if (!SHOW_ID.test(id) || !/^\d+$/.test(n)) {
        throw new Error(`miruro: bad episode id "${episodeId}" (want <show id>/<episode>)`)
      }
      const play = await api<ApiPlay>(`/v1/anime/${id}/episodes/${n}/play`)
      const servers: Server[] = []
      const errors: string[] = []
      for (const track of audio === 'dub' ? ['dub'] : ['ssub', 'sub']) {
        const found = parseTrack(play, track)
        if (!found.length) continue
        try {
          const langs = audioLangs(await master(found))
          const lang = langs.find((l) => l.startsWith(audio === 'dub' ? 'en' : 'ja'))
          if (audio === 'dub' && langs.length && !lang) throw new Error('no English audio')
          for (const s of found) for (const st of s.streams) if (lang) st.audioLang = lang
          servers.push(...found)
        } catch (e) {
          errors.push(`${track}: ${(e as Error).message}`)
        }
      }
      if (!servers.length) {
        throw new Error(`miruro: no ${audio} on its own storage for ${episodeId} ${errors.join('; ')}`.trim())
      }
      return { servers }
    },

    health: () => checkHealth(fetcher, `${BASE}/api/v1/anime?anilist_id_in=21&limit=100`),
  }
}

export const miruro: SourceDefinition = {
  id: 'miruro',
  name: 'Miruro',
  hostRules: [
    {
      match: 'miruro.cx',
      rateLimit: { requests: 1, perMs: 1000 },
      concurrency: 2,
      headers: { 'sec-fetch-site': 'same-origin' }, // the API answers 403 without it
    },
    { match: 'keeply.top', rateLimit: { requests: 1, perMs: 1000 }, concurrency: 2 },
  ],
  create: createMiruro,
}
