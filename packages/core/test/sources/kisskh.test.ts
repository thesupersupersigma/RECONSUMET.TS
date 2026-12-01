import { describe, expect, it } from 'vitest'
import {
  createKissKH,
  kkey,
  parseSubtitles,
  playlist,
  type Row,
  relevant,
  titlesOf,
} from '../../src/sources/kisskh/index.ts'
import { fakeFetcher, fixture } from '../helpers.ts'

const FX = 'sources/kisskh/__fixtures__'
const CDN = 'https://tmp.cdnvideo11.shop/tmp/Bleach-Ep1/index.m3u8?v=1'
const GOGO = 'https://hls10.cdnvideo11.shop/hls10/0123456789abcdef0123456789abcdef/ep.1.1709246213.m3u8'
const SUB = 'https://sub.cdnvideo11.shop/auto-upload/13491/1/0123456789abcdef0123456789abcdef'
const subs = [
  { src: `${SUB}.id.srt`, label: 'Indonesia', land: 'id', default: false },
  { src: `${SUB}.en.srt`, label: 'English', land: 'en', default: true },
  { src: 'https://sub.cdnvideo11.shop/mau/d-p-/Other.Release.srt', label: 'English', land: 'en', default: false },
  { src: 'https://sub.cdnvideo11.shop/English-EP1.srt.txt1', label: 'English', land: 'en', default: false },
]

async function site(video: unknown = { Video: CDN, ThirdParty: null, Type: 1 }, tracks: unknown = subs) {
  const search = await fixture(`${FX}/search.json`)
  const dramas = JSON.parse(await fixture(`${FX}/dramas.json`))
  return fakeFetcher((u) => {
    const id = u.pathname.split('/').at(-1) ?? ''
    if (u.pathname === '/api/DramaList/Search') return { body: search }
    if (u.pathname.startsWith('/api/DramaList/Drama/')) {
      return dramas[id]
        ? { body: JSON.stringify(dramas[id]) }
        : { status: 400, body: '{"message":"Legal Issues!","domain":"kisskh.co"}' }
    }
    if (u.pathname.startsWith('/api/DramaList/Episode/')) return { body: JSON.stringify(video) }
    if (u.pathname.startsWith('/api/Sub/')) return tracks ? { body: JSON.stringify(tracks) } : { status: 451, body: '' }
  })
}

