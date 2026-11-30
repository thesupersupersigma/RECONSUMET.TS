// Vidcloud (vidcloud.se): AnimeX's own "ANMX" server, also addressable without it. Recon: docs/recon/animex.md.
//  1. GET /s-1/<anilistId>/<ep>/sub → the inline JSON names Vidcloud's episode id, or says what is missing
//  2. GET s.vidcloud.se/i/1448b → a PNG whose `pbCf` chunk holds a P-256 public key, a salt ("challenge") and an epoch
//  3. AES-256-GCM key = HMAC chain over the ECDH secret; POST /i/1448x with the episode id sealed under it. The reply
//     (PNG, chunk `vpAg`) is sealed under the same key, plus an xorshift mask, and carries a capability that replaces
//     our public key in the next requests until it expires (20 min)
// The master playlist needs the Referer and the very User-Agent of the exchange; the token in it lives about 10 min.
import { createCipheriv, createDecipheriv, createECDH, createHmac, randomBytes } from 'node:crypto'
import type { Fetcher, HostRule } from '../fetch/index.ts'
import type { Audio, Server, Subtitle } from '../sources/types.ts'
import { langCode } from './lang.ts'

const ORIGIN = 'https://vidcloud.se'
const API = 'https://s.vidcloud.se/i'
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36'
export const VIDCLOUD_HEADERS = { referer: `${ORIGIN}/`, origin: ORIGIN, 'user-agent': USER_AGENT }

export const VIDCLOUD_RULES: HostRule[] = [
  { match: 'vidcloud.se', rateLimit: { requests: 1, perMs: 1000 }, concurrency: 2 },
  // 100 points a minute: a bootstrap costs 5, an exchange 10. Waiting for a slot counts against the timeout.
  { match: 'anicdn.se', rateLimit: { requests: 1, perMs: 1000 }, concurrency: 2 },
  { match: 's.vidcloud.se', rateLimit: { requests: 1, perMs: 8000 }, concurrency: 2, timeout: { totalMs: 60_000 } },
]

/** The relay's limit for a subtitle file: some typeset fansubs are 14 MB of ASS. */
const SUBTITLE_MAX = 8 * 1024 * 1024

export interface VidcloudPayload {
  source: { src: string; label: string }[]
  tracks?: { url: string; vtt_url?: string; label: string; default?: boolean }[]
  intro_start_ms?: number
  intro_end_ms?: number
  outro_start_ms?: number
  outro_end_ms?: number
}

export interface Bootstrap {
  v: number
  epoch: number
  /** Unix seconds, like `time` (the server's clock). */
  expires: number
  time: number
  publicKey: string
  challenge: string
}

interface Session {
  key: Buffer
  publicKey: Buffer
  boot: Bootstrap
  /** Server clock minus ours, seconds. */
  skew: number
  capability?: Buffer
}

const hmac = (key: Buffer, data: Buffer) => createHmac('sha256', key).update(data).digest()
const u16 = (n: number) => {
  const b = Buffer.alloc(2)
  b.writeUInt16BE(n)
  return b
}
const u64 = (n: number) => {
  const b = Buffer.alloc(8)
  b.writeBigUInt64BE(BigInt(n))
  return b
}

export function pngChunk(png: Buffer, type: string): Buffer {
  for (let at = 8; at + 8 <= png.length; ) {
    const length = png.readUInt32BE(at)
    if (png.toString('latin1', at + 4, at + 8) === type) return png.subarray(at + 8, at + 8 + length)
    at += 12 + length
  }
  throw new Error(`vidcloud: no ${type} chunk in the answer (protocol changed?)`)
}

export function parseBootstrap(png: Buffer): Bootstrap {
  const boot = JSON.parse(pngChunk(png, 'pbCf').toString('utf8')) as Bootstrap
  if (boot.v !== 2) throw new Error(`vidcloud: bootstrap version ${boot.v} (protocol changed?)`)
  return boot
}

export function deriveKey(shared: Buffer, challenge: Buffer): Buffer {
  return hmac(hmac(challenge, shared), Buffer.from('vhost/runtime/v2:POST:/i/1448x\x01'))
}

