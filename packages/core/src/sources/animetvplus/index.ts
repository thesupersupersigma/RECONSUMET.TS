// animeTVplus (animetvplus.xyz) and its second front end AniHosts (anihosts.xyz): one video store ("Edge") with
// predictable URLs keyed by MAL id. Recon notes: ./README.md
import { langCode } from '../../extractors/lang.ts'
import { BlockedError } from '../../fetch/errors.ts'
import type { Fetcher, FetchResponse } from '../../fetch/index.ts'
import { checkHealth } from '../health.ts'
import type { Audio, Server, Source, SourceDefinition, Subtitle } from '../types.ts'

const EMBED = 'https://embed.animetvplus.site/home/embed'
const CATALOG = 'https://catalog.animetvplus.site/api/episodes'

/** Equivalent video hosts, steadiest first. */
const EDGES = ['edge.anihosts.xyz', 'edge.animetvplus.com', 'edge.animetvplus.site', 'edge.animetvplus.xyz']
const SUBTITLE_HOSTS = ['cdn.anihosts.xyz', 'cdn.animetvplus.site']

const HOUR = 3_600_000
const DAY = 24 * HOUR

interface State {
  status: string
  title?: string
  mal?: number
  anilist?: number | null
  /** Episodes of another server ("Kaze"), often fewer than Edge has. */
  episodes?: number[] | null
}

interface ApiTimes {
  start: number
  end: number
  title: string
}

interface ApiTracks {
  source: string
  tracks: {
    label: string
    language: string
    role: string
    default: boolean
    cues: number
    sync_shift_s: number
    url: string
  }[]
  chapters?: { intro?: ApiTimes | null; outro?: ApiTimes | null } | null
}

type Extras = Pick<Server, 'subtitles' | 'intro' | 'outro'>

/** null = the site doesn't know the title. */
export function parseState(html: string): State | null {
  const json = html.match(/<script[^>]*id="state-data"[^>]*>([\s\S]*?)<\/script>/)?.[1]
  if (!json) throw new Error('animetvplus: no state-data in the embed page (site changed?)')
  const state = JSON.parse(json) as State
  return state.mal ? state : null
}

