// AnimeStream (anime.uniquestream.net) — copies of licensed releases on its own CDN. Recon notes: ./README.md
import { langCode } from '../../extractors/lang.ts'
import type { Fetcher } from '../../fetch/index.ts'
import { stripStructure } from '../../match/matcher.ts'
import { normalizeTitle, parseTitle, similarity } from '../../match/title.ts'
import { checkHealth } from '../health.ts'
import type { Audio, Episode, SearchResult, Server, Source, SourceDefinition, Subtitle } from '../types.ts'

const BASE = 'https://anime.uniquestream.net'
const API = `${BASE}/api/v1`
const PAGE = 20 // the API's largest episode page
const MAX_PAGES = 100
const EXPAND = 4 // series per search whose seasons are looked up
const MOVIE_MS = 50 * 60_000
const LONG = 200
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']
const EXTRA = /\b(?:OVAs?|OADs?|specials?|director's cut|recap|compilation|extras|movies?)\b/i
const CACHE_MS = 60 * 60_000
const CACHE_MAX = 500
const LOCALE: Record<Audio, string> = { sub: 'ja-JP', dub: 'en-US' }
const languages = new Intl.DisplayNames(['en'], { type: 'language', languageDisplay: 'standard' })

/** Live proxies of licensed services, not stored copies (the playlist host is checked as well). */
const isProxied = (id: string) => /^(?:vx|wtv|bs|bl|ao|yt)_/.test(id)
const isOwn = (url: string, host: RegExp) => {
  const u = URL.parse(url)
  return u?.protocol === 'https:' && host.test(u.host)
}

interface ApiHit {
  content_id: string
  title: string
}

export interface ApiSeason {
  content_id: string
  title: string
  episode_count: number
  season_number?: number
  /** A hint only: often null or "None", sometimes another season's or another show's. */
  mal_id?: string | null
}

export interface ApiSeries {
  title: string
  seasons: ApiSeason[]
}

export interface ApiEpisode {
  content_id: string
  title: string
  /** "SP1", "OVA2", "EX" on specials; null or "" when the service has no label. */
  episode: string | null
  episode_number: number
  is_clip: boolean
  duration_ms: number
  audio_locales: string[]
}

export interface ApiMedia {
  media_id: string
  hls: { locale: string; playlist: string; subtitles: { language: string; url: string; mimeType: string }[] | null }
}

interface Numbered {
  number: number
  ep: ApiEpisode
}

/** Real episodes of a season: no clips, recaps (13.5), specials ("SP1"), or unlabelled number 0 (a trailer). */
function regular(eps: ApiEpisode[]): ApiEpisode[] {
  const real = eps.filter((e) => !e.is_clip)
  const plain = real.filter(
    (e) =>
      Number.isInteger(e.episode_number) &&
      (!e.episode || e.episode === String(e.episode_number)) &&
      (e.episode_number > 0 || e.episode === '0'),
  )
  return plain.length ? plain : real
}

/** The number of episode 1 minus one: 25 for a season that continues at 26. A list starting at 2 or 3 lacks its start. */
const baseOf = (first: number) => (first < 1 ? -1 : first <= 3 ? 0 : first - 1)

/** A season's whole list, numbered from 1. Lists that mix two numberings (1…5, 43…50) are numbered by position. */
export function numberSeason(eps: ApiEpisode[]): Numbered[] {
  const list = regular(eps)
  const numbers = list.map((e) => e.episode_number)
  const first = numbers[0] ?? 1
  const span = Math.max(...numbers) - first + 1
  const ordered = numbers.every((n, i) => i === 0 || n > (numbers[i - 1] as number))
  const byPosition = list.length === 1 || (eps.length < PAGE && (!ordered || span > list.length * 2))
  return list.map((ep, i) => ({ number: byPosition ? i + 1 : ep.episode_number - baseOf(first), ep }))
}

/** "East Blue (1-61)", "Season 1 (Eps 1-49)": the first number without a request. */
const firstFromTitle = (title: string) => {
  const m = title.match(/\((?:Eps )?(\d+)-(?:\d+|current)\)/)
  return m ? Number(m[1]) : undefined
}

export interface SeasonInfo extends ApiSeason {
  first: number
}

/** The season everything else continues from: numbered from the start, and not called "Season 2". */
const isFirst = (s: SeasonInfo) => s.first <= 3 && (parseTitle(s.title).season ?? 1) === 1

/**
 * Seasons that carry one running numbering (One Piece's sagas, 1…1180): from the season that starts it, each next one
 * starts right after the last (episode_count may include a few specials, or miss an episode).
 */
export function chainOf(seasons: SeasonInfo[]): SeasonInfo[] {
  const main = seasons.filter((s) => s.episode_count > 1 && !EXTRA.test(s.title))
  let cur = main.find(isFirst) ?? main[0]
  const chain: SeasonInfo[] = []
  while (cur) {
    const c: SeasonInfo = cur
    chain.push(c)
    cur = main.find((s) => s.first > c.first + c.episode_count * 0.75 && s.first <= c.first + c.episode_count + 1)
  }
  return chain
}

/**
 * The chain's seasons that are one show on AniList: the first and those without a MAL id of their own (One Piece's sagas
 * have none or the same; My Hero Academia's seasons each have one). A very long run is one show whatever the ids say.
 */
export function runOf(chain: SeasonInfo[]): SeasonInfo[] {
  const start = chain[0]
  if (!start || !isFirst(start)) return chain.slice(0, 1)
  let mal = start.mal_id
  const end = chain.findIndex((s) => {
    if (mal && s.mal_id && s.mal_id !== mal) return true
    mal ??= s.mal_id
    return false
  })
  const run = end < 0 ? chain : chain.slice(0, end)
  const last = chain.at(-1) ?? start
  return run.length === 1 && last.first + last.episode_count > LONG ? chain : run
}

/** "Season 2" → "<series> Season 2"; dub markers and episode ranges dropped. */
export function seasonTitle(series: string, season: string): string {
  const t = season.replace(/\s*\((?:English Dub|(?:Eps )?\d+-(?:\d+|current))\)/gi, '').trim()
  if (/\bMovies\)?$/i.test(series)) return t // "One Piece (Movies)" groups films under their own names
  const name = series.replace(/\s*\(\d{4}\)$/, '')
  return normalizeTitle(t).includes(normalizeTitle(name)) ? t : `${series} ${t}`
}