export function sealRequest(s: Session, episodeId: number): Buffer {
  const cap = s.capability ?? Buffer.alloc(0)
  const identity = s.capability ? Buffer.alloc(0) : s.publicKey
  const aad = Buffer.concat([
    Buffer.from('VHR2'),
    Buffer.from([2, s.capability ? 1 : 0, 0, 0]),
    u64(s.capability ? 0 : s.boot.epoch),
    u16(identity.length),
    identity,
    u16(cap.length),
    cap,
  ])
  const plain = Buffer.concat([
    Buffer.from([1]),
    u64(episodeId),
    u64(Math.floor(Date.now() / 1000 + s.skew)),
    randomBytes(16),
    u16(ORIGIN.length),
    Buffer.from(ORIGIN),
    s.capability ? Buffer.alloc(16) : Buffer.from(s.boot.challenge, 'base64'),
  ])
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', s.key, iv).setAAD(aad)
  return Buffer.concat([aad, iv, c.update(plain), c.final(), c.getAuthTag()])
}

/** The same mask both ways; the first 4 bytes are its seed. */
export function unmask(b: Buffer): Buffer {
  const out = Buffer.from(b.subarray(4))
  let x = b.readInt32BE(0) || 0x9e3779b9
  for (let i = 0; i < out.length; i++) {
    x ^= x << 13
    x ^= x >>> 17
    x ^= x << 5
    out[i] = (out[i] as number) ^ (x >>> 24)
  }
  return out
}

/** Reply PNG → `c` = capability, `x` = its expiry (unix seconds), `p` = payloads, one per requested episode. */
export function openReply(png: Buffer, key: Buffer): { c: string; x: number; p: VidcloudPayload[] } {
  const b = pngChunk(png, 'vpAg')
  if (b.toString('latin1', 0, 4) !== 'VHS2' || b.length < 37) throw new Error('vidcloud: unknown reply format')
  const d = createDecipheriv('aes-256-gcm', key, b.subarray(5, 17), { authTagLength: 16 })
  d.setAAD(b.subarray(0, 5)).setAuthTag(b.subarray(-16))
  const plain = Buffer.concat([d.update(b.subarray(17, -16)), d.final()])
  return JSON.parse(unmask(plain).toString('utf8'))
}

/** The player page's answer: Vidcloud's episode id, or which of the two it doesn't have. */
export function parsePage(html: string): number | 'no-anime' | 'no-episode' {
  const json = html.match(/window\.__vct_e__=(\{.*?\})<\/script>/s)?.[1]
  const data = json ? (JSON.parse(json) as { episode?: { episodeId?: number }; errorCode?: string }) : {}
  if (data.errorCode === 'ANIME_NOT_FOUND') return 'no-anime'
  if (data.errorCode === 'EPISODE_NOT_FOUND') return 'no-episode'
  const id = data.episode?.episodeId
  if (!id || !Number.isSafeInteger(id)) throw new Error('vidcloud: no episode in the player page (layout changed?)')
  return id
}

/** Some marks are wrong (Mob Psycho 100 ep 5's "intro" is its 42 s cold open): keep those as long as a real OP/ED. */
function times(start = 0, end = 0) {
  const length = (end - start) / 1000
  return start >= 0 && length >= 60 && length <= 120 ? { start: start / 1000, end: end / 1000 } : undefined
}

const onHost = (url: string | undefined, host: RegExp) =>
  !!url && URL.canParse(url) && new URL(url).protocol === 'https:' && host.test(new URL(url).hostname)

/** The payload's streams for one audio, best first, and only those on Vidcloud's own CDN. */
export function parsePayload(p: VidcloudPayload, audio: Audio, preferVtt = false): Server[] {
  const subtitles: Subtitle[] = []
  for (const t of p.tracks ?? []) {
    const url = preferVtt ? t.vtt_url || t.url : t.url || t.vtt_url
    const format = url?.match(/\.(ass|vtt|srt)(?:$|\?)/)?.[1] as Subtitle['format'] | undefined
    if (t.label === 'chapter' || !url || !format || !onHost(url, /\.anicdn\.se$/)) continue
    if (audio === 'sub' && /AI Dub/i.test(t.label)) continue // a transcript of the English dub
    subtitles.push({ lang: langCode(t.label), label: t.label, url, format, default: !!t.default })
  }
  const main = subtitles.find((s) => s.default) ?? subtitles.find((s) => s.lang === 'en')
  for (const s of subtitles) s.default = s === main
  const intro = times(p.intro_start_ms, p.intro_end_ms)
  const outro = times(p.outro_start_ms, p.outro_end_ms)
  return p.source
    .filter((s) => (s.label === audio || s.label === 'both') && onHost(s.src, /\.bcdn\d+\.se$/))
    .map((s, i) => ({
      name: i ? `Vidcloud ${i + 1}` : 'Vidcloud',
      upstream: 'vidcloud',
      streams: [
        {
          url: s.src,
          type: 'hls' as const,
          quality: 'auto',
          headers: { ...VIDCLOUD_HEADERS },
          ipLocked: true,
          ...(s.label === 'both' ? { audioLang: audio === 'dub' ? 'en' : 'ja' } : {}),
        },
      ],
      subtitles,
      ...(intro ? { intro } : {}),
      ...(outro ? { outro } : {}),
    }))
}

