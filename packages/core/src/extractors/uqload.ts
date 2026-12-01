// Uqload (uqload.vc), a shared XFileSharing host. The embed page's packed script names the HLS master (4 h expiry).
// A foreign Referer/Origin gets a 200 with junk instead of the file, so Uqload's own is always sent.
import type { Fetcher } from '../fetch/index.ts'
import type { Server, Subtitle } from '../sources/types.ts'
import { langCode } from './lang.ts'
import { unpack } from './unpack.ts'

export function parseUqload(html: string): { url: string; subtitles: Subtitle[] } {
  const js = unpack(html).find((s) => s.includes('sources:'))
  const url = js?.match(/sources:\s*\[\{\s*file:\s*"(https:\/\/[^"]+)"/)?.[1]
  if (!js || !url) throw new Error('uqload: no file (deleted, or page changed)')
  const subtitles: Subtitle[] = []
  for (const m of js.matchAll(/\{[^{}]*kind:\s*"captions"[^{}]*\}/g)) {
    const file = m[0].match(/file:\s*"(https?:\/\/[^"]+\.(?:vtt|srt|ass))"/)?.[1]
    if (!file || /\/empty\.srt$/.test(file)) continue
    const label = m[0].match(/label:\s*"([^"]*)"/)?.[1] ?? 'Unknown'
    const format = file.split('.').pop() as Subtitle['format']
    subtitles.push({ lang: langCode(label), label, url: file, format, default: /default:\s*true/.test(m[0]) })
  }
  return { url, subtitles }
}

export async function extractUqload(fetcher: Fetcher, embedUrl: string): Promise<Server> {
  const { origin } = new URL(embedUrl)
  const res = await fetcher.request(embedUrl, { headers: { referer: `${origin}/` } })
  if (res.status !== 200) {
    await res.body.cancel()
    throw new Error(`uqload: embed HTTP ${res.status}`)
  }
  const { url, subtitles } = parseUqload(await res.body.text())
  return {
    name: 'Uqload',
    upstream: 'uqload',
    streams: [{ url, type: 'hls', quality: 'auto', headers: { referer: `${origin}/`, origin } }],
    subtitles,
  }
}
