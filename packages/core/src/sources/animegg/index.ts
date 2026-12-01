// AnimeGG (animegg.org): plain HTML pages, MP4 files on the operator's own machines. Recon notes: ./README.md
import type { Fetcher } from '../../fetch/index.ts'
import { stripStructure } from '../../match/matcher.ts'
import { normalizeTitle, parseTitle } from '../../match/title.ts'
import { checkHealth } from '../health.ts'
import type { Audio, Episode, SearchResult, Source, SourceDefinition, Stream } from '../types.ts'

const BASE = 'https://www.animegg.org'
const MAX_PAGES = 8
const HEADERS = { Referer: `${BASE}/` }

type Corrections = NonNullable<Source['corrections']>
const at = (showId: string, episodeRange?: [number, number]): Corrections[number] => ({
  showId,
  ...(episodeRange ? { episodeOffset: episodeRange[0] - 1, episodeRange } : {}),
})

/** Checked by hand on the show pages (numbers, episode titles, alternative titles), 2026-11-30. */
const FOUND: Corrections = {
  16498: at('attack-on-titan', [1, 25]), // 26 is the first of season 2
  99147: at('shingeki-no-kyojin-3'),
  104578: at('shingeki-no-kyojin-3-part-2'),
  189046: at('rezero-starting-life-in-another-world-season-4'),
  101922: at('kimetsu-no-yaiba', [1, 26]), // later numbers are other seasons
  918: at('gintama', [1, 201]),
  210: at('ranma-12', [1, 18]),
  149939: at('ranma-12', [19, 161]),
  178533: at('ranma-2024'),
  45: at('rurouni-kenshin', [1, 94]),
  142877: at('rurouni-kenshin-meiji-kenkaku-romantan-2023'),
  33: at('berserk'),
  21560: at('berserk-2016'),
  97643: at('berserk-2017', [1, 12]), // 0 is a recap
  567: at('the-big-o', [1, 13]),
  129608: at('the-big-o', [14, 26]),
  103572: at('gotoubun-no-hanayome'),
  8769: at('ore-no-imouto-ga-konnani-kawaii-wake-ga-nai', [1, 12]),
  13659: at('ore-no-imouto-ga-konnani-kawaii-wake-ga-nai-season-2', [1, 13]),
  19603: at('fatestay-night-unlimited-blade-works-tv'),
  21180: at('saenai-heroine-no-sodatekata-flat', [1, 11]), // 0 is a prologue
  20657: at('saenai-heroine-no-sodatekata', [1, 12]),
  100714: at('jashin-chan-dropkick', [1, 11]), // 12 is the separate ONA
  107294: at('jashin-chan-dropkick-dash', [1, 11]),
  97889: at('gintama-2017'),
  99714: at('gintama-2017-2'),
  116674: at('bleach-sennen-kessen-hen', [1, 13]),
  182896: at('boku-no-hero-academia-season-8'),
  910: at('himawari', [1, 13]), // 0 is an extra
  21: at('one-piece'),
  171018: at('dandadan', [1, 12]), // absolute numbers: 13 on is season 2, which has its own show too
  113813: at('kanojo-okarishimasu', [1, 12]),
  179344: at('kanojo-okarishimasu', [37, 48]),
  101921: at('kaguya-sama-wa-kokurasetai-tensai-tachi-no-renai-zunousen'),
  125367: at('kaguya-sama-wa-kokurasetai-ultra-romantic', [1, 13]), // 0 is an extra
  146065: at('mushoku-tensei-ii-isekai-ittara-honki-dasu', [1, 12]), // 1 = "The Brokenhearted Mage"; AniList's 13 counts an episode 0
  127720: at('mushoku-tensei-isekai-ittara-honki-dasu-2nd-season'),
  185731: at('ranma-c2-bd-2024-season-2'),
  209872: at('ranma-c2-bd-2024-season-3'),
  143277: at('urusei-yatsura-2022'),
  155645: at('urusei-yatsura-2022-2nd-season'),
  171637: at('rurouni-kenshin-meiji-kenkaku-romantan---kyoto-douran'),
  105334: at('fruits-basket-2019'),
  1530: at('kanon-2006'),
  101347: at('dororo-to-hyakkimaru'), // the 2019 one, in spite of its slug
  10521: at('working-2'),
  20819: at('working-3rd-season'),
  12753: at('phi-brain-kami-no-puzzle-2nd-season'),
  15651: at('phi-brain-kami-no-puzzle-3rd-season'),
  100773: at('shokugeki-no-souma-san-no-sara---toutsuki-ressha-hen'),
  21698: at('haikyuu-third-season'),
  113538: at('haikyuu-to-the-top-2nd-season'),
  104462: at('to-aru-kagaku-no-railgun-t'),
  172463: at('jujutsu-kaisen-season-3'),
  182255: at('frieren-beyond-journeys-end-season-2'),
  110277: at('shingeki-no-kyojin-the-final-season'),
  21127: at('steins-gate-0', [1, 23]),
  5680: at('k-on', [1, 13]),
  7791: at('k-on-season-2', [1, 26]),
  112641: at('kaguya-sama-wa-kokurasetai--tensai-tachi-no-renai-zunousen-2'),
  114811: at('digimon-adventure-2020'),
  21034: at('gochuumon-wa-usagi-desu-ka-2'),
  100876: at('kakegurui-xx'),
  110229: at('bokutachi-wa-benkyou-ga-dekinai-2'),
  21610: at('oku-sama-ga-seito-kaichou-2nd-season'),
  10378: at('shinryaku-ika-musume-season-2'),
  163140: at('hypnosis-mic-division-rap-battle---rhyme-anima-plus'),
  105228: at('dorohedoro'),
  97888: at('baki-2018'),
  20618: at('break-blade-tv'),
  5042: at('kiss-x-sis-ova'),
  3974: at('birdy-the-mighty-decode'),
}

