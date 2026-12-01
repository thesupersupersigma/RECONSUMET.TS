// AniHQ (anihq.cc): own hardsubbed uploads on shared file hosts, one entry per AniList entry. Notes: ./README.md
import { extractMixdrop } from '../../extractors/mixdrop.ts'
import { extractUqload } from '../../extractors/uqload.ts'
import { extractVoe } from '../../extractors/voe.ts'
import type { Fetcher } from '../../fetch/index.ts'
import { normalizeTitle, parseTitle, similarity } from '../../match/title.ts'
import { checkHealth } from '../health.ts'
import type { Audio, Episode, SearchResult, Server, Source, SourceDefinition } from '../types.ts'

const BASE = 'https://anihq.cc'
const MEMO_MS = 600_000
/** The site's search returns at most this many rows, not best first. */
const MAX_ROWS = 24
/** Show pages read per search. */
const MAX_PAGES = 8
const SLUG = '(?:[\\w-]|%[\\da-f]{2})+'

const ENTITIES: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' }
const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/&(?:#(\d+)|([a-z]+));/g, (m, n, name) => (n ? String.fromCodePoint(Number(n)) : (ENTITIES[name] ?? m)))
    .replace(/\s+/g, ' ')
    .trim()

/** A heading: one span per language, English first, or a bare title. */
function titles(html: string): string[] {
  const spans = [...html.matchAll(/<span[^>]*>([\s\S]*?)<\/span>/g)].map((m) => text(m[1] as string))
  return (spans.length ? spans : [text(html)]).filter(Boolean)
}

type Extractor = (fetcher: Fetcher, embedUrl: string) => Promise<Server>

/** By the embed's host, best first: the site's "Stream-2" is another host from page to page. */
const EXTRACTORS: Record<string, Extractor> = {
  'voe.sx': extractVoe,
  'uqload.vc': extractUqload,
  'mixdrop.ag': extractMixdrop,
}

interface Embed {
  audio: Audio
  url: string
  extract: Extractor
}

export function parseSearch(html: string): { slug: string; titles: string[] }[] {
  return html
    .split(/<a href="/)
    .slice(1)
    .flatMap((row) => {
      const slug = row.match(new RegExp(`^${BASE}/anime-show/(${SLUG})/"`, 'i'))?.[1]
      const heading = row.match(/<h3[^>]*>([\s\S]*?)<\/h3>/)?.[1]
      return slug && heading ? [{ slug, titles: titles(heading) }] : []
    })
}

export interface ShowPage {
  result: SearchResult
  adult: boolean
  /** Pages of the newest episodes (at most ten), by number. */
  pages: Map<number, string>
}

const watchUrl = new RegExp(`<a href="(${BASE}/watch/${SLUG}/)"[^>]*>([\\s\\S]*?)</a>`, 'gi')

/** "12", or "One Punch Man 3 Episode 0". */
const episodeNumber = (label: string) => label.match(/^(?:.*\bEpisode )?(\d+(?:\.\d+)?)$/)?.[1]

function toEpisodes(slug: string, pages: Map<number, string>): Episode[] {
  return [...pages.keys()].sort((a, b) => a - b).map((number) => ({ number, id: `${slug}/${number}` }))
}

export function parseShow(html: string, slug: string): ShowPage {
  const heading = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1]
  const facts = new Map(
    [...html.matchAll(/<dt[^>]*>([^<]+)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/g)].map((m) => [
      m[1] as string,
      text(m[2] as string),
    ]),
  )
  if (!heading || !facts.has('Type')) throw new Error(`anihq: no show data on ${slug} (layout changed?)`)
  const fact = (name: string) => facts.get(name)?.replace(/^N\/A$/, '') || undefined
  const pages = new Map<number, string>()
  for (const m of html.matchAll(watchUrl)) {
    const n = episodeNumber(text(m[2] as string))
    if (n) pages.set(Number(n), m[1] as string)
  }
  const all = titles(heading)
  const title = all.at(-1) as string
  const type = fact('Type')?.toUpperCase().replace(/^TV.*/, 'TV') ?? ''
  const year = fact('Released Year') ?? fact('Aired')?.match(/\d{4}/)?.[0]
  return {
    result: {
      id: slug,
      title,
      // not the synonyms: the seasons of a show share them
      altTitles: [...new Set([...all, fact('English'), fact('Native')])].filter((t): t is string => !!t && t !== title),
      type: /^(?:TV|MOVIE|OVA|ONA|SPECIAL)$/.test(type) ? type : 'UNKNOWN',
      year: Number(year) || undefined,
      // AniList's count; a show without one is still running
      episodes: Number(fact('Episodes')) || Math.max(0, ...pages.keys()) || undefined,
    },
    adult: /\bhentai\b/i.test(fact('Genres') ?? ''),
    pages,
  }
}

/** A watch page carries its show's whole list; a movie's has none. */
export function parseWatch(html: string): { slug?: string; pages: Map<number, string>; embeds: Embed[] } {
  const pages = new Map<number, string>()
  const item = new RegExp(
    `<a href="(${BASE}/watch/${SLUG}/)" class="[^"]*\\bepisode-list-item\\b[^"]*" data-episode-search-query="([^"]*)"`,
    'gi',
  )
  for (const m of html.matchAll(item)) {
    const n = episodeNumber(text(m[2] as string))
    if (n && !pages.has(Number(n))) pages.set(Number(n), m[1] as string)
  }
  return {
    slug: html.match(new RegExp(`<li><a href='${BASE}/anime-show/(${SLUG})/'`, 'i'))?.[1],
    pages,
    embeds: [...html.matchAll(/data-embed-id="([\w+/=]+):([\w+/=]+)"/g)].flatMap((m) => {
      const [label = '', url = ''] = m.slice(1).map((s) => Buffer.from(s as string, 'base64').toString('utf8'))
      const audio = label.match(/(sub|dub)$/i)?.[1]?.toLowerCase() as Audio | undefined
      const extract = URL.canParse(url) ? EXTRACTORS[new URL(url).hostname] : undefined
      return audio && extract ? [{ audio, url, extract }] : []
    }),
  }
}

/** The site's slug for a title: the search can't find titles made of short words ("K-ON!"). */
const slugify = (title: string) => normalizeTitle(title).replace(/ /g, '-')

export function createAniHq(fetcher: Fetcher): Source {
  const page = async (url: string) => {
    const res = await fetcher.request(url)
    if (res.status === 200) return res.body.text()
    await res.body.cancel()
    throw new Error(`anihq: HTTP ${res.status} for ${url}`)
  }

  // search, getShow and getStreams need the same pages
  const memo = new Map<string, { at: number; value: Promise<unknown> }>()
  const cached = <T>(key: string, load: () => Promise<T>): Promise<T> => {
    const hit = memo.get(key)
    if (hit && Date.now() - hit.at < MEMO_MS) return hit.value as Promise<T>
    if (memo.size > 200) memo.clear()
    const value = load()
    memo.set(key, { at: Date.now(), value })
    value.catch(() => memo.delete(key))
    return value
  }

  const getShowPage = (slug: string) =>
    cached(`show ${slug}`, async () => {
      if (!new RegExp(`^${SLUG}$`, 'i').test(slug)) throw new Error(`anihq: bad show id "${slug}"`)
      return parseShow(await page(`${BASE}/anime-show/${slug}/`), slug)
    })

  const getWatch = async (url: string, slug: string) => {
    const watch = parseWatch(await page(url))
    if (watch.slug !== slug) throw new Error(`anihq: ${url} is not an episode of ${slug}`)
    return watch
  }

  /** The episode pages of a show that has videos: half of the site's shows are placeholders without any. */
  const getPages = (slug: string) =>
    cached(`list ${slug}`, async () => {
      const show = await getShowPage(slug)
      const [newest] = show.pages.values()
      if (!newest) throw new Error(`anihq: ${slug} has no episodes`)
      const watch = await getWatch(newest, slug)
      const pages = watch.pages.size ? watch.pages : show.pages
      const first = pages.get(1)
      if (!watch.embeds.length && (!first || first === newest || !(await getWatch(first, slug)).embeds.length)) {
        throw new Error(`anihq: ${slug} has no videos`)
      }
      const count = show.result.episodes ?? Number.POSITIVE_INFINITY
      if (count === 1 && pages.size > 1) throw new Error(`anihq: ${slug} is cut into ${pages.size} videos`)
      return new Map([...pages].filter(([n]) => n <= count)) // surplus ones belong to other shows
    })

  return {
    id: 'anihq',
    name: 'AniHQ',
    baseUrl: BASE,
    kind: 'host',
    upstreams: ['voe', 'uqload', 'mixdrop'],

    async search(query) {
      const json = await page(`${BASE}/wp-json/kiranime/v1/anime/search?query=${encodeURIComponent(query)}`)
      const rows = parseSearch((JSON.parse(json) as { result?: string }).result ?? '')
      const wanted = parseTitle(query).base
      const close = rows
        .map(({ slug, titles }) => {
          const bases = titles.map((t) => parseTitle(t).base)
          const extra = Math.min(...bases.map((b) => Math.abs(b.length - wanted.length)))
          return { slug, sim: Math.max(0, ...bases.map((b) => similarity(wanted, b))), extra }
        })
        .filter((r) => r.sim >= 0.6)
        .sort((a, b) => b.sim - a.sim || a.extra - b.extra)
        .slice(0, MAX_PAGES)
      const shows: (ShowPage | null)[] = await Promise.all(close.map((r) => getShowPage(r.slug)))
      const guess = slugify(query)
      if (rows.length >= MAX_ROWS && !close.some((r) => r.sim === 1)) {
        // "-2": WordPress's name for a second show whose title boils down to the same slug ("K-ON!!")
        const pages = [guess, `${guess}-2`].map((slug) => getShowPage(slug).catch(() => null))
        shows.push(...(await Promise.all(pages)))
      }
      return shows.filter((s): s is ShowPage => !!s && !s.adult).map((s) => s.result)
    },

    async getShow(slug) {
      const [show, pages] = await Promise.all([getShowPage(slug), getPages(slug)])
      return { id: slug, title: show.result.title, episodes: toEpisodes(slug, pages) }
    },

    episodeId: (slug, n) => `${slug}/${n}`,

    /** episodeId = "<slug>/<number>". The episode pages' own names don't follow from it, so the list is read first. */
    async getStreams(episodeId, { audio = 'sub' } = {}) {
      const [, slug, n] = episodeId.match(new RegExp(`^(${SLUG})/(\\d+(?:\\.\\d+)?)$`, 'i')) ?? []
      if (!slug || !n) throw new Error(`anihq: bad episode id "${episodeId}" (want <slug>/<number>)`)
      const url = (await getPages(slug)).get(Number(n))
      if (!url) throw new Error(`anihq: no episode ${episodeId}`)
      const { embeds } = await getWatch(url, slug)
      const wanted = Object.values(EXTRACTORS).flatMap((extract) => {
        const embed = embeds.find((e) => e.audio === audio && e.extract === extract)
        return embed ? [extract(fetcher, embed.url)] : []
      })
      if (!wanted.length) throw new Error(`anihq: no ${audio} video for ${episodeId}`)
      const results = await Promise.allSettled(wanted)
      const servers = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))
      if (!servers.length) {
        const reasons = results.flatMap((r) => (r.status === 'rejected' ? [(r.reason as Error).message] : []))
        throw new Error(`anihq: no server works for ${episodeId}: ${reasons.join('; ')}`)
      }
      return { servers }
    },

    health: () => checkHealth(fetcher, `${BASE}/wp-json/kiranime/v1/anime/search?query=frieren`),
  }
}

export const anihq: SourceDefinition = {
  id: 'anihq',
  name: 'AniHQ',
  hostRules: ['anihq.cc', 'voe.sx', 'uqload.vc', 'mixdrop.ag', 'mxdrop.click'].map((match) => ({
    match,
    rateLimit: { requests: 1, perMs: 1000 },
    concurrency: 2,
  })),
  create: createAniHq,
}
