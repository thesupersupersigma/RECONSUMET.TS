// AnimeOnsen (animeonsen.xyz) — own encodes as static DASH with soft ASS subtitles, MAL ids. Recon notes: ./README.md
import { langCode } from '../../extractors/lang.ts'
import { BlockedError } from '../../fetch/errors.ts'
import type { Fetcher } from '../../fetch/index.ts'
import { normalizeTitle, parseTitle, similarity } from '../../match/title.ts'
import { checkHealth } from '../health.ts'
import type { SearchResult, Server, Show, Source, SourceDefinition, Subtitle } from '../types.ts'

const BASE = 'https://www.animeonsen.xyz'
const API = 'https://api.animeonsen.xyz/v4'
const CDN = 'https://cdn.animeonsen.xyz/'
const REFERER = `${BASE}/` // exactly this origin: the CDN and the subtitles refuse every other one
const CACHE_MS = 60 * 60_000
const EXPAND = 8 // hits per search whose MAL id is looked up
const HENTAI = '12' // MAL genre ids

interface ApiHit {
  content_id: string
  content_title: string
  content_title_en: string | null
}

export interface ApiContent extends ApiHit {
  is_movie: boolean
  total_episodes: number
  mal_id: number | null
  genres: string[] | null
}

export type ApiEpisodes = Record<string, { contentTitle_episode_en: string | null }>

export interface ApiVideo {
  metadata: {
    /** [number, the episode (null: no such episode), all episodes] */
    episode: [number, { skipIntro_s: string | null; skipIntro_e: string | null } | null, ...unknown[]]
    subtitles?: Record<string, string>
  }
  uri: { stream: string; subtitles: Record<string, string> | null }
}

/** The session cookie is the API token: base64 with every character shifted down by one. */
export function decodeSession(cookie: string): string {
  const shifted = Buffer.from(decodeURIComponent(cookie), 'base64')
  return Buffer.from(shifted.map((c) => c + 1)).toString('latin1')
}

export function parseContent(c: ApiContent): SearchResult {
  const year = c.content_title.match(/\(((?:19|20)\d\d)\)/)?.[1]
  return {
    id: c.content_id,
    title: c.content_title,
    altTitles: c.content_title_en && c.content_title_en !== c.content_title ? [c.content_title_en] : [],
    type: c.is_movie ? 'MOVIE' : 'UNKNOWN',
    year: year ? Number(year) : undefined,
    episodes: c.total_episodes || undefined,
  }
}

export function parseEpisodes(id: string, json: ApiEpisodes): Show['episodes'] {
  return Object.entries(json)
    .filter(([n]) => /^\d+$/.test(n))
    .map(([n, e]) => ({
      number: Number(n),
      title: e.contentTitle_episode_en || undefined,
      id: `${id}/${Number(n)}`,
      sub: true,
      dub: false,
    }))
    .sort((a, b) => a.number - b.number)
}

export function parseVideo(json: ApiVideo): Server {
  const episode = json.metadata.episode[1]
  const url = json.uri.stream
  if (!episode) throw new Error('animeonsen: no such episode')
  if (!url.startsWith(CDN) || !url.endsWith('.mpd')) throw new Error('animeonsen: not a DASH stream (site changed?)')
  const rank = (code: string) => (code === 'en-US' ? 0 : langCode(code) === 'en' ? 1 : 2)
  const tracks = Object.entries(json.uri.subtitles ?? {}).sort(([a], [b]) => rank(a) - rank(b))
  const subtitles = tracks.map(([code, sub], i): Subtitle => {
    const lang = langCode(code)
    const label = json.metadata.subtitles?.[code] ?? code
    return { lang, label, url: sub, format: 'ass', default: i === 0 && lang === 'en' }
  })
  const start = Number(episode.skipIntro_s ?? 0)
  const end = Number(episode.skipIntro_e ?? 0)
  return {
    name: 'AnimeOnsen',
    upstream: 'animeonsen',
    streams: [{ url, type: 'hls', dash: true, quality: '720p', headers: { referer: REFERER } }],
    subtitles,
    ...(end > start ? { intro: { start, end } } : {}),
  }
}

