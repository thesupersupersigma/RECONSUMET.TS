// AnimeNoSub (animenosub.to): a WordPress site; only its own uploads on Vidmoly are used. Recon notes: ./README.md
import { extractVidmoly, VIDMOLY_HOSTS } from '../../extractors/vidmoly.ts'
import type { Fetcher } from '../../fetch/index.ts'
import { stripStructure } from '../../match/matcher.ts'
import { normalizeTitle, parseTitle } from '../../match/title.ts'
import { checkHealth } from '../health.ts'
import type { Audio, Episode, SearchResult, Source, SourceDefinition } from '../types.ts'

const BASE = 'https://animenosub.to'
const TTL = 10 * 60_000
const SLUG = /^[\w%-]+$/

const ENTITIES: Record<string, string> = { amp: '&', quot: '"', lt: '<', gt: '>', hellip: '…', nbsp: ' ' }
const decode = (s: string) =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&(\w+);/g, (m, k) => ENTITIES[k] ?? m)
    .trim()

const DUB = /\s*\(?\bdub(?:bed)?\b\)?\s*$/i
/** The title without what only says which release it is: "X BD", "X (Uncensored)", "X DUB". */
const bare = (t: string) =>
  t
    .replace(DUB, '')
    .replace(/\s*\(Uncensored\)/i, '')
    .replace(/\s+BD$/, '')
    .trim()

/** "SPY×FAMILY" is mostly "Spy x Family" here. */
const cross = (t: string) => t.replace(/\s*×\s*/g, ' x ')
const parse = (t: string) => parseTitle(cross(t))
const marked = (t: string) => {
  const { season = 1, part = 1 } = parse(t)
  return season > 1 || part > 1
}

interface Row {
  slug: string
  title: string
  /** TV, Movie, BD, OVA, ONA, Special, Live Action. */
  type: string
}

export function parseSearch(html: string): Row[] {
  if (!html.includes('class="listupd"')) throw new Error('animenosub: no result list in the search page')
  return html
    .split('<article class="bs"')
    .slice(1)
    .flatMap((part) => {
      const slug = part.match(/href="https:\/\/animenosub\.to\/anime\/([^"/]+)\/"/)?.[1]
      const title = part.match(/\stitle="([^"]+)"/)?.[1]
      const type = part.match(/class="typez ([^"]*)"/)?.[1] ?? ''
      return slug && title ? [{ slug, title: decode(title), type }] : []
    })
}

interface ListedEpisode {
  number: number
  title?: string
  page: string
}

interface ShowPage {
  title: string
  alt: string[]
  type: string
  year?: number
  /** Planned number of episodes. */
  total?: number
  genres: string[]
  episodes: ListedEpisode[]
}

/** One string, separated by commas, which titles contain too: drop fragments that say no more than the title. */
export function altTitles(s: string, title: string): string[] {
  const words = new Set(normalizeTitle(title).split(' '))
  const parts = s.split(',').filter(
    (t) =>
      !normalizeTitle(t)
        .split(' ')
        .every((w) => words.has(w)),
  )
  return [...new Set(parts.map((t) => t.trim()))]
}

export function parseShow(html: string): ShowPage {
  const title = decode(html.match(/<h1 class="entry-title"[^>]*>([^<]+)/)?.[1] ?? '')
  const list = html.split('class="eplister"')[1]
  if (!title || !list) throw new Error('animenosub: no show in the page (layout changed?)')
  const field = (key: string) => (html.match(new RegExp(`<b>${key}:</b>\\s*(?:<a[^>]*>)?([^<]+)`))?.[1] ?? '').trim()
  const year = (s: string) => Number(s.match(/\b(?:19|20)\d{2}\b/)?.[0]) || undefined
  const type = field('Type')

  const rows = [
    ...list.matchAll(
      /<a href="https:\/\/animenosub\.to\/([^"/]+)\/">\s*<div class="epl-num">([^<]*)<\/div>\s*<div class="epl-title">([^<]*)/g,
    ),
  ]
  const byNumber = new Map<number, ListedEpisode>()
  for (const [, page = '', label = '', text = ''] of rows) {
    const n = label.trim().match(/^(\d+)(?=$|\s)(?!\s*SP)/i)?.[1]
    const number = n ? Number(n) : rows.length === 1 && /^(?:movie)?$/i.test(label.trim()) ? 1 : undefined
    if (number === undefined || byNumber.has(number)) continue
    const name = decode(text)
    const generic =
      !name || /\bEpisode \d+\b/i.test(name) || normalizeTitle(name).startsWith(normalizeTitle(bare(title)))
    byNumber.set(number, { number, title: generic ? undefined : name, page })
  }
  return {
    title,
    alt: altTitles(decode(html.match(/class="alter">([^<]*)/)?.[1] ?? ''), title),
    type,
    year: year(field('Season')) ?? year(field('Released')),
    total: Number(field('Episodes')) || undefined,
    genres: [...(html.match(/class="genxed">([\s\S]*?)<\/div>/)?.[1] ?? '').matchAll(/\/genres\/([\w-]+)\//g)].map(
      (m) => m[1] as string,
    ),
    episodes: [...byNumber.values()].sort((a, b) => a.number - b.number),
  }
}

