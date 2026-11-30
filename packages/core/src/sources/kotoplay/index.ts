// KotoPlay (kotoplay.to) — the Anikoto/MegaPlay group's own site: a JSON API that carries AniList ids. Notes: ./README.md
import { extractMegaPlay } from '../../extractors/megaplay.ts'
import type { Fetcher } from '../../fetch/index.ts'
import { checkHealth } from '../health.ts'
import type { SearchResult, Show, Source, SourceDefinition } from '../types.ts'

const BASE = 'https://kotoplay.to'
const PLAYER = 'https://megaplay.buzz'
const TTL = 10 * 60_000
const TYPES: Record<string, string> = { 'TV SPECIAL': 'SPECIAL', TV_SHORT: 'TV', MUSIC: 'SPECIAL' }

interface ApiAnime {
  slug: string
  title: string
  alternative: string | null
  type: string | null
  rating: string | null
  year: number | null
  /** Planned total, "" when unknown. */
  episodes: string | null
  ep_count: number | null
  genres: { slug: string }[] | null
  ani_id: number | null
}

interface ApiChapter {
  chapter_number: string
  title: string | null
  is_sub: number
  is_dub: number
  /** MegaPlay's stream id. */
  s_id: number | string | null
}

interface ApiShow {
  anime: { slug: string; title: string; ani_id: number | null; chapters?: ApiChapter[] }[]
}

const ENTITIES: Record<string, string> = { '#39': "'", '#34': '"', quot: '"', lt: '<', gt: '>', amp: '&' }
const decodeEntities = (s: string) => s.replace(/&(#39|#34|quot|lt|gt|amp);/g, (_, e: string) => ENTITIES[e] as string)

export function parseSearch(json: { anime: ApiAnime[] }): SearchResult[] {
  const adult = (a: ApiAnime) => a.rating === 'Rx' || a.genres?.some((g) => g.slug === 'hentai')
  return json.anime
    .filter((a) => !adult(a))
    .map((a) => {
      const type = a.type?.toUpperCase()
      return {
        id: a.slug,
        title: decodeEntities(a.title),
        altTitles: a.alternative && a.alternative !== a.title ? [decodeEntities(a.alternative)] : [],
        type: type ? (TYPES[type] ?? type) : undefined,
        year: a.year || undefined,
        episodes: Number(a.episodes) || a.ep_count || undefined,
        anilistId: a.ani_id || undefined,
      }
    })
}

/** The reply also lists related shows, without chapters. */
export function parseShow(json: ApiShow, slug: string): { show: Show; streamIds: Map<string, string> } {
  const a = json.anime.find((x) => x.slug === slug)
  if (!a?.chapters) throw new Error(`kotoplay: no episode list for ${slug} (API changed?)`)
  const chapters = a.chapters.filter((c) => /^\d+(\.\d+)?$/.test(c.chapter_number) && /^\d+$/.test(String(c.s_id)))
  const id = (c: ApiChapter) => `${slug}/${Number(c.chapter_number)}`
  const episodes = chapters.map((c) => ({
    number: Number(c.chapter_number),
    title: c.title && !/^Episode \d+$/.test(c.title) ? decodeEntities(c.title) : undefined,
    id: id(c),
    sub: !!c.is_sub,
    dub: !!c.is_dub,
  }))
  return {
    show: {
      id: slug,
      title: decodeEntities(a.title),
      episodes: episodes.sort((x, y) => x.number - y.number),
      anilistId: a.ani_id || undefined,
    },
    streamIds: new Map(chapters.map((c) => [id(c), String(c.s_id)])),
  }
}

export function createKotoPlay(fetcher: Fetcher): Source {
  const cache = new Map<string, { at: number; data: ReturnType<typeof parseShow> }>()

  const api = async <T>(path: string): Promise<T> => {
    const res = await fetcher.request(`${BASE}/data${path}`, { headers: { accept: 'application/json' } })
    if (res.status !== 200) {
      await res.body.cancel()
      throw new Error(`kotoplay: HTTP ${res.status} for ${path}`)
    }
    return res.body.json<T>()
  }

  async function load(slug: string) {
    for (const [k, v] of cache) if (Date.now() - v.at > TTL) cache.delete(k)
    const hit = cache.get(slug)
    if (hit) return hit.data
    const data = parseShow(await api<ApiShow>(`/anime?slug=${encodeURIComponent(slug)}`), slug)
    cache.set(slug, { at: Date.now(), data })
    return data
  }

  return {
    id: 'kotoplay',
    name: 'KotoPlay',
    baseUrl: BASE,
    kind: 'host',
    upstreams: ['megaplay'],
    corrections: {
      // Attack on Titan season 3 is one 22-episode entry
      99147: { showId: 'attack-on-titan-season-3-3jgrx', episodeRange: [1, 12] },
      104578: { showId: 'attack-on-titan-season-3-3jgrx', episodeOffset: 12, episodeRange: [13, 22] },
    },

    async search(query) {
      return parseSearch(await api(`/browse?keyword=${encodeURIComponent(query)}&page=1`))
    },

    async getShow(slug) {
      return (await load(slug)).show
    },

    episodeId: (slug, n) => `${slug}/${n}`,

    async getStreams(episodeId, { audio = 'sub' } = {}) {
      if (!/^[\w-]+\/\d+(\.\d+)?$/.test(episodeId)) {
        throw new Error(`kotoplay: bad episode id "${episodeId}" (want <slug>/<episode>)`)
      }
      const { show, streamIds } = await load(episodeId.split('/')[0] as string)
      const ep = show.episodes.find((e) => e.id === episodeId)
      if (!ep?.[audio]) throw new Error(`kotoplay: no ${audio} for ${episodeId}`)
      try {
        const url = `${PLAYER}/stream/s-2/${streamIds.get(episodeId)}/${audio}`
        return { servers: await extractMegaPlay(fetcher, url, `${BASE}/`) }
      } catch (e) {
        throw new Error(`kotoplay: ${(e as Error).message}`, { cause: e })
      }
    },

    health: () => checkHealth(fetcher, `${BASE}/data/suggest?q=one+piece`),
  }
}

export const kotoplay: SourceDefinition = {
  id: 'kotoplay',
  name: 'KotoPlay',
  hostRules: [
    { match: 'kotoplay.to', rateLimit: { requests: 1, perMs: 1000 }, concurrency: 2 },
    { match: 'megaplay.buzz', rateLimit: { requests: 1, perMs: 1000 }, concurrency: 2 },
  ],
  create: createKotoPlay,
}
