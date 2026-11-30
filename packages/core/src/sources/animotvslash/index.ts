// Animotvslash (animotvslash.to / .org) — only the files it uploads itself, all keyed by AniList id. Notes: ./README.md
import { langCode } from '../../extractors/lang.ts'
import type { Fetcher } from '../../fetch/index.ts'
import { checkHealth } from '../health.ts'
import type { Audio, SearchResult, Server, Show, Source, SourceDefinition, Subtitle } from '../types.ts'

const BASE = 'https://animotvslash.to'
const ORG = 'https://animotvslash.org'
const PLAYER = 'https://player.animotv.ru'
const HEADERS = { Referer: `${ORG}/` }
const TTL = 10 * 60_000

type Group = 'soft' | 'hard' | 'dub'

interface ApiItem {
  slug: string
  title: string
  jp: string | null
  type: string | null
  anilist: number | null
  counts?: { total: number | null } | null
}

interface ApiShow {
  s: {
    slug: string
    title: string
    anilist: number | null
    genres?: { slug: string }[]
    episodes: { slug: string; number: string; title: string | null }[]
  }
}

interface ApiPlayer {
  title?: string
  master?: string
  alt?: string[]
  skip?: string
  subs?: { url: string; lang: string; label: string; default?: boolean }[]
  main_audio?: unknown
  audio_tracks?: unknown[]
}

export interface Embed {
  group: Group
  /** player = JSON with a title to check; page = an HTML player of the site (jw, plyr, vidstack) without one. */
  kind: 'player' | 'page'
  url: string
  /** Older ANIMO-P links carry the JSON in the URL's fragment instead of an id. */
  data?: ApiPlayer
}

/** SvelteKit's __data.json: a flat array per node whose values are indexes into it (devalue); the page's node is last. */
export function unflatten<T>(json: { nodes: ({ type: string; data?: unknown[] } | null)[] }): T {
  const flat = json.nodes.filter((n) => n?.type === 'data').at(-1)?.data
  if (!flat) throw new Error('animotvslash: no page data (layout changed?)')
  const seen = new Map<number, unknown>()
  const value = (i: number): unknown => {
    if (seen.has(i)) return seen.get(i)
    const v = flat[i]
    if (v === null || typeof v !== 'object') return v
    const out: unknown[] | Record<string, unknown> = Array.isArray(v) ? [] : {}
    seen.set(i, out)
    for (const [k, x] of Object.entries(v)) (out as Record<string, unknown>)[k] = value(x as number)
    return out
  }
  return value(0) as T
}

export function parseSearch(data: { list: { items: ApiItem[] } }): SearchResult[] {
  return data.list.items
    .filter((a) => !/\(Dub\)\s*$/i.test(a.title)) // separate dub pages would shadow the real show
    .map((a) => ({
      id: a.slug,
      title: a.title,
      altTitles: a.jp && a.jp !== a.title ? [a.jp] : [],
      type: a.type?.toUpperCase(),
      episodes: a.counts?.total || undefined,
      anilistId: a.anilist ?? undefined,
    }))
}

export function parseShow({ s }: ApiShow): { show: Show; pages: Map<string, string> } {
  if (s.genres?.some((g) => g.slug === 'hentai')) throw new Error(`animotvslash: ${s.slug} is an adult title`)
  const pages = new Map<string, string>()
  const episodes: Show['episodes'] = []
  for (const e of s.episodes) {
    const number = Number(e.number)
    const id = `${s.slug}/${number}`
    if (!/^\d+(\.\d+)?$/.test(e.number) || !/^[\w%-]+$/.test(e.slug) || pages.has(id)) continue
    pages.set(id, e.slug)
    episodes.push({ number, title: e.title ?? undefined, id })
  }
  episodes.sort((a, b) => a.number - b.number)
  return { show: { id: s.slug, title: s.title, episodes, anilistId: s.anilist ?? undefined }, pages }
}

/** The site's own players on an episode page: `<option value="base64(<iframe …>)">Sub - ANIMO-P</option>`. */
export function parseEmbeds(html: string): Embed[] {
  const out: Embed[] = []
  for (const [, b64 = '', label = ''] of html.matchAll(/<option[^>]*\svalue="([\w+/=]+)"[^>]*>\s*([^<]*)/g)) {
    const src = Buffer.from(b64, 'base64')
      .toString()
      .match(/<iframe[^>]*?\ssrc="([^"]+)"/i)?.[1]
    if (!src) continue
    const group = /\bdub\b/i.test(label) ? 'dub' : /^softsub/i.test(label) ? 'soft' : 'hard'
    const inline = src.match(/^https:\/\/player\.animotv\.ru\/#([\w-]+)$/)?.[1]
    if (inline) {
      try {
        const data = JSON.parse(Buffer.from(inline, 'base64url').toString()) as ApiPlayer
        out.push({ group, kind: 'player', url: PLAYER, data })
      } catch {} // one unreadable link must not cost the others
    }
    const id = src.match(/^https:\/\/player\.animotv\.ru\/e\/([\w-]+)$/)?.[1]
    if (id) out.push({ group, kind: 'player', url: `${PLAYER}/v/${id}.json` })
    else if (/^https:\/\/animotvslash\.org\/(jw|plyr|vidstack)-player\/i-[\w-]+\/?$/.test(src))
      out.push({ group, kind: 'page', url: `${src.replace(/\/$/, '')}/` })
  }
  return out
}

