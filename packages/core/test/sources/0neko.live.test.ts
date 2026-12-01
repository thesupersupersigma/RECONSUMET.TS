import { afterAll, expect, it } from 'vitest'
import { createFetcher } from '../../src/fetch/index.ts'
import { neko0 } from '../../src/sources/0neko/index.ts'

const fetcher = createFetcher({ rules: neko0.hostRules })
afterAll(() => fetcher.close())

it('0neko: Frieren ep 1 → a playlist whose first segment is MPEG-TS, ASS subtitles, links that outlive the relay', async () => {
  const source = neko0.create(fetcher)
  expect((await source.health()).ok).toBe(true)
  expect(await source.lookup?.({ anilistId: 154587 })).toMatchObject({ id: '154587', episodes: 28 })
  expect(await source.lookup?.({ anilistId: 21 })).toBeNull()
  const { servers } = await source.getStreams(source.episodeId('154587', 1))
  const st = servers[0]!.streams[0]!
  const text = async (url: string) => {
    const res = await fetcher.request(url, { headers: st.headers })
    expect(res.status).toBe(200)
    return res.body.text()
  }
  const first = (list: string) => list.split('\n').find((l) => l && !l.startsWith('#')) as string
  const variant = new URL(first(await text(st.url)), st.url).href
  const segment = first(await text(variant))
  // Discord's `ex` is the expiry; relay child links live 6 h
  expect(Number.parseInt(new URL(segment).searchParams.get('ex') ?? '', 16) * 1000 - Date.now()).toBeGreaterThan(
    5.9 * 3_600_000,
  )
  const res = await fetcher.request(segment, { headers: { ...st.headers, range: 'bytes=0-188' } })
  expect(res.status).toBe(206)
  const bytes = await res.body.bytes()
  expect([bytes[0], bytes[188]]).toEqual([0x47, 0x47])
  const english = servers[0]?.subtitles.find((s) => s.default)
  expect(english).toMatchObject({ lang: 'en', format: 'ass' })
  expect(await text(english!.url)).toContain('[Script Info]')
})
