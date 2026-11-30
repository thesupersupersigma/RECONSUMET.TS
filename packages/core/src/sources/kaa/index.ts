// KickAssAnime (kaa.lt) — JSON API, own player and CDN (krussdomi.com). Recon notes: ./README.md
import { langCode } from '../../extractors/lang.ts'
import type { Fetcher } from '../../fetch/index.ts'
import { checkHealth } from '../health.ts'
import type { Episode, SearchResult, Server, Source, SourceDefinition, Subtitle } from '../types.ts'

const BASE = 'https://kaa.lt'
const PLAYER = 'https://krussdomi.com'
const HEADERS = { referer: `${PLAYER}/`, origin: PLAYER }
const TYPES: Record<string, string> = { tv: 'TV', tv_short: 'TV', movie: 'MOVIE', ova: 'OVA', ona: 'ONA' }
/** The original audio of a show is the first of these it has (with its `LANGUAGE` codes in the masters). */
const ORIGINAL: Record<string, string[]> = { 'ja-JP': ['jpn'], 'zh-CN': ['chi', 'zho'], 'ko-KR': ['kor'] }
const DUB = 'en-US'
/** BirdStream (DASH) is left out: its manifests are all 404. */
const SERVERS: Record<string, string> = { vidstream: 'VidStreaming', catstream: 'CatStream' }

interface ApiShow {
  slug: string
  title: string
  title_en?: string | null
  year?: number | null
  type?: string
  status?: string
  locales?: string[]
  genres?: string[]
  episode_count?: number | null
}

interface ApiEpisodes {
  /** An episode 0 comes as a string. */
  pages: { eps: (number | string)[] }[]
  result?: { slug: string; title?: string; episode_number: number; episode_string: string }[]
}

const original = (locales: string[] = []) => Object.keys(ORIGINAL).find((l) => locales.includes(l))
const clean = (title: string) => title.replace(/\s*\(uncensored\)\s*$/i, '')

/** Shows without any video (`locales: []`) stay in: they keep their titles from being matched to a sibling entry. */
export function parseSearch(shows: ApiShow[]): (SearchResult & { countFrom?: string })[] {
  const playable = new Set(shows.filter((s) => s.locales?.length).map((s) => clean(s.title)))
  return shows
    .filter((s) => !s.genres?.includes('Hentai'))
    .filter((s) => s.locales?.length || !playable.has(clean(s.title))) // the "(Uncensored)" twin has the video
    .map((s) => ({
      id: s.slug,
      title: clean(s.title),
      altTitles: s.title_en && s.title_en !== s.title ? [clean(s.title_en)] : [],
      type: s.type ? (TYPES[s.type] ?? 'SPECIAL') : 'UNKNOWN',
      year: s.year || undefined,
      episodes: s.type === 'movie' ? 1 : s.episode_count || undefined, // the site counts a movie's language versions
      // newer shows have episode_count 0: without the real number a season 2 could be matched into season 1
      countFrom:
        s.type !== 'movie' && !s.episode_count && s.status === 'finished_airing' ? original(s.locales) : undefined,
    }))
}

/** Astro island props: every value is `[0, value]` or `[1, array]`. */
function unwrap([kind, value]: [number, unknown?]): unknown {
  if (kind === 1) return (value as [number, unknown][]).map(unwrap)
  if (!value || typeof value !== 'object') return value
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, unwrap(v)]))
}

const absolute = (url: string) => url.replace(/^(?:https:)?\/+/, 'https://')

