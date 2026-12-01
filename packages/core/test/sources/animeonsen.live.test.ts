import { afterAll, expect, it } from 'vitest'
import { createFetcher } from '../../src/fetch/index.ts'
import { animeonsen } from '../../src/sources/animeonsen/index.ts'

const fetcher = createFetcher({ rules: animeonsen.hostRules })
afterAll(() => fetcher.close())

it('AnimeOnsen: Frieren ep 1 → DASH manifest and ASS subtitles', async () => {
  const source = animeonsen.create(fetcher)
  expect((await source.health()).ok).toBe(true)
  expect(await source.lookup?.({ anilistId: 154587, malId: 52991 })).toBeNull()
  const [hit] = await source.search('Sousou no Frieren')
  expect(hit).toMatchObject({ title: 'Sousou no Frieren', episodes: 28, anilistId: 154587 })
  const { servers } = await source.getStreams(source.episodeId(hit!.id, 1))
  const { url, headers } = servers[0]!.streams[0]!
  const mpd = await fetcher.request(url, { headers })
  expect(mpd.status).toBe(200)
  expect(await mpd.body.text()).toContain('<SegmentTimeline>')
  const sub = servers[0]!.subtitles[0]!
  expect(sub).toMatchObject({ lang: 'en', default: true })
  const ass = await fetcher.request(sub.url, { headers })
  expect(await ass.body.text()).toContain('[Script Info]')
})
