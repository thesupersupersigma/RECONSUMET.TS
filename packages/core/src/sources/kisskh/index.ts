// KissKH (kisskh.co): an Asian-drama site with an anime section on its own CDN, mostly hardsubbed. Notes: ./README.md
import { createCipheriv } from 'node:crypto'
import { langCode } from '../../extractors/lang.ts'
import type { Fetcher } from '../../fetch/index.ts'
import { parseTitle } from '../../match/title.ts'
import { checkHealth } from '../health.ts'
import type { SearchResult, Source, SourceDefinition, Subtitle } from '../types.ts'

const BASE = 'https://kisskh.co'
const TTL = 10 * 60_000
const MAX_PAGES = 5
/** Below this id everything was imported on one day in 2021: the show's date says nothing. */
const FIRST_DATED_ID = 4000

/** First air dates of shows without a (right) date that a later season, spin-off or remake would otherwise be taken for. */
const YEARS = new Map(
  Object.entries({
    1999: [1266],
    2002: [1263, 6807],
    2004: [2247],
    2006: [1675],
    2008: [2260],
    2009: [1469, 2349, 3719],
    2011: [2235],
    2012: [1396, 2609, 3666],
    2013: [1254, 2056, 2302],
    2014: [2185, 2425],
    2015: [1297, 1473, 1619, 2303, 2339],
    2016: [1651, 3104, 3446],
    2017: [1410, 1453, 7288],
    2018: [1267, 1592, 1622, 1948, 3331],
    2019: [1270, 1316, 1394, 1517, 1581, 1585, 1673, 2322, 5056],
    2020: [1314, 1325, 1593, 1983, 6940],
    2021: [1543, 2212, 2229],
    1988: [2054],
    1993: [1819],
    1994: [3463],
    1997: [2373],
  }).flatMap(([year, ids]) => ids.map((id) => [id, year] as const)),
)

const KEY = Buffer.from('4f6bdaa39e2f8cb07f5e722d9edef314', 'hex')
const IV = Buffer.from('01504af356e619cf2e42bba68c3f70f9', 'hex')
const GUID = { video: '62f176f3bb1b5b8e70e39932ad34a0c7', sub: 'VgV52sWhwvBSf8BsM3BRY9weWiiCbtGp' }

/** The signature the episode and subtitle calls want. */
export function kkey(episode: number, kind: keyof typeof GUID): string {
  const parts = ['', episode, '', 'mg3c3b04ba', '2.8.10', GUID[kind], '4830201', ...Array(6).fill('kisskh'), '00', '']
  let hash = 0 // not reduced to 32 bits, only the shift is
  for (const c of parts.join('|')) hash = (hash << 5) - hash + c.charCodeAt(0)
  const cipher = createCipheriv('aes-128-cbc', KEY, IV)
  const text = [parts[0], hash, ...parts.slice(1)].join('|')
  return (cipher.update(text, 'utf8', 'hex') + cipher.final('hex')).toUpperCase()
}

export interface Row {
  id: number
  title: string
  episodesCount: number
}

interface Drama {
  id: number
  title: string
  type: string
  releaseDate: string | null
  /** "Ongoing" or "Completed"; some finished shows stay "Ongoing". */
  status: string
  episodes: { id: number; number: number; sub: number }[]
}

const DUB = /\(dub\)/i
const YEAR = /\(?\b((?:19|20)\d{2})\)?$/

/** "English - Romaji" is one string; either half can contain " - " too. The first part alone is then no title. */
export function titlesOf(raw: string): string[] {
  const clean = raw
    .replace(/\((?:uncensored[^)]*|TV|BL|anime)\)?|\s-\sMOVIE$/gi, '')
    .replace(/×/g, ' x ')
    .replace(/\s+/g, ' ')
    .trim()
  const parts = clean.split(/ - /)
  const out = [clean]
  for (let i = 1; i < parts.length; i++) {
    if (i > 1 || parts.length === 2) out.push(parts.slice(0, i).join(' - '))
    if (i < parts.length - 1 || parts.length < 4) out.push(parts.slice(i).join(' - '))
  }
  return [...new Set(out.map((t) => t.trim()))]
}

/** A title without season, part, year, spaces and romanization differences. */
const key = (t: string) =>
  parseTitle(t)
    .base.replace(/\bwo\b/g, 'o')
    .replaceAll(' ', '')
const marked = (t: string) => {
  const { season = 1, part = 1 } = parseTitle(t)
  return season > 1 || part > 1
}

/**
 * The rows that are called what the query says. Nothing that only resembles it: the site tells neither format nor (for
 * old shows) year, so nothing else would stop a spin-off. A sequel would pass for the first season in the same way.
 */