export function parsePlayer(html: string): { master: string; subtitles: Subtitle[] } {
  const props = [...html.matchAll(/\sprops="([^"]*)"/g)]
    .map((m) => m[1] as string)
    .find((p) => p.includes('&quot;manifest&quot;'))
  if (!props) throw new Error('kaa: no manifest on the player page (layout changed?)')
  const json = props
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
  const p = unwrap([0, JSON.parse(json.replace(/&amp;/g, '&'))]) as {
    manifest: string
    subtitles?: { language: string; name: string; src: string }[]
  }
  const master = absolute(p.manifest)
  if (!/^https:\/\/\w+\.krussdomi\.com\/.+\.m3u8$/.test(master)) throw new Error(`kaa: unexpected manifest ${master}`)
  const subtitles: Subtitle[] = []
  for (const s of p.subtitles ?? []) {
    if (!/\.(vtt|srt)$/.test(s.src)) continue
    const byCode = langCode(s.language)
    const lang = byCode === 'und' ? langCode(s.name) : byCode
    const first = lang === 'en' && !subtitles.some((x) => x.default)
    subtitles.push({ lang, label: s.name, url: absolute(s.src), format: 'vtt', default: first }) // .srt files are WebVTT too
  }
  return { master, subtitles }
}

/** Audio codes of a master; [] = muxed audio. */
export const audioLangs = (master: string) =>
  [...master.matchAll(/#EXT-X-MEDIA:TYPE=AUDIO[^\n]*LANGUAGE="([^"]+)"/g)].map((m) => m[1] as string)

const numbers = (list: ApiEpisodes) => list.pages.flatMap((p) => p.eps.map(Number))

export function parseEpisodes(slug: string, sub: ApiEpisodes, dub: ApiEpisodes): Episode[] {
  const inSub = new Set(numbers(sub))
  const inDub = new Set(numbers(dub))
  // shortcut: titles of the first 100 episodes only (one request per 100), page through if long shows need them
  const titles = new Map([...(dub.result ?? []), ...(sub.result ?? [])].map((e) => [e.episode_number, e.title]))
  const all = [...new Set([...inSub, ...inDub])].sort((a, b) => a - b)
  return all.map((number) => {
    const shown = all.length === 1 ? number || 1 : number // some movies are "episode 0"
    return {
      number: shown,
      title: titles.get(number) || undefined,
      id: `${slug}/${shown}`,
      // a listed episode can still have no server at all, which only its own page says
      sub: inSub.has(number) ? undefined : false,
      dub: inDub.has(number) ? undefined : false,
    }
  })
}

export function createKaa(fetcher: Fetcher): Source {
  const request = async (url: string, options?: Parameters<Fetcher['request']>[1]) => {
    const res = await fetcher.request(url, options)
    if (res.status === 200) return res.body
    await res.body.cancel()
    throw new Error(`kaa: HTTP ${res.status} for ${url}`)
  }
  const api = async <T>(path: string) => (await request(`${BASE}/api/${path}`)).json<T>()
  const list = (slug: string, locale: string, ep: string | number = 1) =>
    api<ApiEpisodes>(`show/${encodeURIComponent(slug)}/episodes?ep=${ep}&lang=${locale}`)

  async function server(src: string, wanted: string[], dub: boolean): Promise<Server> {
    const url = new URL(src)
    const name = SERVERS[url.searchParams.get('source') ?? '']
    if (url.origin !== PLAYER || !name) throw new Error(`kaa: unknown server ${src}`)
    const html = await (await request(src, { headers: { referer: `${BASE}/` } })).text()
    const { master, subtitles } = parsePlayer(html)
    const langs = audioLangs(await (await request(master, { headers: HEADERS })).text())
    const audioLang = langs.find((l) => wanted.includes(l))
    // muxed audio is always the original
    if (!audioLang && (dub || langs.length)) throw new Error(`kaa: ${name} has no ${wanted[0]} audio`)
    return {
      name,
      upstream: 'kaa',
      streams: [{ url: master, type: 'hls', quality: 'auto', headers: HEADERS, ...(audioLang ? { audioLang } : {}) }],
      subtitles,
    }
  }

  return {
    id: 'kaa',
    name: 'KickAssAnime',
    baseUrl: BASE,
    kind: 'host',
    upstreams: ['kaa'],
    corrections: {
      // both Final Chapters specials are one entry
      162314: {
        showId: 'attack-on-titan-final-season-the-final-chapters-e554',
        episodeOffset: 1,
        episodeRange: [2, 2],
      },
      // numbered 0 to 12; AniList counts the episode 0 as 1
      146065: {
        showId: 'mushoku-tensei-jobless-reincarnation-season-2-8c34',
        episodeOffset: -1,
        episodeRange: [0, 12],
      },
      19603: { showId: null }, // the search only finds its second season as a candidate that fits
    },

    async search(query) {
      const body = await request(`${BASE}/api/fsearch`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query: query.replace(/\s*×\s*/g, ' x '), page: 1 }), // "SPY×FAMILY" finds nothing
      })
      const { result } = await body.json<{ result: ApiShow[] }>()
      return Promise.all(
        parseSearch(result).map(async ({ countFrom, ...r }) => {
          if (countFrom) {
            const count = numbers(await list(r.id, countFrom)).filter((n) => n > 0 && Number.isInteger(n)).length
            r.episodes = count || undefined
          }
          return r
        }),
      )
    },

    async getShow(slug) {
      const show = await api<ApiShow>(`show/${encodeURIComponent(slug)}`)
      const locale = original(show.locales)
      const none: ApiEpisodes = { pages: [] }
      const [sub, dub] = await Promise.all([
        locale ? list(slug, locale) : none,
        show.locales?.includes(DUB) ? list(slug, DUB) : none,
      ])
      const episodes = parseEpisodes(slug, sub, dub)
      if (!episodes.length) throw new Error(`kaa: ${slug} has no episodes`)
      return { id: slug, title: show.title, episodes }
    },

    episodeId: (slug, n) => `${slug}/${n}`,

    /** episodeId = "<slug>/<number>". Sub and dub are two lists of episodes, but usually one multi-audio master. */
    async getStreams(episodeId, { audio = 'sub' } = {}) {
      const [, slug, n] = episodeId.match(/^([\w-]+)\/(\d+(?:\.\d+)?)$/) ?? []
      if (!slug || !n) throw new Error(`kaa: bad episode id "${episodeId}" (want <slug>/<number>)`)
      for (const locale of audio === 'dub' ? [DUB] : Object.keys(ORIGINAL)) {
        let found = await list(slug, locale, n)
        let number = Number(n)
        const all = numbers(found)
        if (!all.length) continue // not a locale of this show
        // shortcut: a show whose only episode in this locale is 0 is taken for a movie, see parseEpisodes()
        if (number === 1 && all.length === 1 && all[0] === 0) {
          number = 0
          found = await list(slug, locale, 0)
        }
        const ep = found.result?.find((e) => e.episode_number === number)
        if (!ep) break
        const { servers } = await api<{ servers: { src: string }[] }>(
          `show/${slug}/episode/ep-${ep.episode_string}-${ep.slug}`,
        )
        const known = servers.filter((s) => /[?&]source=(?:vidstream|catstream)\b/.test(s.src))
        if (!known.length) break
        const results = await Promise.allSettled(
          known.map((s) => server(s.src, ORIGINAL[locale] ?? ['eng'], audio === 'dub')),
        )
        const ok = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))
        if (!ok.length) throw (results[0] as PromiseRejectedResult).reason
        return { servers: ok.sort((a, b) => b.name.localeCompare(a.name)) } // VidStreaming first
      }
      throw new Error(`kaa: no ${audio} video for ${episodeId}`)
    },

    health: () => checkHealth(fetcher, `${BASE}/api/show/recent?type=all&page=1`),
  }
}

export const kaa: SourceDefinition = {
  id: 'kaa',
  name: 'KickAssAnime',
  hostRules: [
    { match: 'kaa.lt', rateLimit: { requests: 1, perMs: 1000 }, concurrency: 2 },
    { match: 'krussdomi.com', rateLimit: { requests: 1, perMs: 1000 }, concurrency: 2 },
  ],
  create: createKaa,
}
