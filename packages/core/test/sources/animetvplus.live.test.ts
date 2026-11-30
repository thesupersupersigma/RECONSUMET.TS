import { afterAll, expect, it } from 'vitest'
import { createFetcher } from '../../src/fetch/index.ts'
import { animetvplus } from '../../src/sources/animetvplus/index.ts'

const fetcher = createFetcher({ rules: animetvplus.hostRules })
afterAll(() => fetcher.close())

it('animeTVplus: lookup finds Frieren, episode 1 sub has a master that answers and subtitles', async () => {
  const src = animetvplus.create(fetcher)
  const show = await src.lookup!({ anilistId: 154587, malId: 52991 })
  expect(show?.id).toBe('52991')
  const { servers } = await src.getStreams(src.episodeId(show!.id, 1))
  expect(servers[0]?.subtitles.some((s) => s.default)).toBe(true)
  for (const { streams } of servers) {
    const res = await fetcher.request(streams[0]!.url, { headers: streams[0]!.headers })
    expect(res.status).toBe(200)
    expect(await res.body.text()).toMatch(/^#EXTM3U/)
  }
})