export function relevant(rows: Row[], query: string): Row[] {
  const q = key(query.replace(/×/g, ' x '))
  return rows
    .filter((r) => r.episodesCount > 0 && !DUB.test(r.title))
    .filter((r) => {
      const titles = titlesOf(r.title)
      const named = titles.some((t) => key(t) === q && marked(t) === marked(query))
      return named && (r.id >= FIRST_DATED_ID || marked(query) || !titles.some(marked))
    })
    .slice(0, MAX_PAGES)
}

/** The site names no format: a single episode is a film unless its title or an airing show says otherwise. */
function typeOf({ title, episodesCount }: Row, drama?: Drama) {
  if (episodesCount > 4) return 'TV'
  if (episodesCount > 1 || drama?.status === 'Ongoing') return undefined
  return /\b(?:OVA|OAD|specials?|recap)\b/i.test(title) ? 'SPECIAL' : 'MOVIE'
}

export function toResult(row: Row, drama?: Drama): SearchResult {
  const [title = row.title, ...altTitles] = titlesOf(row.title)
  const named = YEARS.get(row.id) ?? [title, ...altTitles].map((t) => t.match(YEAR)?.[1]).find(Boolean)
  return {
    id: String(row.id),
    title,
    altTitles,
    type: typeOf(row, drama),
    year: Number(named ?? drama?.releaseDate?.slice(0, 4)) || undefined,
    // the count includes an episode 0 and half episodes
    episodes: drama ? Math.floor(Math.max(...drama.episodes.map((e) => e.number))) : row.episodesCount,
  }
}

/** Only playlists of the site's own CDN, in the layouts seen there. */
export function playlist(video: unknown): URL | null {
  const u = typeof video === 'string' ? URL.parse(video) : null
  const own = u?.protocol === 'https:' && /^(?:hls\d+|tmp)\.cdnvideo\d+\.shop$/.test(u.host)
  return own && u.pathname.endsWith('.m3u8') ? u : null
}

/** Old Gogoanime encodes: English is burnt in, the subtitle files listed for them are made for other releases. */
const isGogoCopy = (u: URL) => /^\/hls\d+\/[0-9a-f]{32}\/ep\./.test(u.pathname)

/** The files uploaded together with the video. Others were made for other releases, or are encrypted (.txt1). */
export function parseSubtitles(json: unknown, showId: string, episode: number): Subtitle[] {
  if (!Array.isArray(json)) throw new Error('kisskh: no subtitle list in the answer (API changed?)')
  const subtitles = (json as { src?: string; label?: string; land?: string }[]).flatMap(
    ({ src, label = '', land = label }): Subtitle[] => {
      const u = src ? URL.parse(src) : null
      const own = u?.protocol === 'https:' && /^sub\.cdnvideo\d+\.shop$/.test(u.host)
      if (!own || !u.pathname.startsWith(`/auto-upload/${showId}/${episode}/`) || !u.pathname.endsWith('.srt'))
        return []
      return [{ lang: langCode(land), label, url: u.href, format: 'srt', default: false }]
    },
  )
  const english = subtitles.find((s) => s.lang === 'en')
  if (english) english.default = true
  return subtitles
}

