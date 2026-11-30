import { afterAll, expect, it } from 'vitest'
import { createFetcher } from '../../src/fetch/index.ts'
import { animotvslash } from '../../src/sources/animotvslash/index.ts'

const fetcher = createFetcher({ rules: animotvslash.hostRules })
afterAll(() => fetcher.close())

it('Animotvslash: search finds Frieren S2 by AniList id (S1 has no own files), episode 6 sub answers', async () => {
  const src = animotvslash.create(fetcher)
  const hits = await src.search("Frieren: Beyond Journey's End")
  expect(hits.some((r) => r.anilistId === 154587)).toBe(true)
  const s2 = hits.find((r) => r.anilistId === 182255)
  expect(s2).toBeDefined()
  const { servers } = await src.getStreams(src.episodeId(s2!.id, 6))
  expect(servers.length).toBeGreaterThan(0)
  for (const { streams } of servers) {
    const res = await fetcher.request(streams[0]!.url, { headers: { ...streams[0]!.headers, range: 'bytes=0-999' } })
    expect([200, 206]).toContain(res.status)
    await res.body.cancel()
  }
}, 60_000)
