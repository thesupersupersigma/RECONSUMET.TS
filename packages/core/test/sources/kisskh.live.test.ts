import { afterAll, expect, it } from 'vitest'
import { createFetcher } from '../../src/fetch/index.ts'
import { kisskh } from '../../src/sources/kisskh/index.ts'

const fetcher = createFetcher({ rules: kisskh.hostRules })
afterAll(() => fetcher.close())

// not Frieren: the site hides it in some countries
it('KissKH: search finds Vinland Saga, episode 1 sub has a playlist that answers', async () => {
  const src = kisskh.create(fetcher)
  const hit = (await src.search('Vinland Saga Season 2')).find((r) => r.year === 2023)
  expect(hit).toMatchObject({ type: 'TV', episodes: 24 })
  const { servers } = await src.getStreams(src.episodeId(hit!.id, 1))
  const stream = servers[0]!.streams[0]!
  const res = await fetcher.request(stream.url, { headers: stream.headers })
  expect(res.status).toBe(200)
  const list = await res.body.text()
  expect(list).toMatch(/^#EXTM3U/)
  const segment = await fetcher.request(list.split('\n').find((l) => l.startsWith('https://'))!, {
    headers: stream.headers,
  })
  expect([200, 206]).toContain(segment.status)
  expect((await segment.body.bytes())[0]).toBe(0x47)
})
