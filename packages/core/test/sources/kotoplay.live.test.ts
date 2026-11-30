import { afterAll, expect, it } from 'vitest'
import { createFetcher } from '../../src/fetch/index.ts'
import { kotoplay } from '../../src/sources/kotoplay/index.ts'

const fetcher = createFetcher({ rules: kotoplay.hostRules })
afterAll(() => fetcher.close())

it('KotoPlay: search finds Frieren by AniList id, episode 1 sub has a master that answers', async () => {
  const src = kotoplay.create(fetcher)
  const hit = (await src.search('Sousou no Frieren')).find((r) => r.anilistId === 154587)
  expect(hit).toBeDefined()
  const { servers } = await src.getStreams(src.episodeId(hit!.id, 1))
  expect(servers.length).toBeGreaterThan(0)
  for (const { streams } of servers) {
    const res = await fetcher.request(streams[0]!.url, { headers: streams[0]!.headers })
    expect(res.status).toBe(200)
    expect(await res.body.text()).toMatch(/^#EXTM3U/)
  }
})
