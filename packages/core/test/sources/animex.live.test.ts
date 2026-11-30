import { afterAll, expect, it } from 'vitest'
import { createFetcher } from '../../src/fetch/index.ts'
import { animex } from '../../src/sources/animex/index.ts'

const fetcher = createFetcher({ rules: animex.hostRules })
afterAll(() => fetcher.close())

it('AnimeX: Frieren ep 1 → a Vidcloud master with both audios that answers with the stream headers', async () => {
  const source = animex.create(fetcher)
  expect((await source.health()).ok).toBe(true)
  expect(await source.lookup?.({ anilistId: 154587 })).toMatchObject({ id: '154587', episodes: 28 })
  const { servers } = await source.getStreams(source.episodeId('154587', 1))
  const st = servers[0]!.streams[0]!
  const res = await fetcher.request(st.url, { headers: st.headers })
  expect(res.status).toBe(200)
  const master = await res.body.text()
  expect(master).toContain('#EXTM3U')
  expect(master).toContain(`LANGUAGE="${st.audioLang}"`)
  expect(servers[0]?.subtitles.some((s) => s.lang === 'en' && s.default)).toBe(true)
})