const titlesOf = (s: ShowPage) => [bare(s.title), ...s.alt]

const usable = (s: ShowPage) =>
  s.episodes.length > 0 && !s.genres.some((g) => ['hentai', 'erotica', 'live-action'].includes(g))

/** What the matcher sees. A sequel's other titles often include the bare title of the first season: not those. */
export function toResult(slug: string, show: ShowPage): SearchResult {
  const title = cross(bare(show.title))
  const movie = show.type === 'Movie'
  return {
    id: slug,
    title,
    altTitles: show.alt.map(cross).filter((t) => t !== title && (marked(t) || isName(t, show))),
    type: /^(?:TV|Movie|OVA|ONA|Special)$/.test(show.type) ? show.type.toUpperCase() : 'UNKNOWN',
    year: show.year,
    episodes: movie ? 1 : (show.total ?? show.episodes.at(-1)?.number),
  }
}

/**
 * A title without a season or part that is the show's own. A sequel also lists its franchise's ("SPY×FAMILY" on
 * "Spy x Family Part 2"), which isn't.
 */
function isName(t: string, show: ShowPage) {
  return !marked(t) && !titlesOf(show).some((s) => marked(s) && parse(s).base === parse(t).base)
}

/** Orders the seasons and parts of one franchise. */
function rank(show: ShowPage) {
  const highest = (k: 'season' | 'part') => Math.max(1, ...titlesOf(show).map((t) => parse(t)[k] ?? 1))
  return highest('season') * 100 + highest('part')
}

export interface Embed {
  url: string
  /** undefined = the label doesn't say. */
  audio?: Audio | 'raw'
}

