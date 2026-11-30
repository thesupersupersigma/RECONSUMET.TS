// Live: the shared extractors resolve a real embed to a playlist whose first segment is video.
import { afterAll, expect, it } from 'vitest'
import { extractMegaPlay } from '../src/extractors/megaplay.ts'
import { createFetcher } from '../src/fetch/index.ts'
import type { Stream } from '../src/sources/types.ts'

const fetcher = createFetcher({ rules: [{ match: 'megaplay.buzz', rateLimit: { requests: 1, perMs: 1000 } }] })
afterAll(() => fetcher.close())

async function firstSegment(st: Stream): Promise<Buffer> {
  let url = st.url
  for (let i = 0; i < 2; i++) {
    const res = await fetcher.request(url, { headers: st.headers })
    const text = await res.body.text()
    expect(text).toMatch(/^#EXTM3U/)
    const line = text.split('\n').find((l) => l && !l.startsWith('#'))!
    url = new URL(line.trim(), res.url).href
    if (text.includes('#EXTINF')) break
  }
  const seg = await fetcher.request(url, { headers: st.headers, timeout: { totalMs: 60_000 } })
  return Buffer.from(await seg.body.bytes()).subarray(st.skip?.segment ?? 0)
}

it('MegaPlay: Frieren ep 1, sub and dub, every CDN', async () => {
  for (const audio of ['sub', 'dub']) {
    const servers = await extractMegaPlay(
      fetcher,
      `https://megaplay.buzz/stream/ani/154587/1/${audio}`,
      'https://kotoplay.to/',
    )
    expect(servers[0]?.subtitles.some((s) => s.lang === 'en')).toBe(true)
    for (const s of servers) expect((await firstSegment(s.streams[0]!))[0]).toBe(0x47) // MPEG-TS sync byte
  }
})
