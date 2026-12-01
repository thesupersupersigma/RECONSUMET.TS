// Mmani (mmani.com) — own 1080p/720p encodes with a soft English subtitle, keyed by AniList id. Notes: ./README.md
import { langCode } from '../../extractors/lang.ts'
import { BlockedError, type Fetcher, type FetchResponse, type RequestOptions } from '../../fetch/index.ts'
import { checkHealth } from '../health.ts'
import type { Episode, SearchResult, Server, Source, SourceDefinition, Subtitle } from '../types.ts'

const BASE = 'https://mmani.com'
const PLAYER_HOST = 'play.anien.top'
const CDN_HOST = /^jsdelivr\d+\.23t3k20\.top$/
const HEADERS = { referer: `${BASE}/` }
const SERVERS = ['R-HD', 'SR']
// a search page holds 20 rows; an AniList id of two digits is part of at most 161 others on the site
const SEARCH_PAGES = 10
// shortcut: adult on AniList but not tagged by the site (all 1717 entries compared 2026-11-30); compare again when it grows
const UNTAGGED_ADULT = new Set(
  '2610 6987 8577 8861 110270 113425 118465 127090 174188 186789 192867 204319 206166'.split(' '),
)

// [AniList id, first part's AniList entry on the site, offset, episodes]: the site lists the parts of a split season as one
// entry. Accepted only where its episode count is exactly the sum of AniList's.
const MERGED: [number, string, number, number][] = [
  [159322, '410840', 13, 13], // BLEACH: Sennen Kessen-hen
  [169755, '410840', 26, 14],
  [185874, '410840', 40, 10],
  [189117, '410169', 12, 12], // Dr. STONE: SCIENCE FUTURE
  [199221, '410169', 24, 13],
  [108759, '407236', 24, 12], // Sword Art Online: Alicization
  [114308, '407236', 36, 11],
  [210031, '410119', 12, 13], // Seihantai na Kimi to Boku
  [179062, '410083', 12, 13], // Enen no Shouboutai: San no Shou
  [184237, '408397', 11, 11], // SAKAMOTO DAYS
  [189326, '407024', 12, 12], // Jibaku Shounen Hanako-kun 2
  [185801, '410218', 13, 11], // Nageki no Bourei wa Intai Shitai
  [162670, '410402', 11, 11], // Dr. STONE: NEW WORLD
  [169559, '410112', 12, 12], // SYNDUALITY Noir
  [166452, '407212', 12, 12], // Mahoutsukai no Yome SEASON 2
  [155211, '408870', 11, 11], // DanMachi IV
  [130590, '407056', 12, 12], // Maou Gakuin no Futekigousha II
  [146065, '407133', 0, 12], // Mushoku Tensei II: 0 to 24; the episode 0 stays out, as on every other source (and MAL)
  [166873, '407133', 12, 12],
  [131681, '409214', 16, 12], // Shingeki no Kyojin: The Final Season
  [155168, '407420', 12, 12], // Hataraku Maou-sama!!
  [146722, '410040', 12, 26], // JoJo: Stone Ocean
  [116742, '407385', 12, 12], // Tensei Shitara Slime Datta Ken 2nd Season
  [131586, '408105', 11, 12], // 86: Eighty Six
  [139648, '408109', 13, 13], // Genjitsu Shugi Yuusha no Oukoku Saikenki
  [113538, '410030', 13, 12], // Haikyuu!! TO THE TOP
  [127720, '407117', 11, 12], // Mushoku Tensei
  [119661, '407507', 13, 12], // Re:Zero 2nd Season
  [110229, '407883', 13, 13], // Bokutachi wa Benkyou ga Dekinai
  [104578, '408280', 12, 10], // Shingeki no Kyojin Season 3
  [102351, '408293', 12, 12], // Tokyo Ghoul:re
  [21390, '406533', 12, 12], // Gakusen Toshi Asterisk
]

const TYPES: Record<string, string> = {
  TV: 'TV',
  TV_SHORT: 'TV',
  MOVIE: 'MOVIE',
  OVA: 'OVA',
  ONA: 'ONA',
  SPECIAL: 'SPECIAL',
}

interface ApiShow {
  postid: number
  postname: string
  postyear: string
  anitypes: string
  postseasontype: string
  postanigenres: string
  anilist: string
  romaji?: string
}

interface ApiSearch {
  status: string
  data?: ApiShow[]
  pagination?: { total_pages: number }
}

export type ApiEpisodes = { server_name: string; server_data: { name: string; link: string }[] }[]

const isAdult = (a: ApiShow) =>
  /hentai/i.test(`${a.postseasontype} ${a.postanigenres}`) || UNTAGGED_ADULT.has(String(a.anilist))