/** Titles the site only has for another entry ("New Game!" / "New Game!!" are the same words to the matcher). */
const NOT_HERE = [
  1988, 4192, 5760, 6956, 8149, 9665, 13267, 20480, 20567, 20625, 20801, 20826, 20856, 20876, 21455, 21476, 98223,
  98224, 98292, 98378, 101425, 111048, 113242, 113979, 118630, 124393, 126319, 130592, 135381, 145834, 146638, 151691,
  152135, 154174, 158570, 168259, 177191, 184351, 195886, 204491,
]

const decode = (s: string) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .trim()

/** Alternative titles come in one string, separated by ";" or ",", which titles contain too: keep both readings. */
const altTitles = (s: string) => {
  const all = [s, ...s.split(';'), ...s.split(/[;,]/)].map((t) => t.trim())
  return [...new Set(all.filter((t) => /[\p{L}\p{N}]/u.test(t)))]
}

/** "SPY×FAMILY" is "Spy x Family" here. */
const cross = (t: string) => t.replace(/\s*×\s*/g, ' x ')

/** The site looks for the text as it is, and punctuation differs between its shows: the words before any of it. */
export function searchText(query: string): string {
  const words = /^[\p{L}\p{N} ]+/u.exec(stripStructure(cross(query)))?.[0].trim() ?? ''
  return words.length >= 4 ? words : query
}

