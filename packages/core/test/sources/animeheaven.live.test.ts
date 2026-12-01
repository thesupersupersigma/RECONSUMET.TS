import { afterAll, expect, it } from 'vitest'
import { createFetcher } from '../../src/fetch/index.ts'
import { animeheaven } from '../../src/sources/animeheaven/index.ts'

const fetcher = createFetcher({ rules: animeheaven.hostRules })
afterAll(() => fetcher.close())

it('Frieren ep 1 → an MP4 that answers range requests', async () => {
  const source = animeheaven.create(fetcher)
  expect((await source.health()).ok).toBe(true)
  const show = (await source.search('Sousou no Frieren')).find((r) => r.episodes === 28)
  const { servers } = await source.getStreams(source.episodeId(show!.id, 1))
  const st = servers[0]!.streams[0]!
  const res = await fetcher.request(st.url, { headers: { ...st.headers, range: 'bytes=0-63' } })
  expect(res.status).toBe(206)
  expect(new TextDecoder().decode((await res.body.bytes()).slice(4, 8))).toBe('ftyp')
  expect(Number(res.headers.get('content-range')?.split('/')[1])).toBeGreaterThan(50_000_000)
})
