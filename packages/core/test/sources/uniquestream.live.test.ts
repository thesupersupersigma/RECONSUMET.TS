import { afterAll, expect, it } from 'vitest'
import { keyHeaders, unwrapKey } from '../../src/extractors/uniquestream.ts'
import { createFetcher } from '../../src/fetch/index.ts'
import { uniquestream } from '../../src/sources/uniquestream/index.ts'

const fetcher = createFetcher({ rules: uniquestream.hostRules })
afterAll(() => fetcher.close())

it('AnimeStream: Frieren ep 1 → an HLS master whose wrapped key unwraps, with English subtitles', async () => {
  const source = uniquestream.create(fetcher)
  expect((await source.health()).ok).toBe(true)
  const s1 = (await source.search("Frieren: Beyond Journey's End")).find((r) => r.episodes === 28)
  expect(s1?.id).toBe('z5T4zQKO.xo1VaaSy')
  const { servers } = await source.getStreams(source.episodeId(s1!.id, 1))
  const st = servers[0]!.streams[0]!
  const text = async (url: string, headers = st.headers) => {
    const res = await fetcher.request(url, { headers })
    expect(res.status).toBe(200)
    return res.body.text()
  }
  const master = await text(st.url)
  const variant = new URL(master.match(/^[^#\s].*$/m)![0], st.url).href
  const key = new URL((await text(variant)).match(/URI="([^"]+)"/)![1]!, variant).href
  expect(unwrapKey(await text(key, keyHeaders(st.keyMediaId!)), st.keyMediaId!)).toHaveLength(16)
  expect(servers[0]?.subtitles.some((s) => s.lang === 'en' && s.default)).toBe(true)
})