export function parseEpisodes(showId: string, eps: Numbered[]): Episode[] {
  return eps.map(({ number, ep }) => ({
    number,
    title: ep.title || undefined,
    id: `${showId}/${number}`,
    sub: ep.audio_locales.includes('ja-JP'),
    // a listed en-US is no proof (the media answer may still be Japanese), a missing one is
    dub: ep.audio_locales.includes('en-US') ? undefined : false,
  }))
}

export function parseMedia(json: ApiMedia, audio: Audio): Server {
  const { hls, media_id: keyMediaId } = json
  // a locale that isn't there falls back silently to another one
  if (hls?.locale !== LOCALE[audio]) throw new Error(`uniquestream: no ${audio} (the site answers ${hls?.locale})`)
  if (!keyMediaId || !hls.playlist) throw new Error('uniquestream: no playlist in the answer (API changed?)')
  if (!isOwn(hls.playlist, /^get\d*\.mediacache\.cc$/)) {
    throw new Error('uniquestream: not a stored copy (live proxy of another service)')
  }
  const subtitles: Subtitle[] = (hls.subtitles ?? [])
    .filter((s) => s.mimeType === 'text/vtt' && isOwn(s.url, /^media\.uniquestream\.net$/))
    .map((s) => ({
      lang: langCode(s.language),
      label: languages.of(s.language) ?? s.language,
      url: s.url,
      format: 'vtt',
      default: audio === 'sub' && s.language === 'en-US',
    }))
  return {
    name: 'AnimeStream',
    upstream: 'uniquestream',
    streams: [{ url: hls.playlist, type: 'hls', quality: 'auto', headers: {}, ipLocked: true, keyMediaId }],
    subtitles,
  }
}

const SHOW_ID = /^(?:(movie)\.)?([A-Za-z0-9_-]+)(?:\.([A-Za-z0-9_-]+))?$/

