// ani.pm (anipm.pk): two own libraries keyed by AniList id, both played through embed.settlar.io. Recon notes: ./README.md
import { langCode } from '../../extractors/lang.ts'
import type { Fetcher } from '../../fetch/index.ts'
import { checkHealth } from '../health.ts'
import type { Audio, Episode, SearchResult, Server, Show, Source, SourceDefinition, Subtitle } from '../types.ts'

const BASE = 'https://anipm.pk'
const EMBED = 'https://embed.settlar.io'
const TTL = 10 * 60_000
const TYPES: Record<string, string> = { 'TV SPECIAL': 'SPECIAL', TV_SHORT: 'TV', MUSIC: 'SPECIAL' }

interface ApiAnime {
  /** A string in every reply; a few catalog rows have none. */
  anilistId: string | number | null
  title: string
  romaji?: string | null
  native?: string | null
  providerTitles?: string[]
  year: number | null
  type: string | null
  genres?: string[]
  episodeCount: number | null
}

interface ApiShow extends ApiAnime {
  episodes: { number: number; title: string | null }[]
}

/** The "Ani.pm" server: which channels exist per episode. */
interface ApiPackages {
  episodes: Record<string, { sub?: boolean; dub?: boolean; subhard?: boolean; dubhard?: boolean; hardOnly?: boolean }>
}

interface ApiBeta {
  available: boolean
  episodes?: number[]
  sub?: boolean
  dub?: boolean
  /** `runs` = [first episode, last episode, index into sets]; a set = [audio languages, subtitle languages]. */
  episodeLangs?: { sets: [string[], string[]][]; runs: [number, number, number][] }
}

interface ApiBootstrap {
  effectiveLanguage: Audio
  settlarSelection: string | null
  skip: (Partial<Record<'op' | 'ed', { start: number; end: number }>> & { channel?: string }) | null
}

interface ApiSession {
  provider: string
  source: string
  kind: string
  audioLang?: string
  subtitles: { url: string; label: string; srclang: string; default?: boolean }[]
}

type Channel = Audio | 'subhard' | 'dubhard'

/** What one episode has, per server. */
export interface Inventory {
  beta: Record<Audio, boolean>
  own: Record<Channel, boolean>
}

function result(a: ApiAnime): SearchResult {
  const type = a.type?.toUpperCase()
  const alt = [a.romaji, a.native, ...(a.providerTitles ?? [])].filter((t): t is string => !!t && t !== a.title)
  return {
    id: String(a.anilistId),
    title: a.title,
    altTitles: [...new Set(alt)],
    type: type ? (TYPES[type] ?? type) : undefined,
    year: a.year ?? undefined,
    episodes: a.episodeCount || undefined,
    anilistId: Number(a.anilistId),
  }
}

export function parseSearch(json: { items: ApiAnime[] }): SearchResult[] {
  return json.items.filter((a) => /^\d+$/.test(String(a.anilistId)) && !a.genres?.includes('Hentai')).map(result)
}

/** The site's own rule: sub = English subtitles and an audio that isn't English, dub = English audio. */
function betaAudio(beta: ApiBeta, n: number): Record<Audio, boolean> {
  const run = beta.episodeLangs?.runs.find(([first, last]) => n >= first && n <= last)
  const set = run && beta.episodeLangs?.sets[run[2]]
  if (!set) return { sub: !!beta.sub, dub: !!beta.dub }
  const [audio, subs] = set
  return { sub: subs.includes('eng') && audio.some((l) => l !== 'eng'), dub: audio.includes('eng') }
}

export function parseInventory(packages: ApiPackages, beta: ApiBeta): Map<number, Inventory> {
  const betaEpisodes = new Set(beta.available ? beta.episodes : [])
  const numbers = new Set([...Object.keys(packages.episodes).map(Number), ...betaEpisodes])
  return new Map(
    [...numbers]
      .filter((n) => Number.isSafeInteger(n) && n >= 0)
      .sort((a, b) => a - b)
      .map((n) => {
        const p = packages.episodes[n] ?? {}
        return [
          n,
          {
            beta: betaEpisodes.has(n) ? betaAudio(beta, n) : { sub: false, dub: false },
            own: {
              sub: !!p.sub && !p.hardOnly,
              dub: !!p.dub && !p.hardOnly,
              subhard: !!p.subhard,
              dubhard: !!p.dubhard,
            },
          },
        ]
      }),
  )
}

