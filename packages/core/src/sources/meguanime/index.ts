// MeguAnimes (meguanime.com): only its own static vault (lib.meguanime.com), keyed by AniList id. Recon: ./README.md

import { langCode } from '../../extractors/lang.ts'
import type { Fetcher } from '../../fetch/index.ts'
import { checkHealth } from '../health.ts'
import type { Audio, Source, SourceDefinition, Subtitle } from '../types.ts'

const BASE = 'https://meguanime.com'
const MANIFEST = `${BASE}/api/vault-manifest`
const LIB = 'https://lib.meguanime.com/lib'
const MANIFEST_TTL = 3_600_000

type Manifest = Map<string, Record<Audio, number[]>>

function parse(text: string, what: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    throw new Error(`meguanime: ${what} is not JSON (site changed?)`)
  }
}

export function parseManifest(text: string): Manifest {
  const json = parse(text, 'the vault manifest')
  const numbers = (x: unknown) => (Array.isArray(x) ? x.filter((n): n is number => Number.isInteger(n) && n > 0) : [])
  const manifest: Manifest = new Map()
  for (const [id, v] of Object.entries(json ?? {})) {
    const show = { sub: numbers(v?.sub), dub: numbers(v?.dub) }
    if (/^\d+$/.test(id) && (show.sub.length || show.dub.length)) manifest.set(id, show)
  }
  if (!manifest.size) throw new Error('meguanime: the vault manifest lists nothing (site changed?)')
  return manifest
}

export function parseSubs(text: string, base: string): Subtitle[] {
  const json = parse(text, 'subs.json')
  if (!Array.isArray(json)) throw new Error('meguanime: subs.json is not a list (site changed?)')
  const subtitles: Subtitle[] = []
  for (const t of json) {
    const format = String(t?.file).match(/^[^/\\?#]+\.(vtt|ass|srt)$/)?.[1] as Subtitle['format'] | undefined
    if (!format) continue
    const label = String(t.label ?? t.code ?? 'Unknown')
    const code = langCode(String(t.code ?? ''))
    const lang = code === 'und' ? langCode(label) : code
    subtitles.push({ lang, label, url: `${base}/${encodeURIComponent(t.file)}`, format, default: t.default === true })
  }
  const marked = subtitles.filter((s) => s.default)
  const first = marked.find((s) => s.lang === 'en') ?? marked[0] ?? subtitles.find((s) => s.lang === 'en')
  for (const s of subtitles) s.default = s === first
  return subtitles
}

export function createMeguAnime(fetcher: Fetcher): Source {
  let cached: { at: number; manifest: Promise<Manifest> } | undefined

  async function fetchManifest() {
    const res = await fetcher.request(MANIFEST)
    if (res.status !== 200) {
      await res.body.cancel()
      throw new Error(`meguanime: vault manifest HTTP ${res.status}`)
    }
    return parseManifest(await res.body.text())
  }

  function manifest() {
    if (cached && Date.now() - cached.at < MANIFEST_TTL) return cached.manifest
    const entry = { at: Date.now(), manifest: fetchManifest() }
    cached = entry
    entry.manifest.catch(() => {
      if (cached === entry) cached = undefined
    })
    return entry.manifest
  }

  return {
    id: 'meguanime',
    name: 'MeguAnimes',
    baseUrl: BASE,
    kind: 'host',
    upstreams: ['meguanime'],

    search: async () => [],

    async lookup({ anilistId }) {
      const show = (await manifest()).get(String(anilistId))
      if (!show) return null
      // the manifest has no titles
      const episodes = new Set([...show.sub, ...show.dub]).size
      return { id: String(anilistId), title: `AniList ${anilistId}`, altTitles: [], episodes, anilistId }
    },

    async getShow(id) {
      const show = (await manifest()).get(id)
      if (!show) throw new Error(`meguanime: show "${id}" is not in the vault`)
      const numbers = [...new Set([...show.sub, ...show.dub])].sort((a, b) => a - b)
      return {
        id,
        title: `AniList ${id}`,
        anilistId: Number(id),
        episodes: numbers.map((number) => ({
          number,
          id: `${id}/${number}`,
          sub: show.sub.includes(number),
          dub: show.dub.includes(number),
        })),
      }
    },

    episodeId: (showId, n) => `${showId}/${n}`,

    /** episodeId = "<anilistId>/<episode>". Sub and dub are separate files. */
    async getStreams(episodeId, { audio = 'sub' } = {}) {
      const [, id, n] = episodeId.match(/^(\d+)\/(\d+)$/) ?? []
      if (!id || !n) throw new Error(`meguanime: bad episode id "${episodeId}" (want <anilistId>/<episode>)`)
      if (!(await manifest()).get(id)?.[audio].includes(Number(n))) {
        throw new Error(`meguanime: no ${audio} of ${episodeId} in the vault`)
      }
      const base = `${LIB}/${id}/${audio}/${Number(n)}`
      const res = await fetcher.request(`${base}/subs.json`)
      let subtitles: Subtitle[] = []
      if (res.status === 200) subtitles = parseSubs(await res.body.text(), base)
      else {
        await res.body.cancel()
        // 404 = hardsubbed (or a dub without captions); anything else must not pass for that
        if (res.status !== 404) throw new Error(`meguanime: subs.json HTTP ${res.status} for ${episodeId}`)
      }
      return {
        servers: [
          {
            name: 'Vault',
            upstream: 'meguanime',
            streams: [{ url: `${base}/index.m3u8`, type: 'hls', quality: 'auto', headers: {} }],
            subtitles,
          },
        ],
      }
    },

    health: () => checkHealth(fetcher, MANIFEST),
  }
}

export const meguanime: SourceDefinition = {
  id: 'meguanime',
  name: 'MeguAnimes',
  hostRules: ['meguanime.com', 'lib.meguanime.com'].map((match) => ({
    match,
    rateLimit: { requests: 1, perMs: 1000 },
    concurrency: 2,
  })),
  create: createMeguAnime,
}
