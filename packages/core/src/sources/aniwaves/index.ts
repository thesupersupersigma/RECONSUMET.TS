// AniWaves (aniwaves.tv): a brand clone by the 123anime people with its own video servers (EchoVideo). Plain requests
// only, its scripts are never run. Recon and the wrong-upload check: ./README.md
import { type EchoVideo, extractEchoVideo } from '../../extractors/echovideo.ts'
import type { Fetcher } from '../../fetch/index.ts'
import { normalizeTitle, parseTitle, similarity } from '../../match/title.ts'
import { checkHealth } from '../health.ts'
import type { Audio, Episode, SearchResult, Server, Source, SourceDefinition } from '../types.ts'

const BASE = 'https://aniwaves.tv'
/** Search hits that get a tooltip request (the year and the other names are only there). */
const MAX_DETAILS = 8
const TYPES: Record<string, string> = {
  TV: 'TV',
  Movie: 'MOVIE',
  OVA: 'OVA',
  ONA: 'ONA',
  Special: 'SPECIAL',
  'TV Special': 'SPECIAL',
  Music: 'MUSIC',
}
/** sv-id, name, best first. Left out: DatSaV, BYFMS and DGHG (uploads on public file hosts). */
const SERVERS: [sv: string, name: string][] = [
  ['15', 'MuL-AuD'],
  ['12', 'MyCloud'],
  ['4', 'Vidplay'],
]

// the site escapes like PHP's htmlentities(); accents go, as they do when titles are compared
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', deg: '°', times: '×', frac12: '½' }

