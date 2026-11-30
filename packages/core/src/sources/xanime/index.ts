// Xanime (xanime.me) — GraphQL API; stores copies of other sites' files on its own servers. Recon notes: ./README.md
import { langCode } from '../../extractors/lang.ts'
import type { Fetcher } from '../../fetch/index.ts'
import { normalizeTitle } from '../../match/title.ts'
import { checkHealth } from '../health.ts'
import type { Audio, Episode, SearchResult, Server, Source, SourceDefinition, Subtitle } from '../types.ts'

const BASE = 'https://xanime.me'
// the API caps both: page 1 holds FIRST episodes, every later page MORE
const FIRST = 60
const MORE = 120

const ANIME = `ani_id info_title ani_id_mal al_id ep_total info_meta_year info_meta_type info_meta_genre info_meta_rating
  info_meta_rating_nsfw info_sou_counts{ sub{ downloaded } dub{ downloaded } } info_alternative_titles{ title }`
const EPISODE = 'ep_id ep_index ep_sub_index ep_title'
const LIST = `paging{ pages } items{ data{ ${EPISODE} sourcesNode_list{ data{ src_type } } } }`
const SOURCES = `sourcesNode_list{ data{
  src_type src_name souPath track{ label kind default trackPath } jump{ intro{ start end } outro{ start end } }
} }`

export interface ApiAnime {
  ani_id: string
  info_title: string
  /** "" when unknown, like al_id. */
  ani_id_mal: string | null
  al_id: string | null
  ep_total: number | null
  info_meta_year: string | null
  info_meta_type: string[] | null
  info_meta_genre: string[] | null
  info_meta_rating: string | null
  info_meta_rating_nsfw: boolean | null
  info_sou_counts: Partial<Record<Audio, { downloaded: number } | null>> | null
  info_alternative_titles: { title: string }[] | null
}

export interface ApiSource {
  src_type: string
  src_name?: string
  souPath?: string
  track?: { label: string; kind: string; default: boolean; trackPath: string }[] | null
  jump?: Record<'intro' | 'outro', { start: number | null; end: number | null } | null> | null
}

interface ApiEpisode {
  ep_id: string
  ep_index: number
  ep_sub_index: number
  ep_title: string | null
  sourcesNode_list: { data: ApiSource }[] | null
}

type SearchPage = { items: { data: ApiAnime }[] | null } | null
type EpisodePage = { paging: { pages: number }; items: { data: ApiEpisode }[] | null } | null

const count = (a: ApiAnime, audio: Audio) => a.info_sou_counts?.[audio]?.downloaded ?? 0
const files = (a: ApiAnime) => count(a, 'sub') + count(a, 'dub')
const titles = (a: ApiAnime) => [a.info_title, ...(a.info_alternative_titles ?? []).map((t) => t.title)].filter(Boolean)
const rows = (page: SearchPage | undefined) => (page?.items ?? []).map((i) => i.data).filter((a) => !isAdult(a))

/** The site's own flag covers MAL's "R+" and "Rx" ratings. */
export const isAdult = (a: ApiAnime) =>
  !!a.info_meta_rating_nsfw ||
  /^Rx/i.test(a.info_meta_rating ?? '') ||
  !!a.info_meta_genre?.some((g) => /hentai|erotica/i.test(g))

function toResult(a: ApiAnime): SearchResult {
  const type = a.info_meta_type?.[0]?.toUpperCase().replace(' ', '_')
  return {
    id: a.ani_id,
    title: a.info_title,
    altTitles: [...new Set(titles(a))].filter((t) => t !== a.info_title),
    type:
      type && ({ TV_SPECIAL: 'SPECIAL', TV_SHORT: 'TV', MUSIC: 'SPECIAL', CM: 'SPECIAL', PV: 'SPECIAL' }[type] ?? type),
    year: Number(a.info_meta_year) || undefined,
    episodes: a.ep_total || undefined,
    anilistId: Number(a.al_id) || undefined,
  }
}

/** Entries with only a MAL id are left out: `lookup` finds them exactly, a title comparison could only get them wrong. */
export function parseSearch(page: SearchPage): SearchResult[] {
  return rows(page)
    .filter((a) => files(a) && (a.al_id || !a.ani_id_mal))
    .map(toResult)
}

/** The AniList hit (with most files, if several), else the MAL hit, unless it carries another AniList id. */
export function pickById(byAnilist: SearchPage, byMal: SearchPage, anilistId: number): ApiAnime | undefined {
  const exact = rows(byAnilist).filter((a) => a.al_id === String(anilistId) && files(a))
  const hits = exact.length ? exact : rows(byMal).filter((a) => !a.al_id && files(a))
  return hits.sort((a, b) => files(b) - files(a))[0]
}