describe('KissKH', () => {
  it('kkey: the same keys as the site (both accepted live)', () => {
    expect(kkey(220407, 'video')).toBe(
      '32F5DC67487FA9E54D282AEA3373B23CAC805D6867BE581F98D556708315075C3501D17096D93BD70AAD74C169E8AD20F2D9EF19B1CFF1DFC65FF4C2A75C59C6E1563F11CAD12DBB0ED793CFA13776D18CCE802D6245E5BDA2247651D589429E3369772881AD36055A70CD670EFC1A1364C73E772A1057076BB35A22B14D519A',
    )
    expect(kkey(220407, 'sub')).toBe(
      '7AC1093BEDB34752644A162E798C74A11B4923D620BB730969EF4833D3DDA72637A9A00D7C04DB15817D6F50D4D5CCA0309A6613CA99BF1FE048845D08A9F86A23DC10555EA9A243691304C2068E0EF1ABF7AA9711B7FE03941C63ECD2D3CDD915DF12FEDBFEB057BB84324285D1CF543D04CDF2D35C1CD3E3CF100B056FF286',
    )
  })

  it('titlesOf: both halves, whatever separates them; never the bare franchise name of a longer title', () => {
    expect(titlesOf('Dandadan - Dan Da Dan')).toEqual(['Dandadan - Dan Da Dan', 'Dandadan', 'Dan Da Dan'])
    const bleach = titlesOf('Bleach: Sennen Kessen-hen - Soukoku-tan - Bleach: Thousand-Year Blood War Arc Part 3')
    expect(bleach).toContain('Bleach: Sennen Kessen-hen - Soukoku-tan')
    expect(bleach).toContain('Bleach: Thousand-Year Blood War Arc Part 3')
    expect(bleach).not.toContain('Bleach: Sennen Kessen-hen')
    expect(titlesOf('Jujutsu Kaisen (TV)')).toEqual(['Jujutsu Kaisen'])
    expect(titlesOf('Though I Am Inept - \r\nFutsutsuka')).toContain('Futsutsuka')
  })

  it('relevant: only rows called what the query says; no dubs, sequels or empty entries', async () => {
    const rows: Row[] = JSON.parse(await fixture(`${FX}/search.json`))
    const ids = (q: string) => relevant(rows, q).map((r) => r.id)
    expect(ids('Fruits Basket')).toEqual([1391, 2085])
    expect(ids('Fruits Basket 2nd Season')).toEqual([1392])
    expect(ids('NARUTO')).toEqual([1263])
    expect(ids('Trigun Stargaze')).toEqual([])
    expect(ids('BLEACH')).toEqual([2247])
  })

  it('search: years from the title, the list of known years or the show; hidden shows left out', async () => {
    const { fetcher, calls } = await site()
    const src = createKissKH(fetcher)
    expect((await src.search('Fruits Basket')).map((r) => [r.id, r.type, r.year, r.episodes])).toEqual([
      ['1391', 'TV', 2019, 25],
      ['2085', 'TV', undefined, 26],
    ])
    expect(calls.map((c) => c.url)).toEqual(['https://kisskh.co/api/DramaList/Search?q=Fruits%20Basket&type=3'])
    expect((await src.search('Naruto'))[0]?.year).toBe(2002)
    const [r] = await src.search('Bleach: Sennen Kessen-hen - Soukoku-tan')
    expect(r).toMatchObject({ id: '9622', year: 2024, episodes: 14 })
    const tybw = await src.search('Bleach: Sennen Kessen-hen') // 6090 answers 400
    expect(tybw.map((r) => [r.id, r.year])).toEqual([['13491', 2026]])
  })

  it('getShow: episodes in order, episode 0 kept; dramas and hidden shows refused', async () => {
    const src = createKissKH((await site()).fetcher)
    const { episodes } = await src.getShow('7329')
    expect(episodes.map((e) => e.number)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 7.5, 8, 9, 10, 11])
    expect(episodes[1]).toEqual({ number: 1, id: src.episodeId('7329', 1), sub: true, dub: false })
    await expect(src.getShow('7567')).rejects.toThrow('kisskh: no show 7567')
    await expect(src.getShow('8262')).rejects.toThrow('kisskh: no show 8262')
    await expect(src.getShow('../x')).rejects.toThrow('kisskh: no show')
  })

  it('getStreams: an own encode with its own subtitles', async () => {
    const { fetcher, calls } = await site()
    const { servers } = await createKissKH(fetcher).getStreams('13491/1')
    expect(servers).toEqual([
      {
        name: 'KissKH',
        upstream: 'kisskh',
        streams: [{ url: CDN, type: 'hls', quality: '720p', headers: { referer: 'https://kisskh.co/' } }],
        subtitles: [
          { lang: 'id', label: 'Indonesia', url: `${SUB}.id.srt`, format: 'srt', default: false },
          { lang: 'en', label: 'English', url: `${SUB}.en.srt`, format: 'srt', default: true },
        ],
      },
    ])
    expect(calls[1]?.url).toContain(`/Episode/220407.png?err=false&ts=null&time=null&kkey=${kkey(220407, 'video')}`)
    expect(calls[2]?.url).toContain(`/Sub/220407?kkey=${kkey(220407, 'sub')}`)
  })

  it('getStreams: burnt-in subtitles need no files', async () => {
    const hard = await site()
    expect((await createKissKH(hard.fetcher).getStreams('13491/10')).servers[0]?.subtitles).toEqual([])
    const gogo = await site({ Video: GOGO, Type: 1 })
    expect((await createKissKH(gogo.fetcher).getStreams('13491/1')).servers[0]?.subtitles).toEqual([])
    expect([...hard.calls, ...gogo.calls].some((c) => c.url.includes('/api/Sub/'))).toBe(false)
  })

  it('getStreams: errors', async () => {
    const get = async (id: string, video?: unknown, tracks?: unknown, audio?: 'dub') =>
      createKissKH((await site(video, tracks)).fetcher).getStreams(id, { audio })
    await expect(get('13491')).rejects.toThrow('kisskh: bad episode id')
    await expect(get('13491/99')).rejects.toThrow('kisskh: no sub for')
    await expect(get('13491/1', undefined, undefined, 'dub')).rejects.toThrow('kisskh: no dub for')
    await expect(get('13491/1', undefined, null)).rejects.toThrow('kisskh: no usable subtitles')
    await expect(get('13491/1', undefined, subs.slice(2))).rejects.toThrow('kisskh: no usable subtitles')
    await expect(get('13491/1', { Video: 'https://example.com/a.mp4', Type: 0 })).rejects.toThrow('kisskh: no video')
    await expect(get('13491/1', { Video: '', ThirdParty: 'https://awish.pro/e/a', Type: 2 })).rejects.toThrow(
      'no video',
    )
  })

  it('playlist and parseSubtitles: own hosts only', () => {
    expect(playlist('https://hls22.cdnvideo11.shop/master/abc.m3u8')).not.toBeNull()
    expect(playlist('https://cdnvideo11.shop.example.com/a.m3u8')).toBeNull()
    expect(playlist('http://tmp.cdnvideo11.shop/a.m3u8')).toBeNull()
    expect(parseSubtitles(subs, '13491', 2)).toEqual([])
    expect(() => parseSubtitles({ message: 'x' }, '13491', 1)).toThrow('kisskh: no subtitle list')
  })
})
