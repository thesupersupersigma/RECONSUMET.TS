import { afterAll, expect, it } from 'vitest'
import { createFetcher } from '../../src/fetch/index.ts'
import { animegg } from '../../src/sources/animegg/index.ts'

const fetcher = createFetcher({ rules: animegg.hostRules })
afterAll(() => fetcher.close())

it('AnimeGG: search finds Frieren, episode 1 sub answers with its headers', async () => {
  const src = animegg.create(fetcher)
  const hit = (await src.search('Sousou no Frieren')).find((r) => r.title === 'Sousou no Frieren')
  expect(hit?.id).toBe('sousou-no-frieren')
  const { servers } = await src.getStreams(src.episodeId('sousou-no-frieren', 1))
  const stream = servers[0]!.streams[0]!
  const res = await fetcher.request(stream.url, { headers: { ...stream.headers, range: 'bytes=0-999' } })
  expect(res.status).toBe(206)
  await res.body.cancel()
}, 60_000)
