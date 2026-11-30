import { afterAll, expect, it } from 'vitest'
import { createFetcher } from '../../src/fetch/index.ts'
import { anihq } from '../../src/sources/anihq/index.ts'

const fetcher = createFetcher({ rules: anihq.hostRules })
afterAll(() => fetcher.close())

it('AniHQ: Frieren (right season), ep 1 → a video that answers with the stream headers', async () => {
  const source = anihq.create(fetcher)
  expect((await source.health()).ok).toBe(true)
  const found = await source.search('Sousou no Frieren')
  expect(found.find((r) => r.id === 'sousou-no-frieren')).toMatchObject({ type: 'TV', year: 2023, episodes: 28 })
  expect(found.find((r) => r.id === 'sousou-no-frieren-2nd-season')).toMatchObject({ year: 2026, episodes: 10 })
  const { servers } = await source.getStreams(source.episodeId('sousou-no-frieren', 1))
  const st = servers[0]!.streams[0]!
  const res = await fetcher.request(st.url, { headers: st.headers })
  expect(res.status).toBe(200)
  expect(await res.body.text()).toContain('#EXTM3U')
})
