import { afterAll, expect, it } from 'vitest'
import { createFetcher } from '../../src/fetch/index.ts'
import { aniwaves } from '../../src/sources/aniwaves/index.ts'

const fetcher = createFetcher({ rules: aniwaves.hostRules })
afterAll(() => fetcher.close())

it('AniWaves: search finds Frieren, episode 1 → a master that answers', async () => {
  const source = aniwaves.create(fetcher)
  const found = (await source.search('Sousou no Frieren'))[0]
  expect(found).toMatchObject({ id: '74575', year: 2023, episodes: 28 })
  const { servers } = await source.getStreams(source.episodeId('74575', 1))
  const st = servers[0]!.streams[0]!
  const res = await fetcher.request(st.url, { headers: st.headers })
  expect(res.status).toBe(200)
  expect(await res.body.text()).toMatch(/^#EXTM3U/)
}, 60_000)