export function createKissKH(fetcher: Fetcher): Source {
  const cache = new Map<string, { at: number; drama: Drama }>()

  /** null = the site doesn't offer it to us: gone, or not shown in this country ("Legal Issues!"). */
  async function api<T>(path: string): Promise<T | null> {
    const res = await fetcher.request(`${BASE}/api${path}`, { headers: { accept: 'application/json' } })
    if (res.status === 200) return res.body.json<T>()
    await res.body.cancel()
    if ([400, 404, 451].includes(res.status)) return null
    throw new Error(`kisskh: HTTP ${res.status} for ${path.split('?')[0]}`)
  }

  async function load(id: string): Promise<Drama | null> {
    for (const [k, v] of cache) if (Date.now() - v.at > TTL) cache.delete(k)
    const hit = cache.get(id)
    if (hit) return hit.drama
    const drama = await api<Drama>(`/DramaList/Drama/${id}?isq=false`)
    if (drama?.type !== 'Anime' || DUB.test(drama.title)) return null
    if (!Array.isArray(drama.episodes) || !drama.episodes.length) throw new Error(`kisskh: no episodes for ${id}`)
    cache.set(id, { at: Date.now(), drama })
    return drama
  }

  async function show(id: string): Promise<Drama> {
    const drama = /^\d+$/.test(id) ? await load(id) : null
    if (!drama) throw new Error(`kisskh: no show ${id}`)
    return drama
  }

  return {
    id: 'kisskh',
    name: 'KissKH',
    baseUrl: BASE,
    kind: 'host',
    upstreams: ['kisskh'],
    corrections: {
      // seasons that would be taken for the first one: the bare title fits, and so do the episodes and the year
      101925: { showId: '1686' }, // Gintama. Shirogane no Tamashii-hen 2
      102977: { showId: '6212' }, // Golden Kamuy 2
      112641: { showId: '2323' }, // Kaguya-sama 2
      146722: { showId: '5977', episodeRange: [1, 12] }, // JoJo: Stone Ocean Part 2, the rest isn't there
      155168: { showId: '7640' }, // Hataraku Maou-sama!! 2
      20993: { showId: '2340' }, // Owari no Seraph: Nagoya Kessen-hen
      198946: { showId: '13356' }, // Clevatess II
      107717: { showId: '2846' }, // Kobayashi-san Chi no Maid Dragon S
      185874: { showId: '13491' }, // Bleach: Kashin-tan is "Part IV" here
      142329: { showId: '4393' }, // Kimetsu no Yaiba: Yuukaku-hen is "Season 2" here
      110277: { showId: '2055' }, // Shingeki no Kyojin: The Final Season: the site's search leaves it out
      // both seasons in one entry
      205905: { showId: '12178', episodeRange: [1, 26] }, // Guangyin Zhi Wai
      213356: { showId: '12178', episodeOffset: 26, episodeRange: [27, 78] },
      // not there, only something with the same name
      ...Object.fromEntries(
        [
          21776, 113290, 121043, 104243, 104278, 110359, 154176, 154178, 179126, 185992, 209876, 21687, 21800, 5042,
          198694, 168101, 115217, 20884, 107351, 21348, 951, 6149, 129222, 129219, 114562, 177476, 204429,
        ].map((id) => [id, { showId: null }]),
      ),
    },

    async search(query) {
      const rows = await api<Row[]>(`/DramaList/Search?q=${encodeURIComponent(query)}&type=3`)
      if (!Array.isArray(rows)) throw new Error('kisskh: no result list in the answer (API changed?)')
      const found = await Promise.all(
        relevant(rows, query).map(async (row) => {
          if (row.id < FIRST_DATED_ID) return [toResult(row)]
          const drama = await load(String(row.id))
          return drama ? [toResult(row, drama)] : []
        }),
      )
      return found.flat()
    },

    async getShow(id) {
      const { title, episodes } = await show(id)
      return {
        id,
        title: titlesOf(title)[0] as string,
        episodes: episodes
          .map(({ number }) => ({ number, id: `${id}/${number}`, sub: true, dub: false }))
          .sort((a, b) => a.number - b.number),
      }
    },

    episodeId: (id, n) => `${id}/${n}`,

    /** episodeId = "<show id>/<episode>"; the site's own episode id comes from the show. */
    async getStreams(episodeId, { audio = 'sub' } = {}) {
      const [, id = '', n = ''] = episodeId.match(/^(\d+)\/(\d+(?:\.\d+)?)$/) ?? []
      if (!id) throw new Error(`kisskh: bad episode id "${episodeId}" (want <show>/<episode>)`)
      const ep = (await show(id)).episodes.find((e) => e.number === Number(n))
      if (!ep || audio === 'dub') throw new Error(`kisskh: no ${audio} for ${episodeId}`)
      const video = await api<{ Video?: string; Type?: number }>(
        `/DramaList/Episode/${ep.id}.png?err=false&ts=null&time=null&kkey=${kkey(ep.id, 'video')}`,
      )
      const url = video?.Type === 1 ? playlist(video.Video) : null
      if (!url) throw new Error(`kisskh: no video on the site's own CDN for ${episodeId}`)
      // an own encode has its English either burnt in (no subtitles listed) or next to it
      const soft = ep.sub > 0 && !isGogoCopy(url)
      const subtitles = soft
        ? parseSubtitles((await api(`/Sub/${ep.id}?kkey=${kkey(ep.id, 'sub')}`)) ?? [], id, ep.number)
        : []
      if (soft && !subtitles.some((s) => s.default)) throw new Error(`kisskh: no usable subtitles for ${episodeId}`)
      return {
        servers: [
          {
            name: 'KissKH',
            upstream: 'kisskh',
            streams: [
              {
                url: url.href,
                type: 'hls',
                quality: url.pathname.startsWith('/master/') ? 'auto' : '720p',
                headers: { referer: `${BASE}/` },
              },
            ],
            subtitles,
          },
        ],
      }
    },

    health: () => checkHealth(fetcher, `${BASE}/api/DramaList/Search?q=one%20piece&type=3`),
  }
}

export const kisskh: SourceDefinition = {
  id: 'kisskh',
  name: 'KissKH',
  // the API answers 429 above about 30 requests a minute
  hostRules: [{ match: 'kisskh.co', rateLimit: { requests: 1, perMs: 2000 }, concurrency: 2 }],
  create: createKissKH,
}
