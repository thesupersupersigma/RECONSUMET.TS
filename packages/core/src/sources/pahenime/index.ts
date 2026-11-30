// Pahenime (pahenime.com): own hardsubbed encodes, JSON API, playlists behind fake PNG/JPEG headers. Notes: ./README.md
import type { Fetcher, RequestOptions } from '../../fetch/index.ts'
import { parseTitle, similarity } from '../../match/title.ts'
import { checkHealth } from '../health.ts'
import type { Audio, Episode, SearchResult, Source, SourceDefinition } from '../types.ts'

const BASE = 'https://pahenime.com'
const TYPES: Record<string, string> = { TV_SHORT: 'TV', MUSIC: 'SPECIAL' }
const SEASONS = ['WINTER', 'SPRING', 'SUMMER', 'FALL']
const COUR_2 = /\s*\+\s*(?:cour|part)\s*2\s*$/i
const SEQUEL = / (ii|iii|iv|v|vi|[2-6])$/
const ROMAN: Record<string, number> = { ii: 2, iii: 3, iv: 4, v: 5, vi: 6 }
const UUID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}'
const SHOW_ID = new RegExp(`^(${UUID})(?:~(\\d+)-(\\d*))?$`)
/** Linked AniList entries that count an episode 0 which the folder (numbered from 1, two cours) doesn't have. */
const NO_EPISODE_0 = new Set([146065])
const MEMO_MS = 1_200_000
/** Pages of the latest-updates feed that cover a week, the time a show's own episode list can lag behind. */
const FEED_PAGES = 7

interface ApiResult {
  id: string
  name: string
  english_title: string | null
}

interface Row {
  id: string
  episode_number: string
  is_dual_audio: boolean
}

export interface Detail {
  series: {
    uuid: string
    name: string
    romaji_title: string | null
    english_title: string | null
    native_title: string | null
    /** Where the site keeps the name of the folder the files came from. */
    synonyms: string | null
    anilist_id: number | null
    format: string | null
    status: string | null
    /** AniList's count for anilist_id, whatever is in the folder. */
    total_episodes: number | null
    season_period: string | null
    season_year: number | null
    genre: string | null
  }
  episodes: Row[]
}

interface FeedItem {
  id: string
  latest_episode: string | null
  latest_episode_id: string | null
}

interface Metadata {
  resolutions: { quality: string }[]
  audioTracks: { index: number; lang: string }[]
}

interface EpisodeInfo {
  current: Record<'intro_start' | 'intro_end' | 'outro_start' | 'outro_end', number | null>
}

const present = (t: string | null | undefined): t is string => !!t

/** Regular episodes by the site's number; "49v2" replaces "49". A lone row of a one-episode entry is episode 1. */
export function rowsByNumber({ series, episodes }: Detail): Map<number, Row> {
  const real = episodes.filter((e) => !/^(?:NC|OP|ED)/i.test(e.episode_number))
  if (series.total_episodes === 1 && real.length === 1) return new Map([[1, real[0] as Row]])
  const rows = new Map<number, Row>()
  const versions = new Map<number, number>()
  for (const e of real) {
    const m = e.episode_number.match(/^(\d+)(?:v(\d+))?$/)
    const n = Number(m?.[1] ?? 0)
    const version = Number(m?.[2] ?? 1)
    if (!m || version < (versions.get(n) ?? 0)) continue
    rows.set(n, e)
    versions.set(n, version)
  }
  return rows
}

/** A show's episode list is up to a week old; the feed names the newest episode at once. */
export function withNewest(d: Detail, { latest_episode: n, latest_episode_id: id }: FeedItem): Detail {
  if (!n || !id || d.episodes.some((e) => e.id === id || e.episode_number === n)) return d
  return { ...d, episodes: [...d.episodes, { id, episode_number: n, is_dual_audio: false }] }
}

const maxOf = (rows: Map<number, Row>) => Math.max(0, ...rows.keys())