export function parseSearch(json: ApiSearch): SearchResult[] {
  if (!Array.isArray(json.data)) throw new Error('mmani: no result list in the answer (API changed?)')
  return json.data
    .filter((a) => /^\d+$/.test(a.anilist) && !isAdult(a))
    .map((a) => ({
      id: String(a.postid),
      title: a.postname,
      altTitles: [],
      type: TYPES[a.anitypes] ?? 'UNKNOWN',
      year: Number(a.postyear) || undefined,
      anilistId: Number(a.anilist),
    }))
}

/** Episode number → the link id that `eplink` takes. OVAs and specials listed by name are left out. */
export function parseEpisodes(json: ApiEpisodes): Map<number, string> {
  if (!Array.isArray(json)) throw new Error('mmani: no episode list in the answer (API changed?)')
  const out = new Map<number, string>()
  for (const { name, link } of json.flatMap((s) => (/dub/i.test(s.server_name) ? [] : s.server_data))) {
    if (!/^\d+(\.\d+)?$/.test(name)) continue
    out.set(/\D0sp$/.test(link) ? 0 : Number(name), link) // an episode 0 is listed as a second "01"
  }
  return new Map([...out].sort(([a], [b]) => a - b))
}

const urlOn = (value: unknown, host: (h: string) => boolean, base?: string) => {
  const u = typeof value === 'string' ? URL.parse(value, base) : null
  return u?.protocol === 'https:' && host(u.host) ? u : null
}
const onPlayer = (h: string) => h === PLAYER_HOST
const onCdn = (h: string) => CDN_HOST.test(h)

/** The two servers on the site's own storage, best first. */
export function parseServers(json: { server: string; link: string }[]): { name: string; url: string }[] {
  if (!Array.isArray(json)) throw new Error('mmani: no server list in the answer (API changed?)')
  return SERVERS.flatMap((name) => {
    const url = urlOn(json.find((s) => s.server === name)?.link, onPlayer)
    return url ? [{ name, url: url.href }] : []
  })
}

export function parsePlayer(html: string): { playlist: string; subtitles: Subtitle[] } {
  const config = html.match(/PLAYER_CONFIG\s*=\s*(\{.*?\});?\s*(?:<\/script>|\n)/s)?.[1]
  if (!config) throw new Error('no PLAYER_CONFIG in the player page')
  const json = JSON.parse(config) as { videoUrl?: string; tracks?: { label?: string; file?: string }[] }
  const playlist = urlOn(json.videoUrl, onPlayer, `https://${PLAYER_HOST}`)
  if (!playlist) throw new Error('no playlist in the player page')
  const subtitles = (json.tracks ?? []).flatMap(({ label = '', file }): Subtitle[] => {
    const url = urlOn(file, onCdn)
    if (!url?.pathname.endsWith('.vtt')) return []
    return [{ lang: langCode(label), label, url: url.href, format: 'vtt', default: false }]
  })
  const first = subtitles.find((s) => s.lang === 'en') ?? subtitles[0]
  if (first) first.default = true
  return { playlist: playlist.href, subtitles }
}