/** Some titles exist again, without ids, and more complete. Same show = each lists the other's main title, same year and type. */
export function moreComplete(entry: ApiAnime, candidates: ApiAnime[]): ApiAnime {
  const lists = (a: ApiAnime, title: string) => titles(a).some((t) => normalizeTitle(t) === normalizeTitle(title))
  return candidates
    .filter(
      (c) =>
        !c.al_id &&
        !c.ani_id_mal &&
        c.info_meta_year === entry.info_meta_year &&
        c.info_meta_type?.[0] === entry.info_meta_type?.[0] &&
        lists(c, entry.info_title) &&
        lists(entry, c.info_title) &&
        count(c, 'sub') >= count(entry, 'sub') &&
        count(c, 'dub') >= count(entry, 'dub'),
    )
    .reduce((best, c) => (files(c) > files(best) ? c : best), entry)
}

const episodeNumber = (e: ApiEpisode) => (e.ep_sub_index ? Number(`${e.ep_index}.${e.ep_sub_index}`) : e.ep_index)

/** Whole list, every page in order. */
export function parseEpisodes(pages: EpisodePage[], showId: string): Episode[] {
  return pages
    .flatMap((p) => p?.items ?? [])
    .map(({ data: e }) => {
      const number = episodeNumber(e)
      const has = (audio: Audio) => !!e.sourcesNode_list?.some((s) => s.data.src_type === audio)
      return {
        number,
        title: e.ep_title && !/^Episode [\d.]+$/i.test(e.ep_title) ? e.ep_title : undefined,
        id: `${showId}/${number}`,
        sub: has('sub'),
        dub: has('dub'),
      }
    })
    .sort((a, b) => a.number - b.number)
}

export function parseSubtitles(track: ApiSource['track']): Subtitle[] {
  const usable = (track ?? []).flatMap((t) => {
    const format = t.trackPath?.match(/\.(ass|vtt|srt)(?:\?|$)/i)?.[1]?.toLowerCase() as Subtitle['format'] | undefined
    return t.kind !== 'thumbnails' && format ? [{ ...t, format }] : []
  })
  const labels = usable.filter((t) => t.format === 'ass').map((t) => t.label)
  const marked = usable.find((t) => t.default) ?? usable.find((t) => langCode(t.label) === 'en') // the mark may be on either twin
  let hasDefault = false
  return usable
    .filter((t) => t.format === 'ass' || !labels.includes(t.label))
    .map((t) => {
      const isDefault = !hasDefault && t.label === marked?.label
      hasDefault ||= isDefault
      return { lang: langCode(t.label), label: t.label, url: t.trackPath, format: t.format, default: isDefault }
    })
}

export function parseServers(sources: ApiSource[], audio: Audio): Server[] {
  return sources
    .filter((s) => s.src_type === audio && s.souPath?.startsWith('https://'))
    .map((s): Server => {
      const span = (k: 'intro' | 'outro') => {
        const { start, end } = s.jump?.[k] ?? {}
        return end && end > (start ?? 0) ? { start: start ?? 0, end } : undefined
      }
      const subtitles = parseSubtitles(s.track)
      const hardsub = audio === 'sub' && !subtitles.length
      return {
        name: `Xanime ${s.src_name || 'default'}${hardsub ? ' (hardsub)' : ''}`,
        upstream: 'xanime',
        streams: [{ url: s.souPath as string, type: 'hls', quality: 'auto', headers: {} }],
        subtitles,
        intro: span('intro'),
        outro: span('outro'),
      }
    })
    .sort((a, b) => Number(!!b.subtitles.length) - Number(!!a.subtitles.length))
}