const has = (i: Inventory, audio: Audio) => i.beta[audio] || i.own[audio] || i.own[`${audio}hard`]

/** The episodes we can stream (the API also lists ones that only other sites' servers have). */
export function parseShow(json: ApiShow, inventory: Map<number, Inventory>): Show {
  const titles = new Map(json.episodes.map((e) => [e.number, e.title]))
  const id = String(json.anilistId)
  const episodes: Episode[] = [...inventory].map(([number, i]) => ({
    number,
    title: titles.get(number) ?? undefined,
    id: `${id}/${number}`,
    sub: has(i, 'sub'),
    dub: has(i, 'dub'),
  }))
  return { id, title: json.title, episodes: episodes.filter((e) => e.sub || e.dub), anilistId: Number(id) }
}

/** The VTT of every track: the styled ASS twins carry their fonts and can be larger than the relay allows (8 MiB). */
export function parseSubtitles(tracks: ApiSession['subtitles']): Subtitle[] {
  const subs = tracks.map((s) => ({ lang: langCode(s.srclang), label: s.label, url: s.url, format: 'vtt' as const }))
  let main = tracks.findIndex((s) => s.default)
  if (main < 0) main = subs.findIndex((s) => s.lang === 'en')
  return subs.map((s, i) => ({ ...s, default: i === main }))
}

/** Throws unless it is the server we asked for, on their own CDN. */
export function parseSession(json: ApiSession, provider: 'anipm' | 'beta', audio: Audio): Server {
  if (json.provider !== provider) throw new Error(`answered with provider "${json.provider}"`)
  if (json.kind !== 'hls' || !new URL(json.source).hostname.endsWith('.settlar.io')) throw new Error('not their HLS')
  if (audio === 'dub' && json.audioLang && json.audioLang !== 'en') throw new Error(`dub is "${json.audioLang}"`)
  return {
    name: provider === 'beta' ? 'Beta' : 'Ani.pm',
    upstream: provider === 'beta' ? 'anipm-beta' : 'anipm',
    streams: [
      {
        url: json.source,
        type: 'hls',
        quality: 'auto',
        headers: { referer: `${EMBED}/` },
        tier: 'impersonate',
        ipLocked: true,
        ...(provider === 'beta' ? { audioLang: json.audioLang ?? (audio === 'dub' ? 'en' : 'ja') } : {}),
      },
    ],
    subtitles: parseSubtitles(json.subtitles),
  }
}

