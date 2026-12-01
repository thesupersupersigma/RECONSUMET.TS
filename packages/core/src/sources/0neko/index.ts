// 0neko (beta.0neko.cc), its own "Neko" server: HLS + ASS kept as Discord attachments, keyed by AniList id. Recon
// notes: ./README.md
import { langCode } from '../../extractors/lang.ts'
import type { Fetcher } from '../../fetch/index.ts'
import { checkHealth } from '../health.ts'
import type { Show, Source, SourceDefinition, Subtitle } from '../types.ts'

const API = 'https://sh.0neko.cc'
const FILES = 'cdn.discordapp.com'

interface ApiSeries {
  title: string
  titleEnglish?: string | null
  episodes: { episode: number; subs: boolean }[]
}

interface ApiSubs {
  subtitles: { lang: string; title: string; default: boolean; url: string }[]
}

const languages = new Intl.DisplayNames(['en'], { type: 'language' })

/** "CR_Portuguese(Brazil)" → "Portuguese (Brazil)", "Latin_America_CR" in Spanish → "Spanish (Latin America)". */
function label(lang: string, title: string) {
  const name = title
    .replace(/(^|_)(CR|DSNP|HIDIVE)(?=_|$)/g, '')
    .replace(/_/g, ' ')
    .replace(/\s*\(/g, ' (')
    .trim()
  if (langCode(name) !== 'und') return name
  const code = langCode(lang)
  if (code === 'und') return name || lang
  return `${languages.of(code)}${name ? ` (${name})` : ''}`
}

export function parseSubtitles(json: ApiSubs): Subtitle[] {
  if (!Array.isArray(json.subtitles)) throw new Error('0neko: no subtitle list in the answer (API changed?)')
  const subtitles = json.subtitles
    .filter((s) => {
      const u = URL.parse(s.url)
      return u?.protocol === 'https:' && u.host === FILES && u.pathname.endsWith('.ass')
    })
    .map((s): Subtitle => {
      const text = label(s.lang, s.title)
      const code = langCode(s.lang)
      return { lang: code === 'und' ? langCode(text) : code, label: text, url: s.url, format: 'ass', default: false }
    })
  const marked = json.subtitles.find((s) => s.default)?.url
  const first = subtitles.find((s) => s.url === marked) ?? subtitles.find((s) => s.lang === 'en')
  if (first) first.default = true
  return subtitles
}

export function parseSeries(json: ApiSeries, id: string): Show {
  if (!Array.isArray(json.episodes)) throw new Error('0neko: no episode list in the answer (API changed?)')
  return {
    id,
    title: json.title,
    anilistId: Number(id),
    episodes: json.episodes
      .filter((e) => Number.isInteger(e.episode))
      .sort((a, b) => a.episode - b.episode)
      .map((e) => ({ number: e.episode, id: `${id}/${e.episode}`, sub: true, dub: false })),
  }
}

export function create0Neko(fetcher: Fetcher): Source {
  const api = async (path: string) => {
    const res = await fetcher.request(`${API}${path}`, { headers: { accept: 'application/json' } })
    if (res.status === 200) return res.body
    const text = await res.body.text()
    if (res.status === 404 && text.includes('"series not found"')) return null
    throw new Error(`0neko: HTTP ${res.status} for ${path}`)
  }
  /** null: the site doesn't have it, or lists it without a single episode. */
  const series = async (id: string) => {
    if (!/^\d+$/.test(id)) throw new Error(`0neko: bad show id "${id}" (want <anilistId>)`)
    const json = await (await api(`/series/${id}`))?.json<ApiSeries>()
    if (!json) return null
    const show = parseSeries(json, id)
    return show.episodes.length ? { show, json } : null
  }

  return {
    id: '0neko',
    name: '0neko',
    baseUrl: 'https://beta.0neko.cc',
    kind: 'host',
    upstreams: ['0neko'],

    search: async () => [],

    async lookup({ anilistId }) {
      const found = await series(String(anilistId))
      if (!found) return null
      const { show, json } = found
      return {
        id: show.id,
        title: show.title,
        altTitles: json.titleEnglish ? [json.titleEnglish] : [],
        episodes: show.episodes.length,
        anilistId,
      }
    },

    async getShow(id) {
      const found = await series(id)
      if (!found) throw new Error(`0neko: no episodes for ${id}`)
      return found.show
    },

    episodeId: (showId, n) => `${showId}/${n}`,

    async getStreams(episodeId, { audio = 'sub' } = {}) {
      const [, id, n] = episodeId.match(/^(\d+)\/(\d+)$/) ?? []
      if (!id) throw new Error(`0neko: bad episode id "${episodeId}" (want <anilistId>/<episode>)`)
      if (audio === 'dub') throw new Error('0neko: no dubs')
      const episode = (await series(id))?.json.episodes.find((e) => e.episode === Number(n))
      if (!episode) throw new Error(`0neko: ${episodeId} is not on the site`)
      const subs = episode.subs ? await (await api(`/subs/${id}.${n}.json`))?.json<ApiSubs>() : undefined
      return {
        servers: [
          {
            name: 'Neko',
            upstream: '0neko',
            streams: [{ url: `${API}/watch/${id}.${n}.m3u8`, type: 'hls', quality: 'auto', headers: {} }],
            subtitles: subs ? parseSubtitles(subs) : [],
          },
        ],
      }
    },

    health: () => checkHealth(fetcher, `${API}/health`),
  }
}

export const neko0: SourceDefinition = {
  id: '0neko',
  name: '0neko',
  hostRules: [{ match: 'sh.0neko.cc', rateLimit: { requests: 1, perMs: 1000 }, concurrency: 2 }],
  create: create0Neko,
}
