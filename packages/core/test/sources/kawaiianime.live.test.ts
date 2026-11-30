import { afterAll, expect, it } from 'vitest'
import { createFetcher } from '../../src/fetch/index.ts'
import { kawaiianime } from '../../src/sources/kawaiianime/index.ts'

const fetcher = createFetcher({ rules: kawaiianime.hostRules })
afterAll(() => fetcher.close())

it('Kawaii Anime: Frieren ep 1 → an MP4 that answers a range request, with English subtitles', async () => {
  const source = kawaiianime.create(fetcher)
  expect((await source.health()).ok).toBe(true)
  const show = await source.lookup?.({ anilistId: 154587 })
  expect(show).toMatchObject({ id: '154587', episodes: 28 })
  const { servers } = await source.getStreams(source.episodeId('154587', 1))
  const st = servers[0]!.streams[0]!
  const res = await fetcher.request(st.url, { headers: { ...st.headers, range: 'bytes=0-99' } })
  expect(res.status).toBe(206)
  expect(Buffer.from(await res.body.bytes()).toString('latin1')).toContain('ftyp')
  expect(servers[0]?.subtitles.some((s) => s.lang === 'en' && s.default)).toBe(true)
})
