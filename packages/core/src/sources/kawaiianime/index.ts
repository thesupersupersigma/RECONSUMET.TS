// Kawaii Anime (kawaiianime.cc) — one MP4 per episode on its own host, keyed by AniList ID. Recon notes: ./README.md
import { langCode } from '../../extractors/lang.ts'
import type { Fetcher } from '../../fetch/index.ts'
import { checkHealth } from '../health.ts'
import type { Episode, Server, Source, SourceDefinition, Subtitle } from '../types.ts'

const BASE = 'https://kawaiianime.cc'
const VIDEO_HOST = 'video.kawaii-anime.com'

interface ApiTimes {
  start: number
  end: number
}

interface ApiVideo {
  cached: boolean
  url?: string
  subtitles?: { url: string; lang: string }[]
  intro?: ApiTimes | null
  outro?: ApiTimes | null
}

const ours = (url: string) => {
  const u = URL.parse(url)
  return u?.protocol === 'https:' && u.host === VIDEO_HOST
}
const times = (t: ApiTimes | null | undefined) => (t && t.end > t.start ? { start: t.start, end: t.end } : undefined)

export function parseEpisodes(json: { eps: number[] }, anilistId: string): Episode[] {
  if (!Array.isArray(json.eps)) throw new Error('kawaiianime: no episode list in the answer (API changed?)')
  return [...json.eps]
    .sort((a, b) => a - b)
    .map((number) => ({ number, id: `${anilistId}/${number}`, sub: true, dub: false }))
}

/** The stored copy; null when the site doesn't store the episode itself. */
export function parseVideo(json: ApiVideo): Server | null {
  if (!json.cached || !json.url || !ours(json.url)) return null
  const subtitles: Subtitle[] = (json.subtitles ?? [])
    // a few entries point at another site's server, which refuses requests without that site's Referer
    .filter((s) => ours(s.url) && /\.vtt(?:$|\?)/.test(s.url))
    .map((s) => ({ lang: langCode(s.lang), label: s.lang, url: s.url, format: 'vtt', default: false }))
  const english = subtitles.find((s) => s.lang === 'en')
  if (english) english.default = true
  return {
    name: 'Kawaii Anime',
    upstream: 'kawaiianime',
    streams: [{ url: json.url, type: 'mp4', quality: 'auto', headers: {} }],
    subtitles,
    intro: times(json.intro),
    outro: times(json.outro),
  }
}

export function createKawaiiAnime(fetcher: Fetcher): Source {
  // never with the site's Referer: video-cache then answers {"cached":false} for everything
  const api = async <T>(path: string): Promise<T> => {
    const res = await fetcher.request(`${BASE}/api/${path}`, { headers: { accept: 'application/json' } })
    if (res.status !== 200) {
      await res.body.cancel()
      throw new Error(`kawaiianime: HTTP ${res.status} for ${path}`)
    }
    return res.body.json<T>()
  }
  const episodes = async (id: string) => {
    if (!/^\d+$/.test(id)) throw new Error(`kawaiianime: bad show id "${id}" (want <anilistId>)`)
    return parseEpisodes(await api<{ eps: number[] }>(`cached-episodes?anilistId=${id}`), id)
  }

  return {
    id: 'kawaiianime',
    name: 'Kawaii Anime',
    baseUrl: BASE,
    kind: 'host',
    upstreams: ['kawaiianime'],

    search: async () => [],

    async lookup({ anilistId }) {
      const eps = await episodes(String(anilistId))
      if (!eps.length) return null
      return { id: String(anilistId), title: `AniList ${anilistId}`, altTitles: [], episodes: eps.length, anilistId }
    },

    async getShow(id) {
      const eps = await episodes(id)
      if (!eps.length) throw new Error(`kawaiianime: no episodes for ${id}`)
      return { id, title: `AniList ${id}`, episodes: eps, anilistId: Number(id) }
    },

    episodeId: (showId, n) => `${showId}/${n}`,

    async getStreams(episodeId, { audio = 'sub' } = {}) {
      const [, anilistId, ep] = episodeId.match(/^(\d+)\/(\d+(?:\.\d+)?)$/) ?? []
      if (!anilistId) throw new Error(`kawaiianime: bad episode id "${episodeId}" (want <anilistId>/<episode>)`)
      // asked for a dub, the site answers with the Japanese file
      if (audio === 'dub') throw new Error('kawaiianime: no dubs')
      const server = parseVideo(await api<ApiVideo>(`video-cache?episodeId=${anilistId}-ep${ep}`))
      if (!server) throw new Error(`kawaiianime: ${episodeId} is not stored on ${VIDEO_HOST}`)
      return { servers: [server] }
    },

    health: () => checkHealth(fetcher, `${BASE}/api/cached-episodes?anilistId=1`),
  }
}

export const kawaiianime: SourceDefinition = {
  id: 'kawaiianime',
  name: 'Kawaii Anime',
  hostRules: [{ match: 'kawaiianime.cc', rateLimit: { requests: 1, perMs: 1000 }, concurrency: 2 }],
  create: createKawaiiAnime,
}
