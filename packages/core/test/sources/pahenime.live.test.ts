import { afterAll, expect, it } from 'vitest'
import { createFetcher } from '../../src/fetch/index.ts'
import { pahenime } from '../../src/sources/pahenime/index.ts'

const fetcher = createFetcher({ rules: pahenime.hostRules })
afterAll(() => fetcher.close())

it('Frieren ep 1 → a playlist behind a PNG signature and segments behind a JPEG header', async () => {
  const source = pahenime.create(fetcher)
  expect((await source.health()).ok).toBe(true)
  const show = (await source.search('Sousou no Frieren')).find((r) => r.anilistId === 154587)
  const { servers } = await source.getStreams(source.episodeId(show!.id, 1))
  const st = servers[0]!.streams[0]!
  const res = await fetcher.request(st.url, { headers: st.headers })
  expect(res.status).toBe(200)
  const bytes = await res.body.bytes()
  expect([...bytes.slice(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const playlist = new TextDecoder().decode(bytes.slice(st.skip!.playlist))
  expect(playlist).toMatch(/^#EXTM3U/)
  const init = playlist.match(/#EXT-X-MAP:URI="([^"]+)"/)?.[1] as string
  const seg = await fetcher.request(new URL(init, st.url).href, { headers: st.headers })
  expect(seg.status).toBe(200)
  const body = await seg.body.bytes()
  expect(new TextDecoder().decode(body.slice(st.skip!.segment! + 4, st.skip!.segment! + 8))).toBe('ftyp')
})
