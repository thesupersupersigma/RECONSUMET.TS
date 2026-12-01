// Vidmoly (vidmoly.biz and other TLDs), a shared file host. The page names the HLS master in plain text. The link carries
// the resolver's network number and lasts 12 hours.
import type { Fetcher } from '../fetch/index.ts'
import type { Server } from '../sources/types.ts'

export const VIDMOLY_HOSTS = ['vidmoly.biz', 'vidmoly.net', 'vidmoly.org', 'vidmoly.to', 'vidmoly.me']

export function parseVidmoly(html: string): string {
  const url = html.match(/sources:\s*\[\{\s*file:\s*['"](https:\/\/[^'"\s]+\.m3u8[^'"\s]*)['"]/)?.[1]
  if (!url) throw new Error('vidmoly: no file (deleted, or page changed)')
  return url
}

export async function extractVidmoly(fetcher: Fetcher, embedUrl: string): Promise<Server> {
  const res = await fetcher.request(embedUrl, { untrusted: true })
  if (res.status !== 200) {
    await res.body.cancel()
    throw new Error(`vidmoly: embed HTTP ${res.status}`)
  }
  const url = parseVidmoly(await res.body.text())
  // some of the storage boxes are down: their pages are fine, but the master never answers
  const master = await fetcher.request(url, { untrusted: true, retry: false, timeout: { totalMs: 10_000 } })
  const playlist = await master.body.text()
  if (master.status !== 200 || !playlist.startsWith('#EXTM3U')) throw new Error(`vidmoly: master HTTP ${master.status}`)
  return {
    name: 'Vidmoly',
    upstream: 'vidmoly',
    streams: [{ url, type: 'hls', quality: 'auto', headers: {}, ipLocked: true }],
    subtitles: [],
  }
}