export function createXanime(fetcher: Fetcher): Source {
  /** `fields` = GraphQL fields by alias. Aliases let one request carry several lookups or list pages. */
  const query = async <T>(fields: Record<string, string>): Promise<T> => {
    const body = JSON.stringify({ query: `{${Object.entries(fields).map(([k, v]) => `${k}:${v}`)}}` })
    const headers = { 'content-type': 'application/json', accept: 'application/json' }
    const res = await fetcher.request(`${BASE}/z2/`, { method: 'POST', headers, body })
    if (res.status !== 200) {
      await res.body.cancel()
      throw new Error(`xanime: HTTP ${res.status} from the API`)
    }
    const json = await res.body.json<{ data?: T; errors?: { message: string }[] }>()
    if (json.errors?.length || !json.data) throw new Error(`xanime: ${json.errors?.[0]?.message ?? 'empty API answer'}`)
    return json.data
  }
  const search = (by: string, value: string | number, size: number) =>
    `get_q27(select:{${by}:${JSON.stringify(String(value))},page:1,size:${size}}){items{data{${ANIME}}}}`
  const episodes = (showId: string, init: number, size: number, page: number, fields: string) =>
    `get_q01(select:{ani_id:"${showId}",init:${init},size:${size},page:${page}}){${fields}}`

  const listPages = async (showId: string, first: EpisodePage): Promise<EpisodePage[]> => {
    const more: Record<string, string> = {}
    for (let p = 2; p <= (first?.paging.pages ?? 0); p++) more[`p${p}`] = episodes(showId, FIRST, MORE, p, LIST)
    return Object.keys(more).length
      ? [first, ...Object.values(await query<Record<string, EpisodePage>>(more))]
      : [first]
  }
  const listed = async (url: string) => {
    const res = await fetcher.request(url, { untrusted: true })
    if (res.status !== 200) {
      await res.body.cancel()
      return []
    }
    const text = await res.body.text()
    return text
      .split('\n')
      .filter((l) => l.trim() && !l.startsWith('#'))
      .map((l) => new URL(l.trim(), url).href)
  }
  // shortcut: looks at one segment in the middle, check more if copies turn up that stop later
  /** Some copies in the "s6v" storage have only their first segment (404 after it). A network error keeps the copy. */
  const isComplete = async ({ streams }: Server) => {
    const url = streams[0]?.url ?? ''
    if (!new URL(url).pathname.startsWith('/media/s6v/')) return true
    try {
      const [variant] = await listed(url)
      const segments = variant ? await listed(variant) : []
      const middle = segments[Math.floor(segments.length / 2)]
      if (!middle) return false
      const res = await fetcher.request(middle, { untrusted: true, headers: { range: 'bytes=0-0' } })
      await res.body.cancel()
      return res.status !== 404
    } catch {
      return true
    }
  }
  const checkId = (showId: string | undefined) => {
    if (!/^\d+$/.test(showId ?? '')) throw new Error(`xanime: bad show id "${showId}"`)
    return showId as string
  }

  return {
    id: 'xanime',
    name: 'Xanime',
    baseUrl: BASE,
    kind: 'host',
    upstreams: ['xanime'],

    async search(q) {
      return parseSearch((await query<{ s: SearchPage }>({ s: search('word', q, 30) })).s)
    },

    async lookup({ anilistId, malId }) {
      const ids: Record<string, string> = { al: search('al_id', anilistId, 5) }
      if (malId) ids.mal = search('mal_id', malId, 5)
      const found = await query<{ al: SearchPage; mal?: SearchPage }>(ids)
      const entry = pickById(found.al, found.mal ?? null, anilistId)
      if (!entry) return null
      // the search only looks at main titles, so a duplicate is found under the titles this entry lists
      const words = [...new Set(titles(entry).filter((t) => /^[\x20-\x7e]+$/.test(t)))].slice(0, 5)
      const pages = words.length
        ? await query<Record<string, SearchPage>>(
            Object.fromEntries(words.map((w, i) => [`w${i}`, search('word', w, 10)])),
          )
        : {}
      return { ...toResult(moreComplete(entry, Object.values(pages).flatMap(rows))), anilistId }
    },

    async getShow(id) {
      checkId(id)
      const r = await query<{ show: { data: ApiAnime | null }; p1: EpisodePage }>({
        show: `get_q02(id:"${id}"){data{${ANIME}}}`,
        p1: episodes(id, FIRST, MORE, 1, LIST),
      })
      const anime = r.show.data
      if (!anime || isAdult(anime)) throw new Error(`xanime: no show ${id}`)
      const { title, anilistId } = toResult(anime)
      return { id, title, episodes: parseEpisodes(await listPages(id, r.p1), id), anilistId }
    },

    episodeId: (showId, n) => `${showId}/${n}`,

    /** episodeId = "<ani_id>/<number>". Episode n is the n-th in the list unless some are missing. */
    async getStreams(episodeId, { audio = 'sub' } = {}) {
      const [show, ep = ''] = episodeId.split('/')
      const showId = checkId(show)
      const n = Number(ep)
      if (!/^\d+(\.\d+)?$/.test(ep)) throw new Error(`xanime: bad episode id "${episodeId}" (want <show>/<episode>)`)
      const at = async (position: number) =>
        (
          await query<{ e: EpisodePage }>({
            e: episodes(showId, 1, 1, position, `paging{pages} items{data{${EPISODE} ${SOURCES}}}`),
          })
        ).e?.items?.[0]?.data
      let episode = await at(Math.max(1, Math.floor(n)))
      if (!episode || episodeNumber(episode) !== n) {
        const first = (await query<{ p1: EpisodePage }>({ p1: episodes(showId, FIRST, MORE, 1, LIST) })).p1
        const list = (await listPages(showId, first)).flatMap((p) => p?.items ?? [])
        const position = list.findIndex((i) => episodeNumber(i.data) === n)
        if (position < 0) throw new Error(`xanime: no episode ${n} in show ${showId}`)
        episode = await at(position + 1)
      }
      const all = parseServers(
        (episode?.sourcesNode_list ?? []).map((s) => s.data),
        audio,
      )
      const complete = await Promise.all(all.map(isComplete))
      const servers = all.filter((_, i) => complete[i])
      if (!servers.length) throw new Error(`xanime: no ${all.length ? 'complete ' : ''}${audio} for ${episodeId}`)
      return { servers }
    },

    health: () => checkHealth(fetcher, `${BASE}/`),
  }
}

export const xanime: SourceDefinition = {
  id: 'xanime',
  name: 'Xanime',
  // the video hosts (8 and 9 don't exist) are only asked whether a copy is complete
  hostRules: ['xanime.me', ...[1, 2, 3, 4, 5, 6, 7, 10].map((n) => `xanivsrc${n}.org`)].map((match) => ({
    match,
    rateLimit: { requests: 1, perMs: 1000 },
    concurrency: 2,
  })),
  create: createXanime,
}