export function createAnimeOnsen(fetcher: Fetcher): Source {
  let token: Promise<string> | undefined
  const contents = new Map<string, { at: number; value: ApiContent }>()

  async function newToken() {
    const res = await fetcher.request(`${BASE}/`)
    await res.body.cancel()
    const cookie = res.headers.getSetCookie().find((c) => c.startsWith('ao.session='))
    if (!cookie) throw new Error(`animeonsen: no session cookie (HTTP ${res.status})`)
    return decodeSession(cookie.slice('ao.session='.length).split(';')[0] ?? '')
  }

  function session() {
    if (!token) {
      const t = newToken()
      token = t
      t.catch(() => {
        if (token === t) token = undefined
      })
    }
    return token
  }

  /** null = the API says it doesn't have it. */
  async function api<T>(path: string): Promise<T | null> {
    const send = async () => {
      const t = session()
      const headers = { authorization: `Bearer ${await t}`, referer: REFERER }
      try {
        return await fetcher.request(`${API}${path}`, { headers })
      } catch (e) {
        if (e instanceof BlockedError && e.status === 401 && token === t) token = undefined
        throw e
      }
    }
    const res = await send().catch((e) => {
      if (e instanceof BlockedError && e.status === 401) return send()
      throw e
    })
    const text = await res.body.text()
    if (res.status === 200) return JSON.parse(text) as T
    if (res.status === 404 && text.startsWith('{')) return null // a path it doesn't know answers an HTML 404
    throw new Error(`animeonsen: HTTP ${res.status} for ${path}`)
  }

  async function content(id: string): Promise<ApiContent | null> {
    const hit = contents.get(id)
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.value
    const value = await api<ApiContent>(`/content/${encodeURIComponent(id)}`)
    if (!value) return null
    contents.set(id, { at: Date.now(), value })
    return value
  }

  return {
    id: 'animeonsen',
    name: 'AnimeOnsen',
    baseUrl: BASE,
    kind: 'host',
    upstreams: ['animeonsen'],
    corrections: {
      // My Hero Academia 2: the recap (13.5) is the site's episode 1
      21856: { showId: 'h8qlq1wIlW9Krva4', episodeOffset: 1, episodeRange: [2, 26] },
      // Attack on Titan Final Chapters: one MAL entry (and one here), two on AniList
      146984: { showId: 'BLxujFqdmoFjjN9H', episodeRange: [1, 1] },
      162314: { showId: 'BLxujFqdmoFjjN9H', episodeOffset: 1, episodeRange: [2, 2] },
      17074: { showId: null }, // Monogatari Second Season: without the recaps that are episodes 6, 11 and 16
      21262: { showId: null }, // Owarimonogatari: the double-length episode 1 is two episodes
      21804: { showId: null }, // Saiki Kusuo: 24 episodes of five shorts each, AniList has 120
      104580: { showId: null }, // Saiki Kusuo Kanketsu-hen: the one-hour special in two halves
    },

    async search(query) {
      const q = query.replaceAll('/', ' ').replace(/\s+/g, ' ').trim() // the server decodes %2F before routing
      if (!/[\p{L}\p{N}]/u.test(q)) return []
      const json = await api<{ result: ApiHit[] }>(`/search/${encodeURIComponent(q)}`)
      const base = parseTitle(q).base
      const text = normalizeTitle(q)
      // the site pads its results with anything that shares a few letters
      const near = (json?.result ?? [])
        .map((hit) => {
          const titles = [hit.content_title, hit.content_title_en ?? '']
          const sims = titles.map((t) => (normalizeTitle(t).includes(text) ? 1 : similarity(base, parseTitle(t).base)))
          return { hit, sim: Math.max(...sims) }
        })
        .filter((x) => x.sim >= 0.5)
        .sort((a, b) => b.sim - a.sim)
        .slice(0, EXPAND)
      const out: SearchResult[] = []
      for (const { hit } of near) {
        const c = await content(hit.content_id)
        if (!c || c.genres?.includes(HENTAI)) continue
        out.push({ ...parseContent(c), malId: c.mal_id ?? undefined })
      }
      return out
    },

    async getShow(id) {
      const c = await content(id)
      const episodes = c && (await api<ApiEpisodes>(`/content/${encodeURIComponent(id)}/episodes`))
      if (!episodes) throw new Error(`animeonsen: no show "${id}"`)
      return { id, title: c.content_title, episodes: parseEpisodes(id, episodes) }
    },

    episodeId: (id, n) => `${id}/${n}`,

    async getStreams(episodeId, { audio = 'sub' } = {}) {
      const [, id, n] = episodeId.match(/^([A-Za-z0-9]+)\/(\d+)$/) ?? []
      if (!id) throw new Error(`animeonsen: bad episode id "${episodeId}" (want <show>/<episode>)`)
      if (audio === 'dub') throw new Error('animeonsen: no dubs on this site')
      const json = await api<ApiVideo>(`/content/${id}/video/${n}`)
      if (!json) throw new Error(`animeonsen: no episode ${episodeId}`)
      return { servers: [parseVideo(json)] }
    },

    health: () => checkHealth(fetcher, `${BASE}/`),
  }
}

export const animeonsen: SourceDefinition = {
  id: 'animeonsen',
  name: 'AnimeOnsen',
  hostRules: [
    // without a browser's User-Agent the site sets no session cookie
    { match: 'www.animeonsen.xyz', tier: 'impersonate', rateLimit: { requests: 1, perMs: 1000 }, concurrency: 2 },
    { match: 'api.animeonsen.xyz', rateLimit: { requests: 1, perMs: 1000 }, concurrency: 2 },
  ],
  create: createAnimeOnsen,
}
