// VOE (voe.sx), a shared file host. voe.sx only names the domain of the day; that page holds the player config, obfuscated.
// The links carry the resolver's network and expire after 4 hours.
import type { Fetcher } from '../fetch/index.ts'
import type { Server } from '../sources/types.ts'

const rot13 = (s: string) =>
  s.replace(/[a-z]/gi, (c) => {
    const base = c <= 'Z' ? 65 : 97
    return String.fromCharCode(((c.charCodeAt(0) - base + 13) % 26) + base)
  })

export interface VoeConfig {
  /** HLS master. */
  source?: string
  title?: string
}

export function parseVoe(html: string): VoeConfig {
  const blob = html.match(/<script type="application\/json">\s*(\["(?:[^"\\]|\\.)*"\])\s*<\/script>/)?.[1]
  if (!blob) throw new Error('voe: no player config (page changed?)')
  const [text = ''] = JSON.parse(blob) as string[]
  const base64 = rot13(text).replace(/@\$|\^\^|~@|%\?|\*~|!!|#&|_/g, '')
  const reversed = Buffer.from(base64, 'base64')
    .map((b) => b - 3)
    .reverse()
  try {
    return JSON.parse(Buffer.from(Buffer.from(reversed).toString('latin1'), 'base64').toString('utf8')) as VoeConfig
  } catch {
    throw new Error('voe: player config does not decode (obfuscation changed?)')
  }
}

/** The `location.href` the embed page ends up at. */
export function parseVoeRedirect(html: string): string | undefined {
  return [...html.matchAll(/location\.href = '(https:\/\/[^'\s]+)'/g)].pop()?.[1]
}

export async function extractVoe(fetcher: Fetcher, embedUrl: string): Promise<Server> {
  const page = async (url: string) => {
    const res = await fetcher.request(url, { untrusted: true })
    if (res.status === 200) return res.body.text()
    await res.body.cancel()
    throw new Error(`voe: embed HTTP ${res.status}`)
  }
  const first = await page(embedUrl)
  const next = parseVoeRedirect(first)
  const { source } = parseVoe(next ? await page(next) : first)
  if (!source?.startsWith('https://')) throw new Error('voe: no HLS master in the player config')
  return {
    name: 'VOE',
    upstream: 'voe',
    // "_,n,.urlset": one letter per rendition, n = 720p
    streams: [
      {
        url: source,
        type: 'hls',
        quality: source.includes('_,n,.urlset/') ? '720p' : 'auto',
        headers: {},
        ipLocked: true,
      },
    ],
    subtitles: [],
  }
}
