// AnimeX (animex.one): open GraphQL/JSON for search and episode lists, its own "ANMX" server (Vidcloud) for the video.
// Keyed by AniList id. Recon notes: ./README.md
import { createVidcloud, VIDCLOUD_RULES } from '../../extractors/vidcloud.ts'
import type { Fetcher } from '../../fetch/index.ts'
import { checkHealth } from '../health.ts'
import type { Episode, SearchResult, Source, SourceDefinition } from '../types.ts'

const BASE = 'https://animex.one'
const GRAPHQL = 'https://graphql.animex.one/graphql'
const FIELDS = 'id anilistId titleRomaji titleEnglish format episodeCount seasonYear isAdult genres'
const TYPES: Record<string, string> = { TV_SHORT: 'TV', MUSIC: 'SPECIAL' }
/** How many missing episodes at the end of AnimeX's list are looked for on Vidcloud, one request each. */
const TAIL = 3

interface ApiAnime {
  /** AnimeX's slug. */
  id: string
  anilistId: number | null
  titleRomaji: string | null
  titleEnglish: string | null
  format: string | null
  episodeCount: number | null
  seasonYear: number | null
  isAdult: boolean | null
  genres: string[] | null
}

interface ApiEpisode {
  number: number
  titles?: Record<string, string> | null
  hasSub?: boolean
  hasDub?: boolean
}

const isAdult = (a: ApiAnime) => !!a.isAdult || !!a.genres?.includes('Hentai')

function result(a: ApiAnime, anilistId: number): SearchResult {
  const title = a.titleRomaji ?? a.titleEnglish ?? a.id
  return {
    id: String(anilistId),
    title,
    altTitles: a.titleEnglish && a.titleEnglish !== title ? [a.titleEnglish] : [],
    type: a.format ? (TYPES[a.format] ?? a.format) : undefined,
    year: a.seasonYear ?? undefined,
    episodes: a.episodeCount || undefined,
    anilistId,
  }
}

export function parseSearch(items: ApiAnime[]): SearchResult[] {
  return items.flatMap((a) => (a.anilistId && !isAdult(a) ? [result(a, a.anilistId)] : []))
}

/** hasSub/hasDub count every server: "false" holds for Vidcloud too, "true" may be another server's. */
export function parseEpisodes(json: ApiEpisode[], showId: string): Episode[] {
  return json
    .filter((e) => Number.isSafeInteger(e.number) && e.number >= 0)
    .map((e) => ({
      number: e.number,
      title: e.titles?.en ?? e.titles?.['x-jat'],
      id: `${showId}/${e.number}`,
      sub: e.hasSub === false ? false : undefined,
      dub: e.hasDub === false ? false : undefined,
    }))
    .sort((a, b) => a.number - b.number)
}

export function createAnimeX(fetcher: Fetcher): Source {
  const vidcloud = createVidcloud(fetcher)
  /** Shows AnimeX lists but Vidcloud lacks, as `lookup` found them: search must not bring them back. */
  const missing = new Set<number>()

  const json = async <T>(url: string, body?: object): Promise<T> => {
    const res = await fetcher.request(
      url,
      body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) },
    )
    if (res.status !== 200) {
      await res.body.cancel()
      throw new Error(`animex: HTTP ${res.status} for ${new URL(url).pathname}`)
    }
    return res.body.json<T>()
  }
  const graphql = async <T>(query: string, variables: object): Promise<T> => {
    const { data, errors } = await json<{ data: T | null; errors?: { message: string }[] }>(GRAPHQL, {
      query,
      variables,
    })
    if (!data || errors?.length) throw new Error(`animex: GraphQL: ${errors?.[0]?.message ?? 'no data'}`)
    return data
  }

  /** null = not on AnimeX, or adult. */
  const anime = async (id: string): Promise<ApiAnime | null> => {
    if (!/^\d+$/.test(id)) throw new Error(`animex: bad show id "${id}" (want an AniList id)`)
    const query = `query($id:Int){anime(anilistId:$id){${FIELDS}}}`
    const { anime: a } = await graphql<{ anime: ApiAnime | null }>(query, { id: Number(id) })
    return a && a.anilistId === Number(id) && !isAdult(a) ? a : null
  }

  const ours = async <T>(p: Promise<T>): Promise<T> => {
    try {
      return await p
    } catch (e) {
      throw new Error(`animex: ${(e as Error).message}`, { cause: e })
    }
  }

  return {
    id: 'animex',
    name: 'AnimeX',
    baseUrl: BASE,
    kind: 'host',
    upstreams: ['vidcloud'],

    async search(q) {
      const query = `query($q:String){catalogAnime(filter:{query:$q,includeAdult:false},limit:20,offset:0){items{${FIELDS}}}}`
      const { catalogAnime } = await graphql<{ catalogAnime: { items: ApiAnime[] } }>(query, { q })
      return parseSearch(catalogAnime.items).filter((r) => !missing.has(Number(r.id)))
    },

    async lookup({ anilistId }) {
      const a = await anime(String(anilistId))
      const found = a && (await ours(vidcloud.find(anilistId, 1))) !== 'no-anime'
      if (found) missing.delete(anilistId)
      else missing.add(anilistId)
      return found ? result(a, anilistId) : null
    },

    async getShow(id) {
      const a = await anime(id)
      if (!a) throw new Error(`animex: no show ${id}`)
      const list = await json<ApiEpisode[]>(`https://pp.animex.one/rest/api/episodes?id=${encodeURIComponent(a.id)}`)
      const episodes = parseEpisodes(list, id)
      // Vidcloud is hours to days behind on airing shows, and some AnimeX lists run on into the next season.
      // shortcut: gaps earlier in the list stay listed; check every episode if a request per episode gets affordable
      let misses = 0
      for (; misses < TAIL; misses++) {
        const last = episodes.at(-1)
        if (!last || typeof (await ours(vidcloud.find(id, last.number))) === 'number') break
        episodes.pop()
      }
      const count = misses === TAIL ? a.episodeCount : null
      return {
        id,
        title: result(a, Number(id)).title,
        episodes: count ? episodes.filter((e) => e.number <= count) : episodes,
        anilistId: Number(id),
      }
    },

    episodeId: (showId, n) => `${showId}/${n}`,

    async getStreams(episodeId, { audio = 'sub' } = {}) {
      const [, id, n] = episodeId.match(/^(\d+)\/(\d+)$/) ?? []
      if (!id || !n) throw new Error(`animex: bad episode id "${episodeId}" (want <anilistId>/<episode>)`)
      const found = await ours(vidcloud.find(id, n))
      if (typeof found !== 'number') throw new Error(`animex: Vidcloud doesn't have ${episodeId} (${found})`)
      const servers = await ours(vidcloud.servers(found, audio))
      if (!servers.length) throw new Error(`animex: no ${audio} for ${episodeId}`)
      return { servers }
    },

    health: () => checkHealth(fetcher, 'https://plyr.animex.one/e/21519/1'),
  }
}

export const animex: SourceDefinition = {
  id: 'animex',
  name: 'AnimeX',
  hostRules: [{ match: 'animex.one', rateLimit: { requests: 1, perMs: 1000 }, concurrency: 2 }, ...VIDCLOUD_RULES],
  create: createAnimeX,
}
