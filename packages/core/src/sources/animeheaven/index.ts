// AnimeHeaven (animeheaven.me): old PHP site, own hardsubbed 720p MP4s. No ids, no dub. Notes: ./README.md
import type { Fetcher } from '../../fetch/index.ts'
import { parseTitle, similarity, stripStructure } from '../../match/index.ts'
import { checkHealth } from '../health.ts'
import type { SearchResult, Server, Source, SourceDefinition } from '../types.ts'

const BASE = 'https://animeheaven.me'
const SHOW_ID = /^[a-z0-9]{5}$/
const MEMO_MS = 600_000
/** Every result costs a request. The biggest franchise (My Hero Academia) has 14 entries. */
const MAX_RESULTS = 15
const part = (showId: string, n: number) => ({
  showId,
  episodeOffset: n - 1,
  episodeRange: [n, n] as [number, number],
})
const NONE = { showId: null }

/** Checked by file name, duration and picture on 2026-12-01. */
const CORRECTIONS: NonNullable<Source['corrections']> = {
  146065: { showId: 'yvdz3', episodeRange: [1, 12] }, // Mushoku Tensei II: without "0.0", as on every other source (and MAL)
  190327: part('u6jkm', 1), // Steel Ball Run 1st STAGE (49 min)
  210482: { showId: 'u6jkm', episodeOffset: 1 }, // 2nd & 3rd STAGE
  146984: part('32uo0', 1), // Attack on Titan: The Final Chapters (61 and 85 min)
  162314: part('32uo0', 2),
  9260: part('qjs1f', 1), // Kizumonogatari
  21399: part('qjs1f', 2),
  21400: part('qjs1f', 3),
  20791: part('wbzq7', 1), // Fate/stay night: Heaven's Feel
  21718: part('wbzq7', 2),
  21719: part('wbzq7', 3),
  100723: part('524m8', 1), // My Hero Academia movies 1-3
  108553: part('524m8', 2),
  126659: part('524m8', 3),
  139821: { showId: '4ntzx' }, // the site writes "Sugar Apple Fairytale"; its Part II would match instead
  21262: NONE, // Owarimonogatari: the one-hour first episode is two files, so everything is shifted
  180745: { showId: 'nzwhr' }, // Classroom of the Elite 4th Season, spelled differently
  154966: { showId: 'xrs1s' }, // Fate/strange Fake: Whispers of Dawn, a special the site calls a movie
  21804: NONE, // Saiki Kusuo no Psi Nan: 120 short episodes joined into 24
  17074: NONE, // Monogatari Second Season: without the recaps AniList counts
  // not on the site, but a parent or sibling show of the same year and length would match
  20879: NONE, // Durarara!!x2 Ten
  20880: NONE, // Durarara!!x2 Ketsu
  101083: NONE, // Overlord: Ple Ple Pleiades 2-4
  103209: NONE,
  151898: NONE,
  116741: NONE, // The Slime Diaries
  145994: NONE, // Machikado Mazoku: 2-Choume Mini
  148370: NONE, // Uma Musume: Road to the Top (ONA; the site has the movie)
  151987: NONE, // Tantei wa Mou, Shindeiru. Mini Anime
  154176: NONE, // Kanojo, Okarishimasu: Date Movie
  170068: NONE, // Frieren: ●● no Mahou
  170221: NONE, // Boku no Kokoro no Yabai Yatsu: Twi-Yaba
  179998: NONE, // Kaiju No. 8: Mission Recon
}

const ROMAN: Record<string, string> = { II: '2', III: '3', IV: '4', V: '5', VI: '6' }

const decode = (s: string) =>
  s
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .trim()

export interface ShowPage {
  title: string
  jp: string
  year?: number
  /** The site's count for the whole show, also when older videos are gone. */
  count?: number
  airing: boolean
  movie: boolean
  /** Episode number → file key. */
  keys: Map<number, string>
}

