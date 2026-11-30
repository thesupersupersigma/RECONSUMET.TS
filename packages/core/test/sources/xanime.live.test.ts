import { afterAll, expect, it } from 'vitest'
import { createFetcher } from '../../src/fetch/index.ts'
import { xanime } from '../../src/sources/xanime/index.ts'

const fetcher = createFetcher({ rules: xanime.hostRules })
const source = xanime.create(fetcher)
afterAll(() => fetcher.close())

it('Xanime: Frieren by AniList id → sub episode whose playlist and first segment answer', {
  timeout: 60_000,
}, async () => {
  expect((await source.health()).ok).toBe(true)
  const found = await source.lookup?.({ anilistId: 154587, malId: 52991 })
  expect(found?.anilistId).toBe(154587)
  const show = await source.getShow(found?.id as string)
  expect(show.episodes).toHaveLength(28)
  const stream = (await source.getStreams(source.episodeId(show.id, 2))).servers[0]?.streams[0]
  const get = async (url: string) => {
    const res = await fetcher.request(url, { headers: { ...stream?.headers, range: 'bytes=0-65535' } })
    expect([200, 206]).toContain(res.status)
    return res.body.bytes()
  }
  const next = async (url: string) => {
    const text = new TextDecoder().decode(await get(url))
    expect(text).toMatch(/^#EXTM3U/)
    return new URL(text.split('\n').find((l) => l && !l.startsWith('#')) as string, url).href
  }
  expect((await get(await next(await next(stream?.url as string))))[0]).toBe(0x47)
})