const ordinal = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n] ?? 'th'}`
const WORDS = ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth']

/** The same title the ways AniList may spell it: "x"/"×", without "(TV)" or "(2019)", "Season 2"/"2nd Season". */
export function spellings(title: string): string[] {
  const bare = title.replace(/\s*\((?:TV|\d{4})\)/gi, '').trim()
  const out = new Set([title, bare])
  for (const t of [...out]) {
    const season = t.match(/^(.*?)[\s:]+(?:season (\d)|(\d)(?:st|nd|rd|th) season|(\w+) season)$/i)
    const n = Number(
      season?.[2] ??
        season?.[3] ??
        WORDS.findIndex((w) => w && w === season?.[4]?.replace(/^./, (c) => c.toUpperCase())),
    )
    if (season && n > 0)
      for (const x of [`Season ${n}`, `${ordinal(n)} Season`, `${WORDS[n] ?? ''} Season`]) out.add(`${season[1]} ${x}`)
  }
  for (const t of [...out]) out.add(t.replace(/ x /gi, ' × '))
  return [...out]
}

/** "Jujutsu Kaisen 0 Movie", "Kimetsu no Yaiba Movie: Mugen Ressha-hen": AniList leaves the word out. */
const movieless = (t: string) => t.replace(/\s+Movie(?: \d+)?(?=:|$)/i, '')

const marked = (t: string) => {
  const { season = 1, part = 1, year } = parseTitle(t)
  return season > 1 || part > 1 || !!year
}

/** Alternative titles go when they are another show's title too, or the first season's on a sequel or remake. */
function dropShared(rows: Row[]): Row[] {
  const count = new Map<string, number>()
  for (const r of rows) for (const t of new Set(r.titles.map(normalizeTitle))) count.set(t, (count.get(t) ?? 0) + 1)
  return rows.map(({ slug, titles }) => {
    const [title = '', ...alt] = titles
    const sequel = titles.some(marked)
    return {
      slug,
      titles: [title, ...alt.filter((t) => count.get(normalizeTitle(t)) === 1 && (!sequel || marked(t)))],
    }
  })
}

function toResult({ slug, titles: [title = '', ...alt] }: Row, show: ShowPage): SearchResult {
  const last = show.episodes.at(-1)?.number ?? 0
  const movie = last === 1 && !/\b(?:OVA|OAD|specials?)\b/i.test(title)
  return {
    id: slug,
    title,
    altTitles: [...spellings(title).slice(1), ...alt.flatMap(spellings), ...(movie ? [movieless(title)] : [])],
    type: movie ? 'MOVIE' : last === 1 ? 'SPECIAL' : 'TV',
    year: Number(title.match(/\((\d{4})\)/)?.[1]) || undefined,
    episodes: last || undefined, // not the number of files: some are missing in between
  }
}

interface Row {
  slug: string
  titles: string[]
}

export function parseSearch(html: string): Row[] {
  if (!html.includes('class="moose page"')) throw new Error('animegg: no result list in the search page')
  return html
    .split('<a href="/series/')
    .slice(1)
    .flatMap((part) => {
      const slug = part.match(/^([^"]+)" class="mse"/)?.[1]
      const title = part.match(/<h2>([^<]*)<\/h2>/)?.[1]
      if (!slug || !title) return []
      const alt = part.match(/<div>Alt Titles : ([^<]*)/)?.[1] ?? ''
      // separate dub shows: most of their videos don't exist
      if (/-dub$/.test(slug) || /<div>Episodes: 0</.test(part)) return []
      return [{ slug, titles: [decode(title), ...altTitles(decode(alt))] }]
    })
}

interface ListedEpisode {
  number: number
  title?: string
  page: string
  sub: boolean
  dub: boolean
}

interface ShowPage {
  title: string
  adult: boolean
  episodes: ListedEpisode[]
}

/** null = the site has no such show: it answers 200 with an empty page. */
export function parseShow(html: string): ShowPage | null {
  const title = decode(html.match(/<h1>([^<]+)<\/h1>/)?.[1] ?? '')
  if (!title) return null
  const byNumber = new Map<number, ListedEpisode>()
  const rows = html.matchAll(
    /<a href="\/([^"#]+)" class="anm_det_pop"><strong>([^<]*)<\/strong><\/a>(?:<i class="anititle">([^<]*)<\/i>)?([\s\S]*?)<\/li>/g,
  )
  for (const [, page = '', name = '', label = '', badges = ''] of rows) {
    const m = name.match(/ (\d+)(?:-(\d+))?$/)
    const sub = badges.includes('btn-subbed')
    const dub = badges.includes('btn-dubbed')
    if (!m || !(sub || dub)) continue
    const number = Number(m[1])
    const text = decode(label)
    const named = /^(episode \d+|movie)$/i.test(text) || m[2] ? undefined : text || undefined
    byNumber.set(number, { number, title: named, page, sub, dub })
  }
  return {
    title,
    adult: /href="\/genre\/(?:hentai|erotica)"/i.test(html),
    episodes: [...byNumber.values()].sort((a, b) => a.number - b.number),
  }
}

/** The video ids of an episode page. Other mirrors (embeds of other hosts) are left out. */
export function parseEpisodePage(html: string, version: 'subbed' | 'dubbed'): string[] {
  const tabs = html.matchAll(/data-id='(\d+)' data-mirror="Animegg" data-version="(\w+)"/g)
  return [...tabs].filter((m) => m[2] === version).map((m) => m[1] as string)
}

/** `videoSources` of an embed page, best quality first. Empty for some listed episodes. */
export function parseEmbed(html: string): Stream[] {
  const list = html.match(/var videoSources = (\[[^\]]*\]);/)?.[1]
  if (!list) throw new Error('animegg: no video list in the embed page')
  return [...list.matchAll(/\{file: "\/play\/(\d+)\/video\.mp4[^"]*", label: "(\d+)p"/g)]
    .sort((a, b) => Number(b[2]) - Number(a[2]))
    .map(([, n, p]) => ({ url: `${BASE}/play/${n}/video.mp4`, type: 'mp4', quality: `${p}p`, headers: HEADERS }))
}

export function createAnimegg(fetcher: Fetcher): Source {
  async function page(path: string): Promise<string> {
    const res = await fetcher.request(`${BASE}${path}`)
    if (res.status === 200) return res.body.text()
    await res.body.cancel()
    throw new Error(`animegg: HTTP ${res.status} for ${path}`)
  }

  const showPage = async (slug: string) => parseShow(await page(`/series/${encodeURIComponent(slug)}`))

  async function load(slug: string) {
    if (!/^[\w-]+$/.test(slug)) throw new Error(`animegg: bad show id "${slug}"`)
    const show = await showPage(slug)
    if (!show || show.adult) throw new Error(`animegg: no show ${slug}`)
    return show
  }

  return {
    id: 'animegg',
    name: 'AnimeGG',
    baseUrl: BASE,
    kind: 'host',
    upstreams: ['animegg'],
    corrections: { ...Object.fromEntries(NOT_HERE.map((id) => [id, { showId: null }])), ...FOUND },
    strictTitles: true,

    /** Rows of the query's franchise entry; the show page tells how far each one goes. */
    async search(query) {
      const base = parseTitle(cross(query)).base
      const find = async (text: string) =>
        dropShared(parseSearch(await page(`/search/?q=${encodeURIComponent(text)}`))).filter((r) =>
          r.titles.some((t) => [t, movieless(t)].some((x) => parseTitle(cross(x)).base === base)),
        )
      const text = searchText(query)
      let rows = await find(text)
      if (!rows.length && text !== query) rows = await find(query)
      // "K-ON!" and "K-ON!!" are the same title to the matcher, which keeps the first of equals
      const same = (r: Row) => Number(r.titles[0]?.toLowerCase() === query.toLowerCase())
      rows.sort((a, b) => same(b) - same(a))
      const shows = await Promise.all(
        rows.slice(0, MAX_PAGES).map(async (row) => ({ row, show: await showPage(row.slug) })),
      )
      return shows.flatMap(({ row, show }) => (show?.episodes.length && !show.adult ? [toResult(row, show)] : []))
    },

    async getShow(slug) {
      const show = await load(slug)
      const episodes = show.episodes.map(({ page: _, ...e }): Episode => ({ ...e, id: `${slug}/${e.number}` }))
      return { id: slug, title: show.title, episodes }
    },

    episodeId: (slug, n) => `${slug}/${n}`,

    /** episodeId = "<slug>/<episode>"; the page's own slug comes from the show page. */
    async getStreams(episodeId, { audio = 'sub' }: { audio?: Audio } = {}) {
      const [, slug = '', n = ''] = episodeId.match(/^([\w-]+)\/(\d+)$/) ?? []
      if (!slug) throw new Error(`animegg: bad episode id "${episodeId}" (want <slug>/<episode>)`)
      const episode = (await load(slug)).episodes.find((e) => e.number === Number(n))
      const version = audio === 'dub' ? 'dubbed' : 'subbed'
      if (episode?.[audio]) {
        for (const id of parseEpisodePage(await page(`/${episode.page}`), version)) {
          const streams = parseEmbed(await page(`/embed/${id}`))
          if (streams.length) return { servers: [{ name: 'AnimeGG', upstream: 'animegg', streams, subtitles: [] }] }
        }
      }
      throw new Error(`animegg: no ${audio} video for ${episodeId}`)
    },

    health: () => checkHealth(fetcher, `${BASE}/search/auto/?q=one%20piece`),
  }
}

export const animegg: SourceDefinition = {
  id: 'animegg',
  name: 'AnimeGG',
  hostRules: [{ match: 'animegg.org', rateLimit: { requests: 1, perMs: 1000 }, concurrency: 2 }],
  create: createAnimegg,
}