export function createUniqueStream(fetcher: Fetcher): Source {
  const cache = new Map<string, { at: number; value: Promise<unknown> }>()

  async function fetchJson<T>(path: string): Promise<T> {
    const res = await fetcher.request(`${API}${path}`, { headers: { accept: 'application/json' } })
    if (res.status !== 200) {
      await res.body.cancel()
      throw new Error(`uniquestream: HTTP ${res.status} for ${path}`)
    }
    return res.body.json<T>()
  }

  function api<T>(path: string): Promise<T> {
    const hit = cache.get(path)
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.value as Promise<T>
    const value = fetchJson<T>(path)
    cache.delete(path)
    cache.set(path, { at: Date.now(), value })
    value.catch(() => cache.delete(path))
    if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value as string)
    return value
  }

  const series = (id: string) => api<ApiSeries>(`/series/${id}`)
  const page = (season: string, n = 1, order: 'asc' | 'desc' = 'asc') =>
    api<ApiEpisode[]>(`/season/${season}/episodes?page=${n}&limit=${PAGE}&order_by=${order}`)

  async function wholeSeason(id: string): Promise<ApiEpisode[]> {
    const out: ApiEpisode[] = []
    for (let n = 1; n <= MAX_PAGES; n++) {
      const eps = await page(id, n)
      out.push(...eps)
      if (eps.length < PAGE) break
    }
    return out
  }

  async function info(s: ApiSeason): Promise<SeasonInfo> {
    const first = firstFromTitle(s.title)
    if (first !== undefined) return { ...s, first }
    const head = await page(s.content_id)
    const last = Math.max(...numberSeason(head).map((e) => e.number))
    const start = regular(head)[0]?.episode_number ?? 1
    // a mixed list (1…5, 43…50) and a short one are known in full: their real length beats episode_count
    return { ...s, episode_count: head.length < PAGE && head.length ? last : s.episode_count, first: start }
  }

  /** The seasons of a series that hold Japanese or English audio (the site also lists other dubs as seasons). */
  async function seasonsOf(id: string, least = 1): Promise<SeasonInfo[]> {
    const out: SeasonInfo[] = []
    for (const s of (await series(id)).seasons) {
      if (s.episode_count < least) continue
      if (firstFromTitle(s.title) === undefined) {
        const head = await page(s.content_id)
        if (!head.some((e) => e.audio_locales.some((l) => l === LOCALE.sub || l === LOCALE.dub))) continue
      }
      out.push(await info(s))
    }
    return out
  }

  async function chain(id: string): Promise<SeasonInfo[]> {
    const found = runOf(chainOf(await seasonsOf(id, 2)))
    const list = found.length ? found : (await seasonsOf(id)).slice(0, 1) // a film is a "series" of one episode
    if (!list.length) throw new Error(`uniquestream: no episodes for ${id}`)
    return list
  }

  /** The number of the season's last episode, counted from its first. */
  async function lengthOf(s: SeasonInfo): Promise<number> {
    if (s.episode_count <= PAGE && firstFromTitle(s.title) === undefined) return s.episode_count
    const tail = regular(await page(s.content_id, 1, 'desc')).map((e) => e.episode_number)
    return Math.max(...tail) - baseOf(s.first)
  }

  /**
   * One result per season, numbered from 1, and one for the seasons that make one show. The site gives no years, so a
   * "Season 2" passes for any entry of the franchise with as many episodes: if the first season isn't there to
   * win over it, it is only listed when the query names that season.
   */
  async function expand(hit: ApiHit, query: string): Promise<SearchResult[]> {
    const seasons = await seasonsOf(hit.content_id)
    const linked = chainOf(seasons)
    const run = runOf(linked)
    const merged = run.length > 1
    const oneEntry = merged && new Set(run.map((s) => s.mal_id).filter(Boolean)).size <= 1
    const complete = !!linked[0] && isFirst(linked[0])
    // keeps a "Season 2" the site doesn't have from matching the first season
    const marker = parseTitle(hit.title).season === undefined ? [`${hit.title} Season 1`] : []
    const out: SearchResult[] = []
    const used = new Set<string>()
    for (const s of seasons) {
      if (oneEntry && run.includes(s)) continue
      let title = seasonTitle(hit.title, s.title)
      // two seasons of the same name ("Kaguya-sama: Love is War" and "…War?"): the number tells them apart
      if (used.has(normalizeTitle(title))) title = `${hit.title} Season ${s.season_number}`
      used.add(normalizeTitle(title))
      const season = parseTitle(title).season ?? 1
      if (season > 1 && !complete && season !== parseTitle(query).season) continue
      const film = s.episode_count <= 3 && ((await page(s.content_id))[0]?.duration_ms ?? 0) >= MOVIE_MS
      let type = film ? 'MOVIE' : s.episode_count === 1 ? 'UNKNOWN' : 'TV'
      if (type === 'TV' && EXTRA.test(s.title)) type = 'SPECIAL'
      const only = seasons.length === 1
      const first = s === linked[0] && complete && season === 1 && type === 'TV'
      const bare = normalizeTitle(title) === normalizeTitle(hit.title)
      // the plain title means the first season, unless a merged result has it
      const names = first && merged && bare ? marker : [title, ...(first ? marker : [])]
      if ((first && !merged) || only) names.push(hit.title)
      out.push({
        id: only ? hit.content_id : `${hit.content_id}.${s.content_id}`,
        title: names[0] ?? title,
        altTitles: [...new Set(names.slice(1))].filter((t) => t !== names[0]),
        type,
        episodes: await lengthOf(s),
      })
    }
    const [start, last] = [run[0], run.at(-1)]
    if (merged && start && last) {
      const episodes = last.first - start.first + (await lengthOf(last))
      out.push({ id: hit.content_id, title: hit.title, altTitles: marker, type: 'TV', episodes })
    }
    return out
  }

  /** The API only finds text that stands in the title exactly like that. */
  async function hits(query: string) {
    const q = query
      .replace(/\s*×\s*/g, ' x ')
      .replace(/[’‘]/g, "'")
      .trim()
    const json = await api<{ series: ApiHit[] | null; movies: ApiHit[] | null }>(
      `/search?query=${encodeURIComponent(q)}&limit=20`,
    )
    if (!('series' in json)) throw new Error('uniquestream: no series in the search answer (API changed?)')
    const own = (list: ApiHit[] | null) => (list ?? []).filter((h) => !isProxied(h.content_id))
    return { series: own(json.series), movies: own(json.movies) }
  }

  /** An episode of one season: on its first page, or on the page its number says (specials shift it a little). */
  async function findInSeason(season: string, number: number): Promise<ApiEpisode | undefined> {
    const head = await page(season)
    if (head.length < PAGE) return numberSeason(head).find((e) => e.number === number)?.ep
    const base = baseOf(regular(head)[0]?.episode_number ?? 1)
    const tried = new Set<number>()
    for (let n = Math.max(1, Math.ceil(number / PAGE)); n >= 1 && !tried.has(n); ) {
      tried.add(n)
      const eps = n === 1 ? head : await page(season, n)
      const list = eps.length === 0 ? [] : regular(eps)
      const ep = list.find((e) => e.episode_number - base === number)
      if (ep) return ep
      const first = list[0]
      n += first && first.episode_number - base < number ? 1 : -1
    }
    return undefined
  }

  async function findEpisode(showId: string, number: number): Promise<ApiEpisode | undefined> {
    const [, , id = '', season] = showId.match(SHOW_ID) ?? []
    if (season) return findInSeason(season, number)
    const list = await chain(id)
    const start = baseOf(list[0]?.first ?? 1)
    const s = list.findLast((x, i) => i === 0 || x.first <= number + start)
    if (!s) return undefined
    return findInSeason(s.content_id, s === list[0] ? number : number + start - baseOf(s.first))
  }

  return {
    id: 'uniquestream',
    name: 'AnimeStream',
    baseUrl: BASE,
    kind: 'host',
    upstreams: ['uniquestream'],

    // checked by episode titles, 2026-11-30
    corrections: {
      21355: { showId: null }, // Re:ZERO Season 1 is only there as the Director's Cut (13 double episodes)
      108632: { showId: '5spNP0fT.1Ps2XTI1', episodeRange: [1, 13] },
      119661: { showId: '5spNP0fT.1Ps2XTI1', episodeOffset: 13, episodeRange: [14, 25] },
      163134: { showId: '5spNP0fT.6cEjMiLz' },
      110277: { showId: 'AG689vQw.heIY0Kaq', episodeRange: [1, 16] }, // Attack on Titan Final Season: 4 queries, all romaji
      131681: { showId: 'AG689vQw.heIY0Kaq', episodeOffset: 16, episodeRange: [17, 28] },
      127720: { showId: 'weABuuPb.DqlrjBaM', episodeOffset: 11, episodeRange: [12, 23] }, // S1 holds the OVA as 24
      166873: { showId: 'weABuuPb.zpIRnqzv', episodeOffset: 13, episodeRange: [14, 25] }, // S2 starts with episode 0
      195516: { showId: 'icrqOIyB.maoBDWwN' }, // 12 + 12 also add up to the first season
      112641: { showId: 'sINefWZE.Js4yns3n' }, // "Kaguya-sama: Love is War?" differs from the first season by the "?" only
      136: { showId: null }, // "Hunter x Hunter" with 148 episodes is the 2011 one
    },

    async search(query) {
      let found = await hits(query)
      let number: string | undefined // "Overlord II", "KONOSUBA 2": found under the plain name, then only that season
      if (!found.series.length && !found.movies.length) {
        const name = stripStructure(query.split(/:\s|\s[-–]\s/)[0] ?? '')
        const broad = name.replace(/\s+(?:[IVX]+|\d)$/, '')
        if (broad !== name) number = name.slice(broad.length).trim()
        if (broad.length >= 3 && broad !== query) found = await hits(broad)
      }
      const base = parseTitle(query).base
      const near = found.series
        .map((hit) => ({ hit, sim: similarity(base, parseTitle(hit.title).base) }))
        .sort((a, b) => b.sim - a.sim)
        .slice(0, EXPAND)
      const out: SearchResult[] = []
      for (const { hit } of near) out.push(...(await expand(hit, query)))
      for (const m of found.movies) {
        out.push({ id: `movie.${m.content_id}`, title: m.title, altTitles: [], type: 'MOVIE', episodes: 1 })
      }
      const wanted = number && (ROMAN.indexOf(number) + 1 || Number(number))
      return out.filter((r) => !number || r.title.endsWith(` ${number}`) || parseTitle(r.title).season === wanted)
    },

    async getShow(showId) {
      const [, movie, id, season] = showId.match(SHOW_ID) ?? []
      if (!id) throw new Error(`uniquestream: bad show id "${showId}"`)
      if (movie) {
        const { title } = await api<{ title: string }>(`/movie/${id}`)
        return { id: showId, title, episodes: [{ number: 1, title, id: `${showId}/1` }] }
      }
      const info = await series(id)
      const list = season ? [] : await chain(id)
      const own = info.seasons.find((s) => s.content_id === season)
      const episodes = season ? parseEpisodes(showId, numberSeason(await wholeSeason(season))) : []
      const start = baseOf(list[0]?.first ?? 1)
      for (const s of list) {
        const shift = s === list[0] ? 0 : baseOf(s.first) - start
        const eps = numberSeason(await wholeSeason(s.content_id))
        episodes.push(...parseEpisodes(showId, eps.map((e) => ({ ...e, number: e.number + shift })))) // biome-ignore format: short
      }
      const unique = [...new Map(episodes.map((e) => [e.number, e])).values()].sort((a, b) => a.number - b.number)
      return { id: showId, title: own ? seasonTitle(info.title, own.title) : info.title, episodes: unique }
    },

    episodeId: (showId, n) => `${showId}/${n}`,

    async getStreams(episodeId, { audio = 'sub' } = {}) {
      const [, showId = '', n = ''] = episodeId.match(/^([^/]+)\/(\d+)$/) ?? []
      const [, movie, id, season] = showId.match(SHOW_ID) ?? []
      if (!id) throw new Error(`uniquestream: bad episode id "${episodeId}" (want <showId>/<episode>)`)
      if (isProxied(id) || (season && isProxied(season))) throw new Error(`uniquestream: ${id} is not a stored copy`)
      const ep = movie ? { content_id: id } : await findEpisode(showId, Number(n))
      if (!ep || (movie && n !== '1')) throw new Error(`uniquestream: no episode ${episodeId}`)
      const kind = movie ? 'movie' : 'episode'
      const media = await fetchJson<ApiMedia>(`/${kind}/${ep.content_id}/media/hls/${LOCALE[audio]}`)
      return { servers: [parseMedia(media, audio)] }
    },

    health: () => checkHealth(fetcher, `${API}/videos/episodes/recent?page=1&limit=1`),
  }
}

export const uniquestream: SourceDefinition = {
  id: 'uniquestream',
  name: 'AnimeStream',
  hostRules: [{ match: 'anime.uniquestream.net', rateLimit: { requests: 1, perMs: 1000 }, concurrency: 2 }],
  create: createUniqueStream,
}
