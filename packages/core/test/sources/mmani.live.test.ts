import { afterAll, expect, it } from 'vitest'
import { createFetcher } from '../../src/fetch/index.ts'
import { mmani } from '../../src/sources/mmani/index.ts'

const fetcher = createFetcher({ rules: mmani.hostRules })
afterAll(() => fetcher.close())

it('Mmani: Frieren ep 1 → a playlist that answers, with English subtitles', { timeout: 60_000 }, async () => {
  const source = mmani.create(fetcher)
  expect((await source.health()).ok).toBe(true)
  const found = await source.lookup?.({ anilistId: 154587 })
  expect(found).toMatchObject({ anilistId: 154587, title: 'Sousou no Frieren BD' })
  const show = await source.getShow(found!.id)
  expect(show.episodes).toHaveLength(28)
  const { servers } = await source.getStreams(source.episodeId(show.id, 1))
  const st = servers[0]!.streams[0]!
  const res = await fetcher.request(st.url, { headers: st.headers, maxRedirects: 0 })
  expect(res.status).toBe(200)
  expect(await res.body.text()).toMatch(/^#EXTM3U/)
  expect(servers[0]?.subtitles.some((s) => s.lang === 'en' && s.default)).toBe(true)
})