export function parseShowPage(html: string): ShowPage {
  const pick = (re: RegExp) => decode(html.match(re)?.[1] ?? '')
  const title = pick(/<div class='infotitle c'>([^<]*)/)
  if (!title) throw new Error('animeheaven: not a show page')
  const count = pick(/Episodes: <div class='inline c2'>([^<]*)/)
  const airing = count.endsWith('+')
  const total = Number.parseInt(count, 10) || undefined
  const keys = new Map<number, string>()
  const versions = new Map<number, number>()
  for (const [, key, label] of html.matchAll(
    / id ="([0-9a-f]{32})"(?:(?! id =")[\s\S])*?watch2 bc [^']*'\s*>([^<]*)</g,
  )) {
    // recaps ("7.5") and other versions ("3un" uncensored, "1tr" filmed in a cinema, "8raw") are left out
    const m = label?.match(/^(\d+)(?:\.0)?(?:v(\d+))?$/)
    if (!m) continue
    const n = Number(m[1])
    const version = Number(m[2] ?? 1)
    // episodes past the count are OVAs and specials
    if ((!airing && total && n > total) || version < (versions.get(n) ?? 0)) continue
    keys.set(n, key as string)
    versions.set(n, version)
  }
  return {
    title,
    jp: pick(/<div class='infotitlejp c'>([^<]*)/).replace(/,$/, ''),
    year: Number(pick(/Year: <div class='inline c2'>([^<]*)/).slice(0, 4)) || undefined,
    count: total,
    airing,
    movie: html.includes("tags.php?tag=Movie'") || /\bmovies?\b/i.test(title),
    keys,
  }
}

/** The site's season markers in the matcher's words: "Part II" → "Part 2", and "Title 2" / "Title II" also "Season 2". */
function spell(title: string): string[] {
  const t = title.replace(/\bPart (II|III|IV)\b/g, (_, r: string) => `Part ${ROMAN[r]}`)
  const n = t.match(/ (II|III|IV|V|VI|[2-9])$/)
  if (!n || /\b(?:part|season|no\.) \S+$/i.test(t)) return [t]
  return [t, `${t.slice(0, n.index)} Season ${ROMAN[n[1] as string] ?? n[1]}`]
}

const sameMarkers = (a: string, b: string) => {
  const [x, y] = [parseTitle(a), parseTitle(b)]
  return x.season === y.season && x.part === y.part
}

export function toResult(id: string, p: ShowPage): SearchResult {
  // the romaji line can hold several names ("Jujutsu Kaisen 0, jjk"), but titles have commas too
  const names = p.jp.split(', ').filter((s) => s.includes(' ') && sameMarkers(s, p.jp))
  const titles = [...new Set([p.title, p.jp, ...names].filter(Boolean).flatMap((t) => (p.movie ? [t] : spell(t))))]
  const single = p.count === 1 && !p.airing
  const type = /\bOVA\b/.test(p.title)
    ? 'OVA'
    : /\bSpecials?\b/.test(p.title)
      ? 'SPECIAL'
      : p.movie && single
        ? 'MOVIE'
        : single
          ? undefined
          : 'TV' // also several movies in one entry: that is no single AniList movie
  return { id, title: titles[0] as string, altTitles: titles.slice(1), type, year: p.year, episodes: p.count }
}

/** The site looks for the exact text in its titles, so search the longest piece without punctuation or season marker. */
export function searchText(query: string): string {
  const q = (stripStructure(query) || query).replace(/×/g, 'x').replace(/(.{4}) (?:II|III|IV|V|VI|[2-9])$/, '$1')
  const pieces = q.split(/[^\p{L}\p{N} ]+/u).map((s) => s.trim())
  const longest = pieces.reduce((a, b) => (b.length > a.length ? b : a), '')
  return longest.length >= 4 ? longest : q
}

export function parseSearch(html: string): { id: string; title: string }[] {
  return [...html.matchAll(/<div class='similarname c'><a href='anime\.php\?([a-z0-9]{5})'[^>]*>([^<]*)/g)].map(
    ([, id, title]) => ({ id: id as string, title: decode(title as string) }),
  )
}

/** The player's files. The page also holds a decoy <video> in a comment, whose key is another file's. */
export function parseGate(html: string, key: string): string[] {
  const video = html.replace(/<!--[\s\S]*?-->/g, '').match(/<video id='vid'[\s\S]*?<\/video>/)?.[0] ?? ''
  const urls = [...video.matchAll(/<source src='(https:\/\/[a-z0-9]+\.animeheaven\.me\/video\.mp4\?[^']+)'/g)]
    .map((m) => m[1] as string)
    .filter((u) => u.split(/[?&]/)[1] === key)
  return urls.filter((u, i) => urls.findIndex((o) => new URL(o).host === new URL(u).host) === i)
}

function parseEpisodeId(id: string): [string, number] {
  const [showId = '', n = ''] = id.split('/')
  if (!SHOW_ID.test(showId) || !/^\d+$/.test(n)) throw new Error(`animeheaven: bad episode id "${id}"`)
  return [showId, Number(n)]
}

export function createAnimeHeaven(fetcher: Fetcher): Source {
  const get = async (path: string, headers: Record<string, string> = {}): Promise<string> => {
    const res = await fetcher.request(`${BASE}/${path}`, { headers })
    if (res.status !== 200) {
      await res.body.cancel()
      throw new Error(`animeheaven: HTTP ${res.status} for ${path}`)
    }
    return res.body.text()
  }

  // the matcher's queries mostly lead to the same pages
  const memo = new Map<string, { at: number; html: Promise<string> }>()
  const cached = (path: string): Promise<string> => {
    const hit = memo.get(path)
    if (hit && Date.now() - hit.at < MEMO_MS) return hit.html
    if (memo.size > 100) memo.clear()
    const html = get(path)
    memo.set(path, { at: Date.now(), html })
    html.catch(() => memo.delete(path))
    return html
  }

  const getPage = async (id: string): Promise<ShowPage> => {
    if (!SHOW_ID.test(id)) throw new Error(`animeheaven: bad show id "${id}"`)
    return parseShowPage(await cached(`anime.php?${id}`))
  }

  /** Old videos were deleted and not every server has every file, so only one that answers counts. */
  const answers = async (url: string): Promise<boolean> => {
    try {
      const res = await fetcher.request(url, { headers: { range: 'bytes=0-63' }, retry: { attempts: 1 } })
      if (res.status !== 206) {
        await res.body.cancel()
        return false
      }
      return new TextDecoder('latin1').decode((await res.body.bytes()).slice(4, 8)) === 'ftyp'
    } catch {
      return false
    }
  }

  return {
    id: 'animeheaven',
    name: 'AnimeHeaven',
    baseUrl: BASE,
    kind: 'host',
    upstreams: ['animeheaven'],
    corrections: CORRECTIONS,

    async search(query) {
      const found = parseSearch(await cached(`search.php?s=${encodeURIComponent(searchText(query))}`))
      const wanted = parseTitle(query).base
      const near = found
        .map((r) => ({ ...r, sim: similarity(wanted, parseTitle(r.title).base) }))
        .sort((a, b) => b.sim - a.sim)
        .slice(0, MAX_RESULTS)
      return Promise.all(near.map(async ({ id }) => toResult(id, await getPage(id))))
    },

    async getShow(id) {
      const { title, keys } = await getPage(id)
      if (!keys.size) throw new Error(`animeheaven: the site has no videos of ${id}`)
      const episodes = [...keys.keys()]
        .sort((a, b) => a - b)
        .map((number) => ({ number, id: `${id}/${number}`, sub: true, dub: false }))
      return { id, title, episodes }
    },

    episodeId: (showId, n) => `${showId}/${n}`,

    async getStreams(episodeId, { audio = 'sub' } = {}) {
      if (audio === 'dub') throw new Error('animeheaven: no dubs')
      const [showId, n] = parseEpisodeId(episodeId)
      const key = (await getPage(showId)).keys.get(n)
      if (!key) throw new Error(`animeheaven: no episode ${episodeId}`)
      const urls = parseGate(await get('gate.php', { cookie: `key=${key}` }), key)
      const up = await Promise.all(urls.map(answers))
      const servers = urls
        .filter((_, i) => up[i])
        .map(
          (url, i): Server => ({
            name: i ? `AnimeHeaven ${i + 1}` : 'AnimeHeaven',
            upstream: 'animeheaven',
            streams: [{ url, type: 'mp4', quality: '720p', headers: {} }],
            subtitles: [],
          }),
        )
      if (!servers.length) throw new Error(`animeheaven: no server has ${episodeId}`)
      return { servers }
    },

    health: () => checkHealth(fetcher, `${BASE}/anime.php?ak2gr`),
  }
}

export const animeheaven: SourceDefinition = {
  id: 'animeheaven',
  name: 'AnimeHeaven',
  hostRules: [{ match: 'animeheaven.me', rateLimit: { requests: 1, perMs: 1000 }, concurrency: 2 }],
  create: createAnimeHeaven,
}