/** The episode number a release or file name carries: "… - 08 (1080p)", "S02E08", "EP1159", "s2-01-1080p". */
export function episodeIn(name: string): number | undefined {
  const m =
    name.match(/\bS\d+(?:[ ._-]?EP?[ ._-]?|[._-])(\d+)(?:v\d)?\b/i) ??
    name.match(/\bEP?(?:isode)?[ ._-]*(\d+)(?:v\d)?\b/i) ??
    name.match(/.* - (\d+(?:\.\d+)?)(?:v\d)?(?= |$)/)
  return m ? Number(m[1]) : undefined
}

const seconds = (t: string) => t.split(':').reduce((s, p) => s * 60 + Number(p), 0)

export function parseSkip(skip = ''): Pick<Server, 'intro' | 'outro'> {
  const range = (key: string) => {
    const m = skip.match(new RegExp(`(?:^|;)${key}=([\\d:]+)-([\\d:]+)`))
    return m ? { start: seconds(m[1] as string), end: seconds(m[2] as string) } : undefined
  }
  return { intro: range('op'), outro: range('ed') }
}

function subtitles(subs: ApiPlayer['subs'] = []): Subtitle[] {
  const out: Subtitle[] = []
  for (const s of subs) {
    const format = s.url.match(/\.(ass|srt|vtt)$/)?.[1] as Subtitle['format'] | undefined
    if (!format) continue
    let lang = langCode(s.lang)
    // "cze", "nob", "hrv"… are beyond langCode's table, the platform knows them
    if (lang === 'und' && /^[a-z]{3}$/.test(s.lang)) lang = Intl.getCanonicalLocales(s.lang)[0] ?? lang
    out.push({ lang, label: s.label, url: s.url, format, default: !!s.default && !out.some((o) => o.default) })
  }
  return out
}

/** Which of the site's own storages a video URL is on. cdn.videas.fr refuses this site, so it isn't one (README). */
function storage(url: string): { label: string; upstream: string; type: 'hls' | 'mp4' } | undefined {
  const { hostname, pathname } = new URL(url)
  if (hostname === 'ia.animotvslash.ru' && pathname.endsWith('.m3u8'))
    return { label: pathname.startsWith('/animo-audio-') ? 'Animo 2' : 'Animo', upstream: 'animotv', type: 'hls' }
  if (hostname === 'rumble.com' && pathname.endsWith('.m3u8'))
    return { label: 'Rumble', upstream: 'rumble', type: 'hls' }
  if (hostname === 'cdn4.videas.fr' && pathname.endsWith('.mp4'))
    return { label: 'Videas', upstream: 'videas', type: 'mp4' }
}

const NOTE: Record<Group, string> = { soft: 'soft subs', hard: 'hard subs', dub: 'dub' }

export function toServer(url: string, group: Group, extra: Partial<Server> = {}): Server | undefined {
  const at = storage(url)
  if (!at) return undefined
  return {
    name: `${at.label} (${NOTE[group]})`,
    upstream: at.upstream,
    streams: [
      {
        url,
        type: at.type,
        quality: at.type === 'mp4' ? (url.match(/-(\d{3,4}p)\b/)?.[1] ?? 'auto') : 'auto',
        headers: HEADERS,
      },
    ],
    subtitles: [],
    ...extra,
  }
}

/** The video URL, its skip times and nothing else: these pages carry no title. */
export function parsePlayerPage(html: string): { url: string; skip: string } {
  const field = (key: string) => {
    const m = html.match(new RegExp(`^\\s*${key}\\s*:\\s*("(?:[^"\\\\]|\\\\.)*")`, 'm'))
    return m ? (JSON.parse(m[1] as string) as string) : ''
  }
  const url = field('src')
  if (!URL.canParse(url)) throw new Error('animotvslash: no video in the player page (layout changed?)')
  return { url, skip: `op=${field('skipOpening')};ed=${field('skipEnding')}` }
}