export function createVidcloud(fetcher: Fetcher) {
  let session: Promise<Session> | undefined
  /** When the session's key or capability runs out, our clock. */
  let staleAt = 0

  const ok = async (url: string, options: Parameters<Fetcher['request']>[1] = {}) => {
    const res = await fetcher.request(url, { ...options, headers: { ...VIDCLOUD_HEADERS, ...options.headers } })
    if (res.status !== 200) {
      await res.body.cancel()
      throw new Error(`vidcloud: HTTP ${res.status} for ${new URL(url).pathname}`)
    }
    return Buffer.from(await res.body.bytes())
  }

  /** 0 = unknown: a failing size check costs nothing but the fallback. */
  const size = async (url: string): Promise<number> => {
    try {
      const res = await fetcher.request(url, { method: 'HEAD', headers: VIDCLOUD_HEADERS, retry: false })
      await res.body.cancel()
      return Number(res.headers.get('content-length'))
    } catch {
      return 0
    }
  }

  const open = async (): Promise<Session> => {
    const boot = parseBootstrap(await ok(`${API}/1448b`))
    const ecdh = createECDH('prime256v1')
    const publicKey = ecdh.generateKeys()
    const shared = ecdh.computeSecret(Buffer.from(boot.publicKey, 'base64'))
    const key = deriveKey(shared, Buffer.from(boot.challenge, 'base64'))
    const skew = boot.time - Date.now() / 1000
    staleAt = (boot.expires - skew) * 1000
    return { key, publicKey, boot, skew }
  }

  const exchange = async (s: Session, episodeId: number): Promise<VidcloudPayload> => {
    const reply = await ok(`${API}/1448x`, {
      method: 'POST',
      headers: { 'content-type': 'application/octet-stream' },
      body: sealRequest(s, episodeId),
    })
    const { c, x, p } = openReply(reply, s.key)
    s.capability = Buffer.from(c, 'base64url')
    staleAt = (x - s.skew - 70) * 1000 // 70 s: a request may wait that long for its slot
    if (!p[0]?.source) throw new Error(`vidcloud: no sources for episode ${episodeId}`)
    return p[0]
  }

  const payload = async (episodeId: number, retry = true): Promise<VidcloudPayload> => {
    if (!session || Date.now() > staleAt) {
      staleAt = Number.POSITIVE_INFINITY
      session = open()
    }
    const current = session
    try {
      return await exchange(await current, episodeId)
    } catch (e) {
      if (session === current) session = undefined
      // a key or capability that ran out while the request waited for its slot: one fresh exchange
      if (retry && (e as { status?: number }).status === 401) return payload(episodeId, false)
      throw e
    }
  }

  return {
    async find(anilistId: string | number, episode: string | number) {
      const url = `${ORIGIN}/s-1/${anilistId}/${episode}/sub`
      const res = await fetcher.request(url, { headers: VIDCLOUD_HEADERS })
      if (res.status !== 200 && res.status !== 404) {
        await res.body.cancel()
        throw new Error(`vidcloud: player page HTTP ${res.status}`)
      }
      return parsePage(await res.body.text())
    },
    async servers(episodeId: number, audio: Audio): Promise<Server[]> {
      const p = await payload(episodeId)
      const servers = parsePayload(p, audio)
      const main = servers[0]?.subtitles.find((s) => s.default)
      return main && (await size(main.url)) > SUBTITLE_MAX ? parsePayload(p, audio, true) : servers
    },
  }
}