export function createMmani(fetcher: Fetcher): Source {
  async function ok(res: FetchResponse, what: string) {
    if (res.status === 200) return res.body
    await res.body.cancel()
    throw new Error(`mmani: HTTP ${res.status} for ${what}`)
  }

  let key: Promise<string> | undefined
  async function readKey() {
    const html = await (await ok(await fetcher.request(`${BASE}/`), 'the home page')).text()
    const k = html.match(/\(window\.fetch,\s*"([0-9a-f]+)"\)/)?.[1]
    if (!k) throw new Error('mmani: no request key in the home page (layout changed?)')
    return k
  }
  async function ajax<T>(query: string): Promise<T> {
    const send = async () => {
      key ??= readKey().catch((e) => {
        key = undefined
        throw e
      })
      return fetcher.request(`${BASE}/ajax.php?${query}`, { headers: { ...HEADERS, 'x-kf-req': await key } })
    }
    const res = await send().catch((e) => {
      if (!(e instanceof BlockedError) || e.class !== 'forbidden') throw e
      key = undefined // the key may have changed
      return send()
    })
    return (await ok(res, query.replace('&', ' '))).json<T>()
  }

  const search = (keyword: string, page = 1) =>
    ajax<ApiSearch>(`search&keyword=${encodeURIComponent(keyword)}&page=${page}&limit=20`)

  async function load(id: string) {
    if (!/^\d+$/.test(id)) throw new Error(`mmani: bad show id "${id}" (want <post id>)`)
    const { data } = await ajax<{ data?: ApiShow }>(`single&postid=${id}`)
    if (!data || !/^\d+$/.test(data.anilist)) throw new Error(`mmani: no show ${id}`)
    if (isAdult(data)) throw new Error(`mmani: ${id} is an adult title`)
    return { show: data, episodes: parseEpisodes(await ajax<ApiEpisodes>(`episodes&epid=${data.anilist}`)) }
  }

  /** Throws unless the playlist and a segment in its middle answer: some listed files are gone. */
  async function checked({ name, url }: { name: string; url: string }): Promise<Server> {
    // without redirects: what the player refuses, it sends to cloud.google.com
    const options: RequestOptions = { headers: HEADERS, maxRedirects: 0, retry: { attempts: 1 } }
    const { playlist, subtitles } = parsePlayer(
      await (await ok(await fetcher.request(url, options), `the ${name} player`)).text(),
    )
    const m3u8 = await (await ok(await fetcher.request(playlist, options), `the ${name} playlist`)).text()
    const segments = m3u8.split('\n').filter((l) => l && !l.startsWith('#'))
    const segment = urlOn(segments[Math.floor(segments.length / 2)]?.trim(), onCdn)
    if (!segment) throw new Error(`the ${name} playlist has no segments on the site's storage`)
    const res = await fetcher.request(segment.href, { ...options, headers: { ...HEADERS, range: 'bytes=0-187' } })
    if (res.status !== 206) {
      await res.body.cancel()
      throw new Error(`HTTP ${res.status} for a ${name} segment`)
    }
    if ((await res.body.bytes())[0] !== 0x47) throw new Error(`a ${name} segment is not MPEG-TS`)
    const quality = url.match(/[?&]url=\d{14}(\d{3,4}p)/)?.[1] ?? 'auto'
    return {
      name: `Mmani ${name}`,
      upstream: 'mmani',
      streams: [{ url: playlist, type: 'hls', quality, headers: HEADERS }],
      subtitles,
    }
  }

  return {
    id: 'mmani',
    name: 'Mmani',
    baseUrl: BASE,
    kind: 'host',
    upstreams: ['mmani'],
    corrections: Object.fromEntries(
      MERGED.map(([anilistId, showId, offset, n]) => [
        anilistId,
        { showId, episodeOffset: offset, episodeRange: [offset + 1, offset + n] as [number, number] },
      ]),
    ),

    async search(query) {
      return query.trim() ? parseSearch(await search(query.trim())) : []
    },

    /** The search also finds AniList ids, as substrings. One-digit ids have too many pages: left to the title search. */
    async lookup({ anilistId }) {
      if (anilistId < 10) return null
      for (let page = 1; page <= SEARCH_PAGES; page++) {
        const json = await search(String(anilistId), page)
        const hit = parseSearch(json).find((r) => r.anilistId === anilistId)
        if (hit) return hit
        if (page >= (json.pagination?.total_pages ?? 0)) return null
      }
      return null
    },

    async getShow(id) {
      const { show, episodes } = await load(id)
      const list = [...episodes.keys()].map(
        (number): Episode => ({ number, id: `${id}/${number}`, sub: true, dub: false }),
      )
      return { id, title: show.romaji || show.postname, episodes: list, anilistId: Number(show.anilist) }
    },

    episodeId: (showId, n) => `${showId}/${n}`,

    async getStreams(episodeId, { audio = 'sub' } = {}) {
      const [, id, ep] = episodeId.match(/^(\d+)\/(\d+(?:\.\d+)?)$/) ?? []
      if (!id) throw new Error(`mmani: bad episode id "${episodeId}" (want <post id>/<episode>)`)
      if (audio === 'dub') throw new Error('mmani: no dubs')
      const link = (await load(id)).episodes.get(Number(ep))
      if (!link) throw new Error(`mmani: no episode ${ep} in ${id}`)
      const found = parseServers(await ajax(`eplink&data=${encodeURIComponent(link)}`))
      if (!found.length) throw new Error(`mmani: ${episodeId} is only on the site's dead old player`)
      const results = await Promise.allSettled(found.map(checked))
      const servers = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))
      if (!servers.length) {
        const why = results.map((r) => (r.status === 'rejected' ? (r.reason as Error).message : ''))
        throw new Error(`mmani: the files of ${episodeId} are gone (${why.join('; ').replaceAll('mmani: ', '')})`)
      }
      return { servers }
    },

    health: () => checkHealth(fetcher, `${BASE}/`),
  }
}

export const mmani: SourceDefinition = {
  id: 'mmani',
  name: 'Mmani',
  hostRules: ['mmani.com', PLAYER_HOST, '23t3k20.top'].map((match) => ({
    match,
    rateLimit: { requests: 1, perMs: 1000 },
    concurrency: 2,
  })),
  create: createMmani,
}