export function createAnimotvslash(fetcher: Fetcher): Source {
  const cache = new Map<string, { at: number; data: ReturnType<typeof parseShow> }>()

  const get = async (url: string, headers: Record<string, string> = {}) => {
    const res = await fetcher.request(url, { headers })
    if (res.status !== 200) {
      await res.body.cancel()
      throw new Error(`animotvslash: HTTP ${res.status} for ${url}`)
    }
    return res.body
  }
  const data = async <T>(path: string) => unflatten<T>(await (await get(`${BASE}${path}`)).json())

  async function load(slug: string) {
    if (!/^[\w%-]+$/.test(slug)) throw new Error(`animotvslash: bad show id "${slug}"`)
    for (const [k, v] of cache) if (Date.now() - v.at > TTL) cache.delete(k)
    const hit = cache.get(slug)
    if (hit) return hit.data
    const fresh = parseShow(await data<ApiShow>(`/anime/${slug}/__data.json`))
    cache.set(slug, { at: Date.now(), data: fresh })
    return fresh
  }

  /** Own servers of the wanted groups. `wanted` = the episode number the release/file names must agree with. */
  async function resolve(all: Embed[], groups: Group[], wanted: number) {
    const servers: Server[] = []
    const errors: string[] = []
    const seen = new Set<string>()
    const own = groups.flatMap((g) => all.filter((e) => e.group === g))
    const add = (url: string, group: Group, extra?: Partial<Server>) => {
      if (seen.has(url)) return
      seen.add(url)
      const server = URL.canParse(url) ? toServer(url, group, extra) : undefined
      if (server) {
        if (!servers.some((s) => s.name === server.name)) servers.push(server) // a second one is a smaller MP4
      } else errors.push(`${URL.canParse(url) ? new URL(url).hostname : url} is not used`)
    }
    const check = (name: string) => {
      const n = episodeIn(name)
      if (n !== undefined && n !== wanted) throw new Error(`the file is episode ${n}`)
    }
    /** false = it failed, so nothing unnamed on this page can be trusted to be the right episode. */
    const player = async (e: Embed) => {
      try {
        const p = e.data ?? (await (await get(e.url, HEADERS)).json<ApiPlayer>())
        check(p.title ?? '')
        if (!own.includes(e)) return true
        const urls = [p.master, ...(p.alt ?? [])].filter((u): u is string => !!u)
        if (p.main_audio || p.audio_tracks?.length) {
          for (const u of urls) seen.add(u)
          errors.push(`${e.group}: video without sound (audio in separate files)`)
        } else for (const u of urls) add(u, e.group, { subtitles: subtitles(p.subs), ...parseSkip(p.skip) })
        return true
      } catch (err) {
        errors.push(`${e.group}: ${(err as Error).message}`)
        return false
      }
    }
    let trusted = true
    const players = all.filter((e) => e.kind === 'player')
    for (const e of own) if (e.kind === 'player') trusted = (await player(e)) && trusted
    if (servers.length) return { servers, errors }

    // the HTML players don't name their episode: use them only if every JSON of the page (other audio too) checks out
    for (const e of players) if (trusted && !own.includes(e)) trusted = await player(e)
    for (const e of trusted ? own : []) {
      if (e.kind !== 'page') continue
      try {
        const { url, skip } = parsePlayerPage(await (await get(e.url, HEADERS)).text())
        check(url.split('/').pop() ?? '')
        add(url, e.group, parseSkip(skip))
      } catch (err) {
        const message = (err as Error).message
        errors.push(`${e.group}: ${message}`)
        if (message.startsWith('the file is episode')) return { servers: [], errors }
      }
    }
    return { servers, errors }
  }

  return {
    id: 'animotvslash',
    name: 'AniMoTVSlash',
    baseUrl: BASE,
    kind: 'host',
    upstreams: ['animotv', 'rumble', 'videas'],

    async search(query) {
      // a literal substring search, and the site mixes ' and ’ in titles: look for what comes before one
      const before = query.split(/['’]/)[0] as string
      const q = before.trim().length >= 4 ? before : query
      return parseSearch(await data(`/search/__data.json?q=${encodeURIComponent(q)}`))
    },

    async getShow(slug) {
      return (await load(slug)).show
    },

    episodeId: (slug, n) => `${slug}/${n}`,

    /** episodeId = "<show slug>/<episode>"; the episode page's own slug comes from the show data. */
    async getStreams(episodeId, { audio = 'sub' }: { audio?: Audio } = {}) {
      const [slug = '', n = ''] = episodeId.split('/')
      const page = (await load(slug)).pages.get(episodeId)
      if (!page) throw new Error(`animotvslash: no episode "${episodeId}" (want <slug>/<episode>)`)
      const order: Group[] = audio === 'dub' ? ['dub'] : ['soft', 'hard']
      const all = parseEmbeds(await (await get(`${ORG}/${page}/`)).text())
      if (!all.some((e) => order.includes(e.group)))
        throw new Error(`animotvslash: no own ${audio} files for ${episodeId}`)
      const { servers, errors } = await resolve(all, order, Number(n))
      if (!servers.length)
        throw new Error(`animotvslash: no working ${audio} server for ${episodeId}. ${errors.join('; ')}`)
      return { servers }
    },

    health: () => checkHealth(fetcher, `${BASE}/search/__data.json?q=frieren`),
  }
}

export const animotvslash: SourceDefinition = {
  id: 'animotvslash',
  name: 'AniMoTVSlash',
  hostRules: ['animotvslash.to', 'animotvslash.org', 'player.animotv.ru'].map((match) => ({
    match,
    rateLimit: { requests: 1, perMs: 1000 },
    concurrency: 2,
  })),
  create: createAnimotvslash,
}