function runFromOne(rows: Map<number, Row>): number {
  let n = 0
  while (rows.has(n + 1)) n++
  return n
}

function seasonOf(title: string): number | undefined {
  const { base, season } = parseTitle(title)
  const last = base.match(SEQUEL)?.[1]
  return season ?? (last ? (ROMAN[last] ?? Number(last)) : undefined)
}

const titlesOf = (s: Detail['series']) => [s.romaji_title, s.english_title].filter(present)
const basesOf = (s: Detail['series']) => [s.name, ...titlesOf(s)].map((t) => parseTitle(t).base.replace(SEQUEL, ''))
const when = (s: Detail['series']) => (s.season_year ?? 0) * 4 + SEASONS.indexOf(s.season_period ?? '')

const seasonsOf = (titles: string[]) => titles.map(seasonOf).filter((n) => n !== undefined)
const folderSeason = (s: Detail['series']) => seasonsOf([...(s.synonyms ?? '').split(', '), s.name])[0]

/** The folder's season number against the linked AniList entry's: links are guessed by the site and sometimes wrong. */
function seasonLink({ series }: Detail): 'ok' | 'wrong' | 'unsure' {
  const folder = folderSeason(series)
  const linked = seasonsOf(titlesOf(series))
  if (!series.anilist_id || folder === undefined) return 'ok'
  if (linked.length) return linked.includes(folder) ? 'ok' : 'wrong'
  return folder > 1 && !/final season/i.test(titlesOf(series).join()) ? 'unsure' : 'ok'
}

/** Episodes of the earlier seasons the same search found, for shows that keep counting ("3rd Season" starts at 49). */
function episodesBefore(d: Detail, all: Detail[]): number {
  const bases = basesOf(d.series)
  const perEntry = new Map<number, number>()
  for (const other of all) {
    const s = other.series
    const total = s.total_episodes ?? 0
    const rows = rowsByNumber(other)
    if (!s.anilist_id || s.anilist_id === d.series.anilist_id || !/^(?:TV|ONA)$/.test(s.format ?? '')) continue
    if (!rows.has(1) || !s.season_year || when(s) >= when(d.series) || seasonLink(other) !== 'ok') continue
    if (!basesOf(s).some((b) => bases.includes(b))) continue
    const count = maxOf(rows) <= total ? total : runFromOne(rows)
    perEntry.set(s.anilist_id, Math.max(count, perEntry.get(s.anilist_id) ?? 0))
  }
  return [...perEntry.values()].reduce((a, b) => a + b, 0)
}

/**
 * What one site entry offers the matcher. The AniList id is only passed on when the numbering proves the entry holds
 * exactly that show; an entry whose episodes can't be placed gives nothing.
 */
