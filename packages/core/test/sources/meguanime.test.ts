import { describe, expect, it } from 'vitest'
import { createMeguAnime, parseManifest, parseSubs } from '../../src/sources/meguanime/index.ts'
import { type FakeReply, fakeFetcher, fixture } from '../helpers.ts'

const manifest = await fixture('sources/meguanime/__fixtures__/manifest.json')
const subs = await fixture('sources/meguanime/__fixtures__/subs.json')

function setup(routes: Record<string, FakeReply> = {}) {
  const { fetcher, calls } = fakeFetcher(
    (u) => routes[u.pathname] ?? (u.pathname === '/api/vault-manifest' ? { body: manifest } : undefined),
  )
  return { source: createMeguAnime(fetcher), calls }
}

describe('MeguAnimes', () => {
  it('looks shows up by AniList id and fetches the manifest once', async () => {
    const { source, calls } = setup()
    const found = await Promise.all([154587, 20, 21519].map((anilistId) => source.lookup?.({ anilistId })))
    expect(found[0]).toMatchObject({ id: '154587', anilistId: 154587, episodes: 28 })
    expect(found[1]).toBeNull()
    expect(found[2]).toMatchObject({ id: '21519', episodes: 1 })
    expect(await source.search('frieren')).toEqual([])
    expect(calls).toHaveLength(1)
  })

  it('lists episodes with sub and dub as the manifest has them', async () => {
    const { source } = setup()
    const op = await source.getShow('21')
    expect(op.episodes.map((e) => e.number)).toEqual([10, 492, 1167, 1168, 1169, 1179, 1180])
    expect(op.episodes[0]).toEqual({ number: 10, id: source.episodeId('21', 10), sub: true, dub: false })
    expect(op.episodes[1]).toMatchObject({ sub: true, dub: true })
    expect((await source.getShow('2006')).episodes).toEqual([{ number: 1, id: '2006/1', sub: false, dub: true }])
    await expect(source.getShow('20')).rejects.toThrow(/^meguanime: show "20" is not in the vault/)
  })

  it('streams sub and dub from their own folders, with soft subtitles', async () => {
    const { source } = setup({
      '/lib/154587/sub/1/subs.json': { body: subs },
      '/lib/154587/dub/1/subs.json': { body: '[{"code":"en","label":"English","file":"en.vtt","default":true}]' },
    })
    const sub = await source.getStreams('154587/1')
    expect(sub.servers).toHaveLength(1)
    expect(sub.servers[0]?.streams).toEqual([
      { url: 'https://lib.meguanime.com/lib/154587/sub/1/index.m3u8', type: 'hls', quality: 'auto', headers: {} },
    ])
    const tracks = sub.servers[0]?.subtitles ?? []
    expect(tracks).toHaveLength(20)
    expect(tracks.filter((t) => t.default)).toEqual([
      {
        lang: 'en',
        label: 'English',
        url: 'https://lib.meguanime.com/lib/154587/sub/1/en.vtt',
        format: 'vtt',
        default: true,
      },
    ])
    expect(tracks.find((t) => t.label === 'Portuguese (BR)')?.lang).toBe('pt')

    const dub = await source.getStreams('154587/1', { audio: 'dub' })
    expect(dub.servers[0]?.streams[0]?.url).toBe('https://lib.meguanime.com/lib/154587/dub/1/index.m3u8')
    expect(dub.servers[0]?.subtitles).toHaveLength(1)
  })

  it('a 404 subs.json means hardsub; any other failure is an error', async () => {
    const { source } = setup({ '/lib/1735/sub/1/subs.json': { status: 502, body: '' } })
    expect((await source.getStreams('21519/1')).servers[0]?.subtitles).toEqual([])
    await expect(source.getStreams('1735/1')).rejects.toThrow('meguanime: subs.json HTTP 502')
  })

  it('refuses episodes the vault does not have, without a request for them', async () => {
    const { source, calls } = setup()
    await expect(source.getStreams('nope')).rejects.toThrow(/^meguanime: bad episode id/)
    await expect(source.getStreams('21/1')).rejects.toThrow(/^meguanime: no sub of 21\/1/)
    await expect(source.getStreams('130003/1', { audio: 'dub' })).rejects.toThrow(/^meguanime: no dub/)
    expect(calls).toHaveLength(1)
  })

  it('does not cache a failed manifest', async () => {
    let down = true
    const { fetcher } = fakeFetcher(() => (down ? { status: 503, body: '' } : { body: manifest }))
    const source = createMeguAnime(fetcher)
    await expect(source.lookup?.({ anilistId: 21 })).rejects.toThrow('meguanime: vault manifest HTTP 503')
    down = false
    expect(await source.lookup?.({ anilistId: 21 })).toMatchObject({ id: '21' })
  })

  it('rejects changed layouts and odd entries', () => {
    expect(() => parseManifest('<html>')).toThrow(/^meguanime: .*not JSON/)
    expect(() => parseManifest('{"error":"x"}')).toThrow(/^meguanime: .*lists nothing/)
    expect(() => parseSubs('{}', 'b')).toThrow(/^meguanime: /)
    const two = '[{"code":"de","file":"a.vtt","default":true},{"code":"en","label":"E","file":"b.ass","default":true}]'
    expect(parseSubs(two, 'b').map((s) => [s.lang, s.label, s.format, s.default])).toEqual([
      ['de', 'de', 'vtt', false],
      ['en', 'E', 'ass', true],
    ])
    expect(parseSubs('[{"file":"../x.vtt"},{"file":"x.bin"},null]', 'b')).toEqual([])
  })
})
