import { afterAll, expect, it } from 'vitest'
import { createFetcher } from '../../src/fetch/index.ts'
import { animenosub } from '../../src/sources/animenosub/index.ts'

const fetcher = createFetcher({ rules: animenosub.hostRules })
afterAll(() => fetcher.close())

it('AnimeNoSub: search finds Frieren, its first sub and dub episodes are HLS masters of different files', async () => {
  const src = animenosub.create(fetcher)
  const hit = (await src.search('Sousou no Frieren')).find((r) => r.episodes === 28 && r.year === 2023)
  expect(hit).toMatchObject({ type: 'TV', title: expect.stringContaining('Frieren') })
  const urls: string[] = []
  for (const audio of ['sub', 'dub'] as const) {
    const { servers } = await src.getStreams(src.episodeId(hit!.id, 1), { audio })
    const stream = servers[0]!.streams[0]!
    const res = await fetcher.request(stream.url, { headers: stream.headers })
    expect(res.status).toBe(200)
    expect(await res.body.text()).toMatch(/^#EXTM3U/)
    urls.push(new URL(stream.url).pathname)
  }
  expect(urls[0]).not.toBe(urls[1])
}, 60_000)