export function toResults(d: Detail, all: Detail[]): SearchResult[] {
  const { series: s } = d
  const rows = rowsByNumber(d)
  const max = maxOf(rows)
  const total = s.total_episodes ?? 0
  const anilistId = s.anilist_id ?? undefined
  const link = seasonLink(d)
  if (
    !max ||
    link === 'wrong' ||
    (total === 1 && max > 1) ||
    NO_EPISODE_0.has(anilistId ?? 0) ||
    /\bhentai\b/i.test(s.genre ?? '')
  )
    return []
  const title = s.romaji_title || s.name
  const result: SearchResult = {
    id: s.uuid,
    title,
    altTitles: [...new Set([s.english_title, s.native_title, s.name])].filter((t): t is string => !!t && t !== title),
    type: s.format ? (TYPES[s.format] ?? s.format) : undefined,
    year: s.season_year ?? undefined,
    episodes: max,
  }
  const slice = (first: number, last: number): SearchResult => ({
    ...result,
    id: `${s.uuid}~${first}-${last || ''}`,
    episodes: last ? last - first + 1 : undefined,
    anilistId,
  })
  if (rows.has(0) && max !== total) {
    // AniList counts episode 0 too when 0…total-1 is the whole show; otherwise there is no telling
    return link === 'ok' && anilistId && max === total - 1 && rows.size === total ? [slice(0, max)] : []
  }
  if (!rows.has(1)) {
    const offset = Math.min(...rows.keys()) - 1
    if (!anilistId || link !== 'ok' || offset !== episodesBefore(d, all)) return []
    return [slice(offset + 1, total && offset + total)]
  }
  // one short of AniList's count: an episode 0 may be missing, which would shift all the others
  if (s.status === 'FINISHED' && max === total - 1 && runFromOne(rows) === max) return []
  if (!total || max <= total) {
    const sameLink = all.some((o) => o !== d && o.series.anilist_id === anilistId)
    if (link === 'unsure' && (rows.size !== total || sameLink)) return []
    return [{ ...result, episodes: total || max, anilistId }]
  }
  if (link === 'unsure' || !anilistId) return []

  // Several AniList entries in one: the first is certain. The rest is offered as "Part 2" only when it is about one
  // cour; the matcher would guess the offset of a later part in anything longer.
  const bare = [title, ...result.altTitles].map((t) => t.replace(COUR_2, ''))
  const named = (titles: string[]) => ({ title: titles[0] as string, altTitles: titles.slice(1) })
  const results = [{ ...slice(1, total), ...named(bare) }]
  if (max - total <= total + 2) {
    const season = bare.map(seasonOf).find((n) => n !== undefined) ?? folderSeason(s) ?? 1
    const part2 = bare.map((t) => `${t}${parseTitle(t).season === undefined ? ` Season ${season}` : ''} Part 2`)
    results.push({ ...slice(total + 1, max), ...named(part2), year: undefined, anilistId: undefined })
  }
  return results
}

function parseShowId(id: string) {
  const m = id.match(SHOW_ID)
  if (!m) throw new Error(`pahenime: bad show id "${id}"`)
  return { uuid: m[1] as string, first: Number(m[2] ?? 1), last: Number(m[3] || Number.POSITIVE_INFINITY) }
}

export function parseEpisodes(d: Detail, id: string): Episode[] {
  const { first, last } = parseShowId(id)
  return [...rowsByNumber(d)]
    .filter(([n]) => n >= first && n <= last)
    .map(([n, row]) => ({
      number: n - first + 1,
      id: `${id}/${n - first + 1}`,
      sub: true,
      dub: row.is_dual_audio,
    }))
    .sort((a, b) => a.number - b.number)
}

/** null = the episode has no such audio. An episode with one track (Japanese) lists none. */
export function audioIndex(tracks: Metadata['audioTracks'], audio: Audio): number | null {
  if (!tracks.length) return audio === 'sub' ? 0 : null
  return tracks.find((t) => (t.lang === 'eng') === (audio === 'dub'))?.index ?? null
}

function segment(start: number | null, end: number | null) {
  return start !== null && end !== null && end > start ? { start, end } : undefined
}

