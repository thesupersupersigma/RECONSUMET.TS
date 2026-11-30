import { afterAll, expect, it } from 'vitest'
import { createFetcher } from '../../src/fetch/index.ts'
import { meguanime } from '../../src/sources/meguanime/index.ts'

const fetcher = createFetcher({ rules: meguanime.hostRules })
afterAll(() => fetcher.close())

it('MeguAnimes: Frieren ep 1 → a vault playlist that answers, with English subtitles', async () => {
  const source = meguanime.create(fetcher)
  expect((await source.lookup?.({ anilistId: 154587 }))?.id).toBe('154587')
  const { servers } = await source.getStreams('154587/1')
  const st = servers[0]!.streams[0]!
  const res = await fetcher.request(st.url, { headers: st.headers })
  expect(res.status).toBe(200)
  expect(await res.body.text()).toMatch(/^#EXTM3U/)
  expect(servers[0]!.subtitles.some((s) => s.lang === 'en' && s.default)).toBe(true)
})