/** The Vidmoly embeds. The host decides: the server names on the labels are sometimes swapped. */
export function parseEmbeds(html: string): Embed[] {
  const select = html.match(/<select class="mirror"[\s\S]*?<\/select>/)?.[0]
  if (!select) throw new Error('animenosub: no server list in the episode page')
  const out: Embed[] = []
  for (const [, b64 = '', label = ''] of select.matchAll(/<option value="([\w+/=]+)"[^>]*>\s*([^<]*)/g)) {
    const src = Buffer.from(b64, 'base64')
      .toString()
      .match(/<iframe[^>]*?\ssrc=["']?([^"'\s>]+)/i)?.[1]
      ?.replace(/^\/\//, 'https://')
    if (!src || !URL.canParse(src) || !VIDMOLY_HOSTS.includes(new URL(src).hostname.replace(/^www\./, ''))) continue
    const audio = label.match(/\b(raw|dub|sub)/i)?.[1]?.toLowerCase() as Embed['audio']
    out.push({ url: src, audio })
  }
  return out
}

export function createAnimenosub(fetcher: Fetcher): Source {
  const cache = new Map<string, { at: number; show: ShowPage }>()

  async function page(path: string): Promise<string> {
    const res = await fetcher.request(`${BASE}${path}`)
    if (res.status === 200) return res.body.text()
    await res.body.cancel()
    throw new Error(`animenosub: HTTP ${res.status} for ${path}`)
  }

  async function load(slug: string): Promise<ShowPage> {
    if (!SLUG.test(slug)) throw new Error(`animenosub: bad show id "${slug}"`)
    for (const [k, v] of cache) if (Date.now() - v.at > TTL) cache.delete(k)
    const hit = cache.get(slug)
    if (hit) return hit.show
    const show = parseShow(await page(`/anime/${slug}/`))
    cache.set(slug, { at: Date.now(), show })
    return show
  }

  async function rows(query: string): Promise<Row[]> {
    // the site's search takes typographic quotes literally and has none in its titles
    const q = cross(query).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-')
    return parseSearch(await page(`/?s=${encodeURIComponent(q)}`))
  }

  /** Most dubs are a show of their own with the same title + "DUB". */
  async function dubShow(title: string): Promise<ShowPage | undefined> {
    const row = (await rows(`${title} DUB`)).find(
      (r) => DUB.test(r.title) && normalizeTitle(bare(r.title)) === normalizeTitle(title),
    )
    return row && load(row.slug)
  }

  return {
    id: 'animenosub',
    name: 'AnimeNoSub',
    baseUrl: BASE,
    kind: 'host',
    upstreams: ['vidmoly'],
    corrections: {
      // the site has the Director's Cut: 13 double-length episodes instead of 25
      21355: { showId: null },
      // no other titles on its page, and the site's search doesn't find "½" for "1/2"
      185731: { showId: 'ranma-%c2%bd-2024-2nd-season' },
    },

    async search(query) {
      let found = await rows(query)
      if (!found.length && stripStructure(query) !== query) found = await rows(stripStructure(query))
      found = found.filter((r) => SLUG.test(r.slug) && !DUB.test(r.title) && !/live.action/i.test(r.type + r.title))
      const same = (a: Row, b: Row) => normalizeTitle(bare(a.title)) === normalizeTitle(bare(b.title))
      const bd = (r: Row) => / BD(?: \(|$)/.test(r.title)
      found = found.filter((r) => !bd(r) || !found.some((o) => !bd(o) && same(o, r)))
      const shows = await Promise.all(found.map(async ({ slug }) => ({ slug, show: await load(slug) })))
      const good = shows.filter(({ show }) => usable(show))

      // A sequel scores like the first season where that one is missing: only offer it together with what comes before
      // it, or when the query means the sequel.
      const base = parse(query).base
      const kept = good.filter(({ show }) => {
        const titles = titlesOf(show)
        return !titles.some(marked) || marked(query) || titles.some((t) => isName(t, show) && parse(t).base === base)
      })
      const sequels = good.filter((g) => !kept.includes(g)).sort((a, b) => rank(a.show) - rank(b.show))
      for (const g of sequels) {
        const bases = new Set(titlesOf(g.show).map((t) => parse(t).base))
        const before = ({ show }: typeof g) =>
          rank(show) < rank(g.show) && titlesOf(show).some((t) => bases.has(parse(t).base))
        if (kept.some(before)) kept.push(g)
      }
      return kept.map(({ slug, show }) => toResult(slug, show))
    },

    async getShow(slug) {
      const show = await load(slug)
      if (!usable(show)) throw new Error(`animenosub: no show ${slug}`)
      const episodes = show.episodes.map(
        (e): Episode => ({ number: e.number, title: e.title, id: `${slug}/${e.number}` }),
      )
      return { id: slug, title: bare(show.title), episodes }
    },

    episodeId: (slug, n) => `${slug}/${n}`,

    /** episodeId = "<show slug>/<episode>"; the episode page's own slug comes from the show page. */
    async getStreams(episodeId, { audio = 'sub' }: { audio?: Audio } = {}) {
      const [, slug = '', n = ''] = episodeId.match(/^([\w%-]+)\/(\d+)$/) ?? []
      if (!slug) throw new Error(`animenosub: bad episode id "${episodeId}" (want <slug>/<episode>)`)
      const show = await load(slug)
      if (!usable(show)) throw new Error(`animenosub: no show ${slug}`)
      const errors: string[] = []
      /** The first embed of the wanted audio whose file still exists. */
      const resolve = async (s: ShowPage | undefined, unlabelled: Audio) => {
        const listed = s?.episodes.find((e) => e.number === Number(n))
        const embeds = listed ? parseEmbeds(await page(`/${listed.page}/`)) : []
        for (const e of embeds) {
          if ((e.audio ?? unlabelled) !== audio) continue
          try {
            return await extractVidmoly(fetcher, e.url)
          } catch (err) {
            errors.push((err as Error).message)
          }
        }
      }
      let server = await resolve(show, 'sub')
      if (!server && audio === 'dub') server = await resolve(await dubShow(bare(show.title)), 'dub')
      if (!server) throw new Error([`animenosub: no ${audio} file for ${episodeId}`, ...errors].join('; '))
      return { servers: [server] }
    },

    health: () => checkHealth(fetcher, `${BASE}/anime-sitemap1.xml`),
  }
}

export const animenosub: SourceDefinition = {
  id: 'animenosub',
  name: 'AnimeNoSub',
  hostRules: ['animenosub.to', ...VIDMOLY_HOSTS].map((match) => ({
    match,
    rateLimit: { requests: 1, perMs: 1000 },
    concurrency: 2,
  })),
  create: createAnimenosub,
}