export function createPahenime(fetcher: Fetcher): Source {
  const api = async <T>(path: string, options: RequestOptions = {}): Promise<T> => {
    const res = await fetcher.request(`${BASE}${path}`, {
      ...options,
      headers: { accept: 'application/json', ...options.headers },
    })
    if (res.status !== 200) {
      await res.body.cancel()
      throw new Error(`pahenime: HTTP ${res.status} for ${path}`)
    }
    return res.body.json<T>()
  }

  // search, getShow and getStreams all need the same responses
  const memo = new Map<string, { at: number; json: Promise<unknown> }>()
  const cached = <T>(path: string): Promise<T> => {
    const hit = memo.get(path)
    if (hit && Date.now() - hit.at < MEMO_MS) return hit.json as Promise<T>
    if (memo.size > 200) memo.clear()
    const json = api<T>(path)
    memo.set(path, { at: Date.now(), json })
    json.catch(() => memo.delete(path))
    return json
  }

  const getDetail = async (uuid: string): Promise<Detail> => {
    const detail = await cached<Detail>(`/api/anime/${uuid}`)
    if (detail.series.status !== 'RELEASING') return detail
    try {
      for (let page = 1; page <= FEED_PAGES; page++) {
        const { data } = await cached<{ data: FeedItem[] }>(`/api/anime?page=${page}`)
        const item = data.find((i) => i.id === uuid)
        if (item) return withNewest(detail, item)
      }
    } catch {} // the feed only adds the newest episode
    return detail
  }

  return {
    id: 'pahenime',
    name: 'Pahenime',
    baseUrl: BASE,
    kind: 'host',
    upstreams: ['pahenime'],

    async search(query) {
      const found = await api<ApiResult[]>(`/api/search?q=${encodeURIComponent(query)}`)
      const wanted = parseTitle(query).base
      const close = found.filter(
        (r, i) =>
          new RegExp(`^${UUID}$`).test(r.id) &&
          (i < 3 || [r.name, r.english_title].some((t) => present(t) && similarity(wanted, parseTitle(t).base) >= 0.5)),
      )
      const all = await Promise.all(close.map((r) => getDetail(r.id)))
      return all.flatMap((d) => toResults(d, all))
    },

    /** id = "<uuid>", or "<uuid>~<first>-<last>" for the part of an entry that is one AniList show. */
    async getShow(id) {
      const d = await getDetail(parseShowId(id).uuid)
      const episodes = parseEpisodes(d, id)
      if (!episodes.length) throw new Error(`pahenime: no episodes in ${id}`)
      return { id, title: d.series.romaji_title || d.series.name, episodes }
    },

    episodeId: (showId, n) => `${showId}/${n}`,

    async getStreams(episodeId, { audio = 'sub' } = {}) {
      const [showId = '', n = ''] = episodeId.split('/')
      const { uuid, first } = parseShowId(showId)
      const row = rowsByNumber(await getDetail(uuid)).get(first + Number(n) - 1)
      if (!row || !/^[0-9a-f]{64}$/.test(row.id)) throw new Error(`pahenime: no episode ${episodeId}`)
      const [meta, info] = await Promise.all([
        api<Metadata>(`/stream/metadata/${row.id}`),
        api<EpisodeInfo>(`/api/episode/${row.id}`).catch(() => null),
      ])
      const index = audioIndex(meta.audioTracks, audio)
      if (index === null) throw new Error(`pahenime: no ${audio} audio for ${episodeId}`)
      const has = (q: string) => meta.resolutions.some((r) => r.quality === q)
      const quality = ['1080p', '720p'].find(has) ?? meta.resolutions[0]?.quality
      if (!quality) throw new Error(`pahenime: no streams for ${episodeId}`)
      // the site remuxes on demand and answers when the playlist exists (a movie: 20 s)
      const { streamUrl } = await api<{ streamUrl?: string }>(`/stream/start/${row.id}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-requested-with': 'XMLHttpRequest' },
        body: JSON.stringify({ quality, audioIndex: index, serverUrl: '' }),
        timeout: { totalMs: 90_000 },
        retry: { attempts: 1, methods: ['POST'] },
      })
      if (!streamUrl?.startsWith('https://')) throw new Error(`pahenime: no stream URL for ${episodeId}`)
      const t = info?.current
      return {
        servers: [
          {
            name: 'Pahenime',
            upstream: 'pahenime',
            streams: [{ url: streamUrl, type: 'hls', quality, headers: {}, skip: { playlist: 8, segment: 20 } }],
            subtitles: [],
            intro: t && segment(t.intro_start, t.intro_end),
            outro: t && segment(t.outro_start, t.outro_end),
          },
        ],
      }
    },

    health: () => checkHealth(fetcher, `${BASE}/api/search?q=frieren`),
  }
}

export const pahenime: SourceDefinition = {
  id: 'pahenime',
  name: 'Pahenime',
  hostRules: [{ match: 'pahenime.com', rateLimit: { requests: 1, perMs: 1000 }, concurrency: 2 }],
  create: createPahenime,
}