export function createAniPm(fetcher: Fetcher): Source {
  const cache = new Map<string, { at: number; show: Show; anime: ApiAnime; inventory: Map<number, Inventory> }>()

  /** null = HTTP 404. */
  const get = async <T>(url: string, what: string, headers: Record<string, string> = {}): Promise<T | null> => {
    try {
      const res = await fetcher.request(url, { headers: { accept: 'application/json', ...headers } })
      if (res.status === 200) return await res.body.json<T>()
      await res.body.cancel()
      if (res.status === 404) return null
      throw new Error(`HTTP ${res.status}`)
    } catch (e) {
      throw new Error(`anipm: ${what}: ${(e as Error).message}`, { cause: e })
    }
  }
  const api = <T>(path: string) =>
    get<T>(`${BASE}/api/anime${path}`, path.split('?')[0] as string, { referer: `${BASE}/` })
  const need = async <T>(p: Promise<T | null>): Promise<T> => {
    const json = await p
    if (!json) throw new Error('not found')
    return json
  }

  async function load(id: string) {
    if (!/^\d+$/.test(id)) throw new Error(`anipm: bad show id "${id}" (want an AniList id)`)
    for (const [k, v] of cache) if (Date.now() - v.at > TTL) cache.delete(k)
    const hit = cache.get(id)
    if (hit) return hit
    const anime = await api<ApiShow>(`/ani/${id}?routes=e4`)
    if (!anime) return null
    if (String(anime.anilistId) !== id) throw new Error(`anipm: asked for ${id}, got ${anime.anilistId}`)
    const [packages, beta] = await Promise.all([
      api<ApiPackages>(`/anipm-server/_packages?anilistId=${id}`),
      api<ApiBeta>(`/beta-server/${id}`),
    ])
    const inventory = parseInventory(packages ?? { episodes: {} }, beta ?? { available: false })
    const entry = { at: Date.now(), show: parseShow(anime, inventory), anime, inventory }
    cache.set(id, entry)
    return entry
  }

  const session = async (embedUrl: string, provider: 'anipm' | 'beta', audio: Audio) => {
    const url = new URL(embedUrl)
    if (url.origin !== EMBED) throw new Error(`player on ${url.origin}`)
    const t = encodeURIComponent(url.searchParams.get('t') ?? '')
    const headers = { referer: url.href, 'sec-fetch-site': 'same-origin' }
    const json = await need(get<ApiSession>(`${EMBED}/api/embed/session?t=${t}`, 'embed session', headers))
    return parseSession(json, provider, audio)
  }

  const betaServer = async (id: string, ep: number, audio: Audio) => {
    const copy = await need(api<{ player: string }>(`/beta-server/${id}/copy?ep=${ep}&lang=${audio}`))
    return session(copy.player, 'beta', audio)
  }

  const ownServer = async (id: string, ep: number, audio: Audio, channel: Channel) => {
    const boot = await need(api<ApiBootstrap>(`/playback-bootstrap/anilist/${id}?ep=${ep}&lang=${audio}&core=0`))
    if (boot.effectiveLanguage !== audio || !boot.settlarSelection) throw new Error(`no ${audio} offered`)
    const query = `selection=${encodeURIComponent(boot.settlarSelection)}&provider=anipm&ep=${ep}&channel=${channel}`
    const s = await need(api<{ embedUrl: string }>(`/settlar/session?${query}&telemetry=0`))
    const server = await session(s.embedUrl, 'anipm', audio)
    const skip = boot.skip?.channel === audio ? boot.skip : null
    return {
      ...server,
      ...(channel === audio ? {} : { name: `${server.name} (hardsub)` }),
      ...(skip?.op ? { intro: skip.op } : {}),
      ...(skip?.ed ? { outro: skip.ed } : {}),
    }
  }

  return {
    id: 'anipm',
    name: 'ani.pm',
    baseUrl: BASE,
    kind: 'host',
    upstreams: ['anipm', 'anipm-beta'],

    async search(query) {
      const json = await api<{ items: ApiAnime[] }>(`/catalog?q=${encodeURIComponent(query)}`)
      return json ? parseSearch(json) : []
    },

    async lookup({ anilistId }) {
      const hit = await load(String(anilistId))
      return hit?.show.episodes.length ? result(hit.anime) : null
    },

    async getShow(id) {
      const hit = await load(id)
      if (!hit) throw new Error(`anipm: no show ${id}`)
      return hit.show
    },

    episodeId: (showId, n) => `${showId}/${n}`,

    async getStreams(episodeId, { audio = 'sub' } = {}) {
      const [, id, n] = episodeId.match(/^(\d+)\/(\d+)$/) ?? []
      if (!id) throw new Error(`anipm: bad episode id "${episodeId}" (want <anilistId>/<episode>)`)
      const ep = Number(n)
      const inv = (await load(id))?.inventory.get(ep)
      if (!inv || !has(inv, audio)) throw new Error(`anipm: no ${audio} for ${episodeId}`)
      const errors: string[] = []
      const attempt = (name: string, p: Promise<Server>) =>
        p.catch((e) => {
          errors.push(`${name}: ${(e as Error).message}`)
          return null
        })
      const found = await Promise.all([
        inv.beta[audio] ? attempt('beta', betaServer(id, ep, audio)) : null,
        inv.own[audio] ? attempt('own', ownServer(id, ep, audio, audio)) : null,
      ])
      const hard = `${audio}hard` as const
      if (!found.some(Boolean) && inv.own[hard]) found.push(await attempt(hard, ownServer(id, ep, audio, hard)))
      const servers = found.filter((s) => !!s)
      if (!servers.length) throw new Error(`anipm: no working ${audio} server for ${episodeId}. ${errors.join('; ')}`)
      return { servers }
    },

    health: () => checkHealth(fetcher, `${BASE}/api/anime/ani/21519?routes=e4`),
  }
}

export const anipm: SourceDefinition = {
  id: 'anipm',
  name: 'ani.pm',
  hostRules: [
    { match: 'anipm.pk', tier: 'impersonate', rateLimit: { requests: 1, perMs: 1000 }, concurrency: 2 },
    { match: 'settlar.io', tier: 'impersonate', rateLimit: { requests: 1, perMs: 1000 }, concurrency: 2 },
  ],
  create: createAniPm,
}
