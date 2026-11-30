import { afterAll, expect, it } from 'vitest'
import { createFetcher } from '../../src/fetch/index.ts'
import { anipm } from '../../src/sources/anipm/index.ts'

const fetcher = createFetcher({ rules: anipm.hostRules })
afterAll(() => fetcher.close())

it('ani.pm: Frieren ep 1 → both servers have a master that answers, with English subtitles', async () => {
  const source = anipm.create(fetcher)
  expect(await source.lookup?.({ anilistId: 154587 })).toMatchObject({ id: '154587' })
  const { servers } = await source.getStreams(source.episodeId('154587', 1))
  expect(servers.map((s) => s.upstream)).toEqual(['anipm-beta', 'anipm'])
  for (const { streams, subtitles } of servers) {
    const st = streams[0]!
    const res = await fetcher.request(st.url, { headers: st.headers })
    expect(res.status).toBe(200)
    expect(await res.body.text()).toMatch(/^#EXTM3U/)
    expect(subtitles.some((s) => s.lang === 'en' && s.default)).toBe(true)
  }
})
