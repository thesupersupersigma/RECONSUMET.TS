// Live: Miruro finds Frieren by AniList id and its own storage serves a real playlist with English subtitles.
import { afterAll, expect, it } from 'vitest'
import { createFetcher } from '../../src/fetch/index.ts'
import { miruro } from '../../src/sources/miruro/index.ts'

const fetcher = createFetcher({ rules: miruro.hostRules })
afterAll(() => fetcher.close())

it('Miruro: Frieren ep 1 → HLS master and subtitles on its own storage', async () => {
  const source = miruro.create(fetcher)
  expect((await source.health()).ok).toBe(true)
  const show = await source.lookup?.({ anilistId: 154587, malId: 52991 })
  expect(show?.title).toBe('Sousou no Frieren')
  const { servers } = await source.getStreams(source.episodeId(show?.id ?? '', 1))
  const [server] = servers
  const st = server!.streams[0]!
  const res = await fetcher.request(st.url, { headers: st.headers })
  expect(res.status).toBe(200)
  expect(await res.body.text()).toMatch(/^#EXTM3U/)
  expect(server?.subtitles.some((s) => s.lang === 'en' && s.default)).toBe(true)
})