const unescapeHtml = (s: string) =>
  s
    .replace(/&#(\d{1,6});/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&([a-zA-Z])(?:acute|grave|circ|tilde|uml|cedil|ring|slash);/g, '$1')
    .replace(/&(\w+);/g, (all, name) => ENTITIES[name] ?? all)
    .trim()

export interface Hit {
  id: string
  romaji: string
  english: string
  type: string
  episodes?: number
}

export function parseSearch(html: string): Hit[] {
  const list = html.match(/id="list-items"[\s\S]*?(?=<nav|<aside|$)/)?.[0]
  if (!list) throw new Error('aniwaves: no result list in the search page (layout changed?)')
  const hits: Hit[] = []
  for (const item of list.split('<div class="item ').slice(1)) {
    const m = item.match(/class="name d-title" href="\/watch\/[^"]*-(\d+)" data-jp="([^"]*)">([^<]*)</)
    if (!m || item.includes('href="/genre/erotica"')) continue
    // sub, dub and total: an entry can hold more than its total (Gintama: 265 of 201, the sequels follow on)
    const counts = [...item.matchAll(/class="ep-status [^>]*><span>\s*(\d+)\s*</g)].map((c) => Number(c[1]))
    hits.push({
      id: m[1] as string,
      romaji: unescapeHtml(m[2] as string),
      english: unescapeHtml(m[3] as string),
      type: TYPES[item.match(/<div class="right">([^<]*)</)?.[1]?.trim() ?? ''] ?? 'UNKNOWN',
      episodes: counts.length ? Math.max(...counts) : undefined,
    })
  }
  return hits
}

export interface Details {
  /** Romaji first. */
  names: string[]
  year?: number
}

export function parseTooltip(html: string): Details | null {
  const m = html.match(/class="title d-title" data-jp="([^"]*)">([^<]*)</)
  if (!m) return null
  const others = html.match(/Other names:<\/span><span>([^<]*)</)?.[1] ?? ''
  const year = html.match(/Aired :<\/span><span>[^<]*?\b((?:19|20)\d\d)\b/)?.[1]
  const names = [m[1] as string, m[2] as string, ...others.split(', ')].map(unescapeHtml).filter(Boolean)
  return { names: [...new Set(names)], year: year ? Number(year) : undefined }
}

export function parseEpisodes(id: string, html: string): Episode[] {
  const episodes = new Map<number, Episode>()
  for (const m of html.matchAll(/<li title="([^"]*)"[\s\S]*?<a ([^>]*)>/g)) {
    const attr = (name: string) => (m[2] as string).match(new RegExp(`\\bdata-${name}="([^"]*)"`))?.[1]
    const n = attr('num') ?? ''
    if (!/^\d+(\.\d+)?$/.test(n) || episodes.has(Number(n))) continue
    const title = unescapeHtml((m[1] as string).replace(/^Release: [^-]* - /, ''))
    episodes.set(Number(n), {
      number: Number(n),
      title: !title || /^Episode [\d.]+$/.test(title) ? undefined : title,
      id: `${id}/${Number(n)}`,
      sub: attr('sub') === '1',
      dub: attr('dub') === '1',
    })
  }
  return [...episodes.values()].sort((a, b) => a.number - b.number)
}

/** "<block>:<sv-id>" → link id. Blocks: sub (burnt in), ssub (soft), dub. */
export function parseServers(html: string): Map<string, string> {
  const links = new Map<string, string>()
  for (const block of html.split('data-type="').slice(1)) {
    const type = block.match(/^\w+/)?.[0]
    for (const m of block.matchAll(/data-sv-id="(\d+)" data-link-id="(\w+)"/g)) {
      links.set(`${type}:${m[1]}`, m[2] as string)
    }
  }
  return links
}

const NUMERALS = 'i ii iii iv v vi vii viii ix x'.split(' ')
const ORDINALS = ['', '', 'second', 'third', 'fourth', 'fifth', 'sixth']

function numbers(title: string): number[] {
  return normalizeTitle(title)
    .split(' ')
    .flatMap((w) => [Number(w.match(/\d+/)?.[0] ?? 0), NUMERALS.indexOf(w) + 1, ORDINALS.indexOf(w)])
    .filter((n) => n > 1)
}

/**
 * Is the host's file this show? A few entries hold another one's upload: "Fruits Basket 1st Season" plays
 * fruity-robo-2nd-season, "Aldnoah.Zero Part 2" plays aldnoahzero (the first part).
 */
export function slugFits(slug: string, names: string[]): boolean {
  const file = slug.replace(/-dub$/, '').replace(/-/g, ' ')
  const { base } = parseTitle(file)
  if (!names.some((n) => similarity(parseTitle(n).base, base) >= 0.45)) return false
  const romaji = parseTitle(names[0] ?? '')
  if (Math.max(romaji.season ?? 0, romaji.part ?? 0) < 2) return true
  const known = new Set(names.flatMap(numbers))
  return numbers(file).some((n) => known.has(n))
}

const pathOf = (url: string) => new URL(url).pathname

export function createAniWaves(fetcher: Fetcher): Source {
  const details = new Map<string, Promise<Details | null>>()

  async function get(path: string): Promise<string> {
    const res = await fetcher.request(`${BASE}${path}`, {
      headers: { 'x-requested-with': 'XMLHttpRequest', referer: `${BASE}/` },
    })
    if (res.status !== 200) {
      await res.body.cancel()
      throw new Error(`aniwaves: HTTP ${res.status} for ${path.split('?')[0]}`)
    }
    return res.body.text()
  }

  async function result<T>(path: string): Promise<T | undefined> {
    const text = await get(path)
    try {
      return (JSON.parse(text) as { result?: T }).result
    } catch {
      throw new Error(`aniwaves: ${path.split('?')[0]} is not JSON (site changed?)`)
    }
  }

  function detailsOf(id: string): Promise<Details | null> {
    let d = details.get(id)
    if (!d) {
      d = get(`/ajax/anime/tooltip/${id}`).then(parseTooltip)
      details.set(id, d)
      d.catch(() => details.delete(id))
    }
    return d
  }

  async function video(link: string | undefined): Promise<EchoVideo | undefined> {
    if (!link) return undefined
    const source = await result<{ url?: string }>(`/ajax/sources?id=${link}&asi=0&autoPlay=0`)
    return extractEchoVideo(fetcher, source?.url ?? '')
  }

  async function masterHas(url: string, lang: string): Promise<boolean> {
    const master = await (await fetcher.request(url)).body.text()
    return new RegExp(`TYPE=AUDIO[^\\n]*LANGUAGE="${lang}"`).test(master)
  }

  return {
    id: 'aniwaves',
    name: 'AniWaves',
    baseUrl: BASE,
    kind: 'host',
    upstreams: ['echovideo'],
    corrections: {
      105334: { showId: null }, // Fruits Basket (2019): its entry plays "Fruity Robo"
      20632: { showId: null }, // Aldnoah.Zero: only "Part 2" is listed, and its titles would match
      20853: { showId: null }, // Aldnoah.Zero Part 2: its entry plays the first part
      // the site's English titles count Gintama's seasons differently, and Porori-hen is missing
      20996: { showId: '79117' },
      97889: { showId: '79109' },
      99714: { showId: null },
      // AniList counts episode 0 as 1, the site leaves it out
      19603: { showId: '79483', episodeOffset: -1 }, // Fate/stay night: Unlimited Blade Works
      146065: { showId: '76470', episodeRange: [1, 12] }, // Mushoku Tensei II: that episode 0 isn't on other sources either
      // Ranma 1/2 (1989): the titles are in broadcast order, the files are not (file 19 is episode 16)
      210: { showId: null },
      149939: { showId: null },
      // both Final Chapters specials are one entry
      162314: { showId: '74860', episodeOffset: 1, episodeRange: [2, 2] },
      6336: { showId: '76625' }, // Gundam Unicorn: its search does not know "UC"
    },

    async search(query) {
      const keyword = encodeURIComponent(query.replace('1/2', '½')) // it only finds Ranma as the site spells it
      const html = await get(`/filter?keyword=${keyword}&sort_by=most_relevant`)
      const { base } = parseTitle(query)
      const full = normalizeTitle(query)
      const score = (h: Hit) =>
        Math.max(
          ...[h.romaji, h.english].map(
            (t) => similarity(parseTitle(t).base, base) + similarity(normalizeTitle(t), full),
          ),
        )
      const hits = parseSearch(html).sort((a, b) => score(b) - score(a))
      return Promise.all(
        hits.slice(0, MAX_DETAILS).map(async ({ id, romaji, english, type, episodes }): Promise<SearchResult> => {
          const d = await detailsOf(id)
          const altTitles = [...new Set([english, ...(d?.names ?? [])])].filter((t) => t && t !== romaji)
          return { id, title: romaji, altTitles, type, year: d?.year, episodes }
        }),
      )
    },

    async getShow(id) {
      if (!/^\d+$/.test(id)) throw new Error(`aniwaves: bad show id "${id}"`)
      const d = await detailsOf(id)
      const episodes = parseEpisodes(id, (await result<string>(`/ajax/episode/list/${id}`)) ?? '')
      if (!d || !episodes.length) throw new Error(`aniwaves: no episodes for show ${id}`)
      return { id, title: d.names[0] as string, episodes }
    },

    episodeId: (showId, n) => `${showId}/${n}`,

    /** episodeId = "<show id>/<episode>". */
    async getStreams(episodeId, { audio = 'sub' }: { audio?: Audio } = {}) {
      const [, id, ep] = episodeId.match(/^(\d+)\/(\d+(?:\.\d+)?)$/) ?? []
      if (!id || !ep) throw new Error(`aniwaves: bad episode id "${episodeId}" (want <show id>/<episode>)`)
      const links = parseServers((await result<string>(`/ajax/server/list?servers=${id}&eps=${ep}`)) ?? '')
      const names = (await detailsOf(id))?.names ?? []
      const servers: Server[] = []
      let error: unknown
      const myCloud =
        audio === 'sub' || links.has('sub:15')
          ? await video(links.get('ssub:12')).catch((e) => {
              error = e
            })
          : undefined
      for (const [sv, name] of SERVERS) {
        if (audio === 'dub' && sv === '12') continue
        try {
          const v = sv === '12' ? myCloud : await video(links.get(`${sv === '15' ? 'sub' : audio}:${sv}`))
          if (!v) continue
          if (v.slug && !slugFits(v.slug, names)) throw new Error(`the site plays "${v.slug}" as ${names[0]}`)
          const audioLang = sv !== '15' ? undefined : audio === 'dub' ? 'eng' : 'jpn'
          if (audioLang && !(await masterHas(v.url, audioLang))) continue
          // MuL-AuD's own .vtt files are on a dead domain; MyCloud has the same video (same master path) with SRTs
          const same = sv === '15' && myCloud && pathOf(myCloud.url) === pathOf(v.url)
          const subtitles = sv !== '15' ? v.subtitles : same ? myCloud.subtitles : []
          servers.push({
            name,
            upstream: 'echovideo',
            streams: [{ url: v.url, type: 'hls', quality: 'auto', headers: {}, ...(audioLang ? { audioLang } : {}) }],
            subtitles,
            intro: v.intro,
            outro: v.outro,
          })
        } catch (e) {
          error = e
        }
      }
      if (!servers.length) {
        throw new Error(`aniwaves: no ${audio} of ${episodeId}${error ? `: ${(error as Error).message}` : ''}`)
      }
      return { servers }
    },

    health: () => checkHealth(fetcher, `${BASE}/ajax/anime/tooltip/81553`),
  }
}

export const aniwaves: SourceDefinition = {
  id: 'aniwaves',
  name: 'AniWaves',
  hostRules: ['aniwaves.tv', 'vhscdn.to', 'dragonbyte.cc', 'dpopdrop89.store', 'roburnt10.store'].map((match) => ({
    match,
    rateLimit: { requests: 1, perMs: 1000 },
    concurrency: 2,
  })),
  create: createAniWaves,
}
