import { gzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { createMiruro, decodeBody, parseSubtitles } from '../../src/sources/miruro/index.ts'
import { fakeFetcher, fixture } from '../helpers.ts'

const SHOW = 'V2KiTewCd4PssRSpSBrHFmrFWYdhKIp2'
const FRIEREN = 'wHWR9m4VQ8GLW4GP9_ZTblQXn9f0phB8'
const load = (name: string) => fixture(`sources/miruro/__fixtures__/${name}.json`)
const encode = (json: string) =>
  Uint8Array.from(gzipSync(json)).map((b, i) => b ^ 'miruro/catalog'.charCodeAt(i % 'miruro/catalog'.length))

const MUXED = '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1,RESOLUTION=1920x1080\nv.m3u8\n'
const MULTI = `#EXTM3U
#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio",NAME="Japanese",LANGUAGE="ja",DEFAULT=YES,URI="a.m3u8"
#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio",NAME="English",LANGUAGE="en",DEFAULT=NO,URI="b.m3u8"
#EXT-X-STREAM-INF:BANDWIDTH=1,AUDIO="audio"
v.m3u8
`

/** The API serves the play fixture; `master` answers for the video hosts. */
async function source(master: (host: string) => string | undefined) {
  const play = await load('play')
  const { fetcher, calls } = fakeFetcher((u) => {
    if (u.hostname === 'www.miruro.cx') return { body: encode(play) }
    const body = master(u.hostname)
    return body ? { body } : undefined
  })
  return { miruro: createMiruro(fetcher), calls }
}

describe('Miruro', () => {
  it('decodes a real API body', () => {
    const body = 'cuJ6dXJvL2Nhd8o6JS5BICbH+OH6Mqs/zETmKENEWLtdPZ2pSrmovT6tJUX8ur9AZTbTPiqgRinAbHJKFRCiTGF0YQ=='
    expect(decodeBody(Buffer.from(body, 'base64'))).toEqual({ data: [], next_cursor: null, has_more: false })
  })

  it('search: AniList ids from the site, nothing unaired, nothing adult', async () => {
    const json = JSON.parse(await load('search'))
    json.data.find((a: { external_ids: { anilist: string[] } }) => a.external_ids.anilist[0] === '182255').is_adult =
      true
    const { fetcher, calls } = fakeFetcher(() => ({ body: encode(JSON.stringify(json)) }))
    const r = await createMiruro(fetcher).search('frieren & co')
    expect(calls[0]?.url).toBe('https://www.miruro.cx/api/v1/anime?q=frieren%20%26%20co&limit=15')
    expect(r[0]).toMatchObject({
      id: FRIEREN,
      title: 'Sousou no Frieren',
      type: 'TV',
      year: 2023,
      episodes: 28,
      anilistId: 154587,
    })
    expect(r.some((x) => x.title === 'Sousou no Frieren 2nd Season')).toBe(false) // marked adult above
    expect(r.some((x) => x.title === 'Sousou no Frieren 3rd Season')).toBe(false) // not yet released
  })

  it('lookup: exact AniList id or null', async () => {
    const list = await load('search')
    const { fetcher, calls } = fakeFetcher((u) => ({
      body: encode(u.searchParams.get('anilist_id_in') === '154587' ? list : '{"data":[]}'),
    }))
    const miruro = createMiruro(fetcher)
    expect((await miruro.lookup?.({ anilistId: 154587 }))?.id).toBe(FRIEREN)
    expect(calls[0]?.url).toBe('https://www.miruro.cx/api/v1/anime?anilist_id_in=154587&limit=100')
    expect(await miruro.lookup?.({ anilistId: 1 })).toBeNull()
  })

  it('getShow: aired episodes only, without the specials numbered from 20001', async () => {
    const [show, episodes] = await Promise.all([load('show'), load('episodes')])
    const { fetcher } = fakeFetcher((u) => ({ body: encode(u.pathname.endsWith('/episodes') ? episodes : show) }))
    const miruro = createMiruro(fetcher)
    const s = await miruro.getShow(SHOW)
    expect(s).toMatchObject({
      id: SHOW,
      anilistId: 185756,
      title: 'Tensei Kizoku, Kantei Skill de Nariagaru 3rd Season',
    })
    expect(s.episodes.map((e) => e.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(s.episodes[0]).toMatchObject({ id: miruro.episodeId(SHOW, 1), title: 'Headman' })
    await expect(miruro.getShow('../x')).rejects.toThrow(/^miruro: bad show id/)
  })

  it('getStreams sub: icarus only, soft subs before hardsub, audio picked from the master', async () => {
    const { miruro, calls } = await source(() => MULTI)
    const { servers } = await miruro.getStreams(`${FRIEREN}/1`)
    expect(servers.map((s) => s.name)).toEqual([
      ...['Icarus', 'Cloudflare', 'Vault 7', 'Vault 6'],
      ...['Icarus (hardsub)', 'Cloudflare (hardsub)', 'Vault 7 (hardsub)', 'Vault 6 (hardsub)'],
    ])
    expect(servers.every((s) => s.upstream === 'miruro' && s.streams[0]?.audioLang === 'ja')).toBe(true)
    expect(servers[3]?.streams[0]).toMatchObject({
      type: 'hls',
      url: expect.stringMatching(/^https:\/\/vault-6\.keeply\.top\/m\//),
      headers: { origin: 'https://ultracloud.cc', referer: 'https://ultracloud.cc/' },
    })
    expect(servers[0]?.intro).toEqual({ start: 0, end: 90.007 })
    expect(servers[4]?.intro).toBeUndefined()
    expect(servers[4]?.subtitles).toEqual([])
    // one playlist request per track, at a vault, with the stream's headers
    const masters = calls.filter((c) => !c.url.includes('miruro.cx'))
    expect(masters.map((c) => new URL(c.url).hostname)).toEqual(['vault-6.keeply.top', 'vault-6.keeply.top'])
    expect(masters[0]?.options.headers?.origin).toBe('https://ultracloud.cc')
  })

  it('subtitles: real format from the file name, from the server the stream is on, one default', async () => {
    const { miruro } = await source(() => MULTI)
    const vault = (await miruro.getStreams(`${FRIEREN}/1`)).servers[3]
    expect(vault?.subtitles.map((s) => [s.lang, s.format, s.default])).toEqual([
      ['zh', 'srt', false],
      ['fr', 'ass', false],
      ['en', 'srt', true],
      ['en', 'ass', false],
    ])
    expect(vault?.subtitles.every((s) => s.url.startsWith('https://vault-6.keeply.top/a/'))).toBe(true)

    const file = (n: number) => `https://a.example/a/${n}0.jpeg`
    const subs = [
      { label: 'English (Forced)', file: file(3), default: false },
      { label: 'Middle English (Honorifics)', file: file(5), default: true },
      { label: 'Tieng Viet', file: file(4), default: true },
      { label: 'Unknown file type', file: file(9), default: false },
    ]
    expect(parseSubtitles(subs, 'https://b.example/m/x.m3u8')).toEqual([
      { lang: 'en', label: 'English (Forced)', url: 'https://b.example/a/30.jpeg', format: 'ass', default: false },
      {
        lang: 'en',
        label: 'Middle English (Honorifics)',
        url: 'https://b.example/a/50.jpeg',
        format: 'srt',
        default: true,
      },
      { lang: 'vi', label: 'Tieng Viet', url: 'https://b.example/a/40.jpeg', format: 'vtt', default: false },
    ])
  })

  it('getStreams dub: a muxed master needs no audio track, a multi-audio one must have English', async () => {
    const muxed = await (await source(() => MUXED)).miruro.getStreams(`${FRIEREN}/1`, { audio: 'dub' })
    expect(muxed.servers).toHaveLength(4)
    expect(muxed.servers[0]?.streams[0]?.audioLang).toBeUndefined()
    const multi = await (await source(() => MULTI)).miruro.getStreams(`${FRIEREN}/1`, { audio: 'dub' })
    expect(multi.servers[0]?.streams[0]?.audioLang).toBe('en')
    const { miruro } = await source(() => MULTI.replace('LANGUAGE="en"', 'LANGUAGE="de"'))
    await expect(miruro.getStreams(`${FRIEREN}/1`, { audio: 'dub' })).rejects.toThrow(/^miruro: .*no English audio/)
  })

  it('getStreams: a dead vault is skipped, dead everywhere and other providers only are errors', async () => {
    const { miruro } = await source((h) => (h === 'vault-6.keeply.top' ? undefined : MULTI))
    expect((await miruro.getStreams(`${FRIEREN}/1`)).servers).toHaveLength(8)
    await expect((await source(() => undefined)).miruro.getStreams(`${FRIEREN}/1`)).rejects.toThrow(
      /^miruro: no sub on its own storage .*ssub: no server answers/,
    )
    const play = JSON.parse(await load('play'))
    for (const t of play.tracks) t.providers = t.providers.filter((p: { provider: string }) => p.provider !== 'icarus')
    const others = createMiruro(fakeFetcher(() => ({ body: encode(JSON.stringify(play)) })).fetcher)
    await expect(others.getStreams(`${FRIEREN}/1`)).rejects.toThrow(/^miruro: no sub on its own storage/)
  })

  it('errors: bad id, HTTP status, changed encoding', async () => {
    const down = createMiruro(fakeFetcher(() => ({ status: 502, body: '<html>' })).fetcher)
    await expect(down.getStreams('nope')).rejects.toThrow(/^miruro: bad episode id/)
    await expect(down.getStreams(`${FRIEREN}/1`)).rejects.toThrow(/^miruro: HTTP 502/)
    const changed = createMiruro(fakeFetcher(() => ({ body: '{"data":[]}' })).fetcher)
    await expect(changed.search('x')).rejects.toThrow(/^miruro: unreadable reply/)
  })
})