/** The variant ("master") layout has separate audio; the muxed one is a media playlist with another cut of the episode. */
export function parsePlaylist(text: string): { master: boolean; audioLang?: string; probe: string } {
  if (!text.startsWith('#EXTM3U')) throw new Error('not a playlist')
  const master = text.includes('#EXT-X-STREAM-INF')
  const uris = text.match(/^[^#\s].*$/gm) ?? []
  return {
    master,
    audioLang: text.match(/#EXT-X-MEDIA:TYPE=AUDIO.*LANGUAGE="([^"]+)"/)?.[1],
    probe: (master ? uris[0] : uris.at(-1)) ?? '',
  }
}

/** The site looks for "ed" anywhere in a chapter's title: the "outro" of Your Name is "… Town that Disappeared". */
const times = (t: ApiTimes | null | undefined, title: RegExp) =>
  t && t.end > t.start && title.test(t.title) ? { start: t.start, end: t.end } : undefined

/** Subtitles and chapters, timed for the master layout only. null = no dialogue track, so nothing to watch a sub with. */
export function parseTracks(json: ApiTracks, host: string, audio: Audio): Extras | null {
  // Re:Anime's track list fits Re:Anime's cut; what another list or a shifted track would be timed for is unknown
  const tracks = json.source === 'reanime' ? json.tracks.filter((t) => t.cues > 0 && !t.sync_shift_s) : []
  const role = audio === 'sub' ? 'full' : 'signs'
  const shown = tracks.flatMap((t) => {
    const path = URL.parse(t.url)?.pathname ?? ''
    const format = path.match(/^\/\d+\/[\d.]+\/\d+\.(ass|srt|vtt)$/)?.[1] as Subtitle['format'] | undefined
    if (!format || (audio === 'sub' && t.role === 'dubtitle')) return []
    const lang = langCode(t.language)
    return [{ t, subtitle: { lang, label: t.label, url: `https://${host}${path}`, format, default: false } }]
  })
  if (audio === 'sub' && !shown.some((s) => s.t.role === 'full')) return null
  const english = shown.filter((s) => s.t.role === role && s.subtitle.lang === 'en')
  const first = english.find((s) => s.t.default) ?? english[0]
  if (first) first.subtitle.default = true
  return {
    subtitles: shown.map((s) => s.subtitle),
    intro: times(json.chapters?.intro, /^(op|opening|intro)(?![a-z])/i),
    outro: times(json.chapters?.outro, /^(ed|ending|outro|credits)(?![a-z])/i),
  }
}

export function createAnimeTVplus(fetcher: Fetcher): Source {
  const cappedUntil = new Map<string, number>()

  /** One try on one of the interchangeable hosts. After a 429 (daily cap, error 1027) the host is left alone for a while. */
  const attempt = async (url: string, method = 'GET'): Promise<FetchResponse> => {
    const { host } = new URL(url)
    const now = Date.now()
    if ((cappedUntil.get(host) ?? 0) > now) throw new Error('over its daily cap')
    try {
      // untrusted: some URLs come out of a playlist
      return await fetcher.request(url, { method, retry: false, untrusted: true, timeout: { totalMs: 20_000 } })
    } catch (e) {
      // the cap resets at 00:00 UTC
      if (e instanceof BlockedError && e.status === 429) {
        cappedUntil.set(host, Math.min(now + HOUR, Math.ceil(now / DAY) * DAY))
      }
      throw e
    }
  }

  const failed = async (res: FetchResponse, what: string) => {
    await res.body.cancel()
    return new Error(`animetvplus: HTTP ${res.status} for ${what}`)
  }

  const state = async (path: string): Promise<State | null> => {
    const res = await fetcher.request(`${EMBED}/${path}/1`)
    if (res.status !== 200) throw await failed(res, path)
    return parseState(await res.body.text())
  }

  /** Up to `limit` hosts that really serve the playlist. [] = no such episode or audio. */
  async function findPlaylists(path: string, limit: number) {
    const found: (ReturnType<typeof parsePlaylist> & { url: string; host: string })[] = []
    const errors: string[] = []
    let missing = 0
    for (const host of EDGES) {
      // a host can answer 404 for a file it has, so one 404 isn't believed
      if (found.length === limit || (!found.length && missing === 2)) break
      const url = `https://${host}/v/${path}.m3u8`
      try {
        const res = await attempt(url)
        if (res.status === 404) missing++
        if (res.status !== 200) throw await failed(res, url)
        const playlist = parsePlaylist(await res.body.text())
        // a capped host still serves what is in its cache (often masters and first segments), so ask for one thing more
        const probe = await attempt(new URL(playlist.probe, url).href, 'HEAD')
        if (probe.status !== 200) throw await failed(probe, playlist.probe)
        await probe.body.cancel()
        found.push({ ...playlist, url, host })
      } catch (e) {
        errors.push(`${host}: ${(e as Error).message}`)
      }
    }
    if (!found.length && missing < 2) throw new Error(`animetvplus: no video host works. ${errors.join('; ')}`)
    return found
  }

  async function extras(path: string, audio: Audio): Promise<Extras | null> {
    const errors: string[] = []
    for (const host of SUBTITLE_HOSTS) {
      try {
        const res = await attempt(`https://${host}/${path}`)
        if (res.status === 200) return parseTracks(await res.body.json<ApiTracks>(), host, audio)
        await res.body.cancel()
        if (res.status === 404) return null
        errors.push(`${host}: HTTP ${res.status}`)
      } catch (e) {
        errors.push(`${host}: ${(e as Error).message}`)
      }
    }
    throw new Error(`animetvplus: no subtitle list for ${path}. ${errors.join('; ')}`)
  }

  return {
    id: 'animetvplus',
    name: 'animeTVplus',
    baseUrl: 'https://animetvplus.xyz',
    kind: 'host',
    upstreams: ['animetvplus'],

    search: async () => [],

    async lookup({ anilistId, malId }) {
      const s = await state(malId ? `mal/${malId}` : `anilist/${anilistId}`)
      if (!s?.mal || (s.anilist && s.anilist !== anilistId)) return null
      if (!(await findPlaylists(`${s.mal}/1/sub`, 1)).length) return null
      return { id: String(s.mal), title: s.title ?? `MAL ${s.mal}`, altTitles: [], anilistId }
    },

    /** id = MAL id. */
    async getShow(id) {
      if (!/^\d+$/.test(id)) throw new Error(`animetvplus: bad show id "${id}" (want <malId>)`)
      const s = await state(`mal/${id}`)
      if (!s) throw new Error(`animetvplus: no show ${id}`)
      const res = await attempt(`${CATALOG}/${id}?v=v2-cache-guard`)
      if (res.status !== 200) throw await failed(res, `the episodes of ${id}`)
      // only the count: the rows are sometimes numbered like the parent show (SPY x FAMILY Part 2: 14-25)
      const { num_episodes } = await res.body.json<{ num_episodes: number }>()
      const count = Math.max(num_episodes || 0, ...(s.episodes ?? []))
      return {
        id,
        title: s.title ?? `MAL ${id}`,
        episodes: Array.from({ length: count }, (_, i) => ({ number: i + 1, id: `${id}/${i + 1}` })),
        anilistId: s.anilist ?? undefined,
      }
    },

    episodeId: (showId, n) => `${showId}/${n}`,

    async getStreams(episodeId, { audio = 'sub' } = {}) {
      if (!/^\d+\/\d+$/.test(episodeId)) {
        throw new Error(`animetvplus: bad episode id "${episodeId}" (want <malId>/<episode>)`)
      }
      // asked for at once: the first call for an episode takes about 9 s
      const tracks = extras(episodeId, audio).catch((e: Error) => e)
      const playlists = await findPlaylists(`${episodeId}/${audio}`, 2)
      if (!playlists.length) throw new Error(`animetvplus: no ${audio} for ${episodeId}`)
      // muxed files are another cut with a clean picture: the site's subtitles are up to 19 s off there
      const usable = audio === 'sub' ? playlists.filter((p) => p.master) : playlists
      if (!usable.length) throw new Error(`animetvplus: no subtitles that fit the video of ${episodeId}`)
      const fitting = usable.some((p) => p.master) ? await tracks : null
      if (audio === 'sub') {
        if (fitting instanceof Error) throw fitting
        if (!fitting) throw new Error(`animetvplus: no subtitles for ${episodeId}, and the picture has none`)
      }
      const ok = fitting instanceof Error ? null : fitting
      const servers: Server[] = usable.map((p) => ({
        name: `Edge ${EDGES.indexOf(p.host) + 1}`,
        upstream: 'animetvplus',
        streams: [{ url: p.url, type: 'hls', quality: 'auto', headers: {}, audioLang: p.audioLang }],
        ...(p.master && ok ? ok : { subtitles: [] }),
      }))
      return { servers }
    },

    // the site's own box, not one of the capped Cloudflare Workers
    health: () => checkHealth(fetcher, `${EMBED}/mal/52991/1`),
  }
}

export const animetvplus: SourceDefinition = {
  id: 'animetvplus',
  name: 'animeTVplus',
  hostRules: ['animetvplus.site', 'animetvplus.com', 'animetvplus.xyz', 'anihosts.xyz'].map((match) => ({
    match,
    rateLimit: { requests: 1, perMs: 1000 },
    concurrency: 2,
  })),
  create: createAnimeTVplus,
}
