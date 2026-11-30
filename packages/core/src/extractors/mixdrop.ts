// MixDrop (mixdrop.ag → mxdrop.click), a shared file host. The embed page's packed script names the MP4, which only
// answers to the User-Agent that fetched the page (and not to a foreign Referer) and expires after about 4 hours.
import type { Fetcher } from '../fetch/index.ts'
import type { Server } from '../sources/types.ts'
import { unpack } from './unpack.ts'

const HEADERS = { 'user-agent': 'RECONSUMET.TS' }

export function parseMixdrop(html: string): string {
  const url = unpack(html)
    .join('\n')
    .match(/MDCore\.wurl="(?:https:)?(\/\/[\w-]+\.mxcontent\.net\/[^"]+)"/)?.[1]
  if (!url) throw new Error('mixdrop: no file (deleted, or page changed)')
  return `https:${url}`
}

export async function extractMixdrop(fetcher: Fetcher, embedUrl: string): Promise<Server> {
  const res = await fetcher.request(embedUrl, { headers: HEADERS, untrusted: true })
  if (res.status !== 200) {
    await res.body.cancel()
    throw new Error(`mixdrop: embed HTTP ${res.status}`)
  }
  return {
    name: 'MixDrop',
    upstream: 'mixdrop',
    streams: [{ url: parseMixdrop(await res.body.text()), type: 'mp4', quality: '720p', headers: HEADERS }],
    subtitles: [],
  }
}
