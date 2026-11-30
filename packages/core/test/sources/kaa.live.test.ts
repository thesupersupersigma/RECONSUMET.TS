import { afterAll, expect, it } from 'vitest'
import { createFetcher } from '../../src/fetch/index.ts'
import { kaa } from '../../src/sources/kaa/index.ts'

const fetcher = createFetcher({ rules: kaa.hostRules })
afterAll(() => fetcher.close())

it('KickAssAnime: Frieren ep 1 → HLS master with Japanese and English audio, English subtitles', async () => {
  const source = kaa.create(fetcher)
  expect((await source.health()).ok).toBe(true)
  const hit = (await source.search('Sousou no Frieren')).find((r) => r.title === 'Sousou no Frieren')
  expect(hit).toMatchObject({ type: 'TV', year: 2023, episodes: 28 })
  for (const audio of ['sub', 'dub'] as const) {
    const { servers } = await source.getStreams(source.episodeId(hit!.id, 1), { audio })
    const st = servers[0]!.streams[0]!
    const res = await fetcher.request(st.url, { headers: st.headers })
    expect(res.status).toBe(200)
    expect(await res.body.text()).toContain(`LANGUAGE="${audio === 'dub' ? 'eng' : 'jpn'}"`)
    expect(servers[0]!.subtitles.some((s) => s.lang === 'en' && s.default)).toBe(true)
  }
})
