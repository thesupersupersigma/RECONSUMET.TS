import { describe, expect, it } from 'vitest'
import { audioLangs, createKaa, parseEpisodes, parsePlayer, parseSearch } from '../../src/sources/kaa/index.ts'
import { fakeFetcher, fixture } from '../helpers.ts'

const S = 'frieren-beyond-journeys-end-season-2-7dcd'
const fx = (name: string) => fixture(`sources/kaa/__fixtures__/${name}`)

async function site() {
  const [search, show, ja, en, episode, vid, cat, masterVid, masterCat] = await Promise.all(
    [
      'search.json',
      'show.json',
      'episodes-ja-JP.json',
      'episodes-en-US.json',
      'episode.json',
      'player-vid.html',
      'player-cat.html',
      'master-vid.m3u8',
      'master-cat.m3u8',
    ].map(fx),
  )
  return fakeFetcher((u) => {
    if (u.pathname === '/api/fsearch') return { body: search! }
    if (u.pathname === `/api/show/${S}`) return { body: show! }
    if (u.pathname.endsWith('/episodes')) {
      const body = { 'ja-JP': ja, 'en-US': en }[u.searchParams.get('lang') ?? '']
      return { body: body ?? '{"current_page":0,"pages":[]}' }
    }
    if (u.pathname.includes('/episode/ep-2-')) return { body: '{"servers":[]}' }
    if (u.pathname.includes('/episode/ep-')) return { body: episode! }
    if (u.pathname === '/cat-player/player') {
      return { body: u.searchParams.get('source') === 'catstream' ? cat! : vid! }
    }
    if (u.hostname === 'hls.krussdomi.com') return { body: masterVid! }
    if (u.hostname === 'bl.krussdomi.com') return { body: masterCat! }
    return undefined
  })
}

describe('KickAssAnime', () => {
  it('search: types, titles, and real episode counts where the site says 0', async () => {
    const { fetcher, calls } = await site()
    const r = await createKaa(fetcher).search('SPY×FAMILY')
    expect(JSON.parse(String(calls[0]?.options.body))).toEqual({ query: 'SPY x FAMILY', page: 1 })
    expect(r.map((x) => [x.id, x.title, x.type, x.year, x.episodes])).toEqual([
      ['sousou-no-frieren-2d15', 'Sousou no Frieren', 'TV', 2023, 10],
      ['sousou-no-frieren-no-mahou-561b', 'Sousou no Frieren: ●● no Mahou', 'ONA', 2023, undefined], // no video
      [S, 'Sousou no Frieren 2nd Season', 'TV', 2026, 10],
    ])
    expect(r[2]?.altTitles).toEqual(["Frieren: Beyond Journey's End Season 2"])
    expect(r[2]).not.toHaveProperty('countFrom')
  })

  it('parseSearch: "(Uncensored)" twins, movies, adult and unaired entries', () => {
    const show = { title: 'A', year: 2020, type: 'tv', status: 'finished_airing', genres: [], episode_count: 12 }
    const r = parseSearch([
      { ...show, slug: 'a-1', locales: [] },
      { ...show, slug: 'a-2', title: 'A (Uncensored)', locales: ['ja-JP'], episode_count: null },
      { ...show, slug: 'm', title: 'M', type: 'movie', locales: ['ja-JP'], episode_count: 3 },
      { ...show, slug: 'h', title: 'H', genres: ['Hentai'], locales: ['ja-JP'] },
      { ...show, slug: 'now', title: 'Now', status: 'currently_airing', locales: ['ja-JP'], episode_count: 0 },
    ])
    expect(r.map((x) => [x.id, x.title, x.type, x.episodes, x.countFrom])).toEqual([
      ['a-2', 'A', 'TV', undefined, 'ja-JP'],
      ['m', 'M', 'MOVIE', 1, undefined],
      ['now', 'Now', 'TV', undefined, undefined],
    ])
  })

  it('parsePlayer: master, subtitles of both players', async () => {
    const vid = parsePlayer(await fx('player-vid.html'))
    expect(vid.master).toMatch(/^https:\/\/hls\.krussdomi\.com\/manifest\/[0-9a-f]{24}\/master\.m3u8$/)
    expect(vid.subtitles).toMatchObject([{ lang: 'en', label: 'English', format: 'vtt', default: true }])
    const cat = parsePlayer(await fx('player-cat.html'))
    expect(cat.master).toMatch(/^https:\/\/bl\.krussdomi\.com\/playlist\//)
    expect(cat.subtitles.map((s) => [s.lang, s.format, s.default])).toEqual([
      ['en', 'vtt', true],
      ['th', 'vtt', false],
      ['id', 'vtt', false],
    ])
    expect(cat.subtitles[0]?.url).toMatch(/^https:\/\/subbl\.krussdomi\.com\/[0-9a-f]{24}\/\w+\.srt$/)
    expect(() => parsePlayer('<html></html>')).toThrow(/layout changed/)
    expect(() => parsePlayer('<a props="{&quot;manifest&quot;:[0,&quot;https://evil.example/x.m3u8&quot;]}">')).toThrow(
      /unexpected manifest/,
    )
  })

  it('audioLangs: the audio group, or nothing when muxed', async () => {
    expect(audioLangs(await fx('master-vid.m3u8'))).toEqual(['eng', 'jpn'])
    expect(audioLangs('#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\nv.m3u8')).toEqual([])
  })

  it('parseEpisodes: a lone episode 0 is episode 1, half episodes stay, unlisted audio is false', () => {
    const none = { pages: [] }
    expect(parseEpisodes('m', { pages: [{ eps: ['0'] }] }, none)).toMatchObject([
      { number: 1, id: 'm/1', sub: undefined, dub: false },
    ])
    const r = parseEpisodes('s', { pages: [{ eps: ['0', 1] }, { eps: [1.5] }] }, { pages: [{ eps: [1, 2] }] })
    expect(r.map((e) => [e.id, e.sub, e.dub])).toEqual([
      ['s/0', undefined, false],
      ['s/1', undefined, undefined],
      ['s/1.5', undefined, false],
      ['s/2', false, undefined],
    ])
  })

  it('getShow', async () => {
    const kaa = createKaa((await site()).fetcher)
    const show = await kaa.getShow(S)
    expect(show.title).toBe('Sousou no Frieren 2nd Season')
    expect(show.episodes.map((e) => e.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(show.episodes[0]).toMatchObject({ id: `${S}/1`, title: 'Shall We Go, Then?' })
    expect(kaa.episodeId(S, 1)).toBe(show.episodes[0]?.id)
    await expect(kaa.getShow('nope-0000')).rejects.toThrow(/^kaa: HTTP 404/)
  })

  it('getStreams: sub = both servers (BirdStream left out), dub = the master that has English', async () => {
    const { fetcher, calls } = await site()
    const kaa = createKaa(fetcher)
    const sub = await kaa.getStreams(`${S}/1`)
    expect(sub.servers.map((s) => [s.name, s.upstream, s.streams[0]?.audioLang])).toEqual([
      ['VidStreaming', 'kaa', 'jpn'],
      ['CatStream', 'kaa', 'jpn'],
    ])
    expect(sub.servers[0]?.streams[0]?.headers).toEqual({
      referer: 'https://krussdomi.com/',
      origin: 'https://krussdomi.com',
    })
    expect(calls.some((c) => c.url.includes('birdstream'))).toBe(false)
    const dub = await kaa.getStreams(`${S}/1`, { audio: 'dub' })
    expect(dub.servers.map((s) => [s.name, s.streams[0]?.audioLang])).toEqual([['VidStreaming', 'eng']])
  })

  it('getStreams: a movie listed as episode 0', async () => {
    const { fetcher } = await site()
    const asked: string[] = []
    const movie = fakeFetcher((u) => {
      if (!u.pathname.endsWith('/episodes')) return undefined
      asked.push(u.searchParams.get('ep') as string)
      const result = [{ slug: 'abc', episode_number: 0, episode_string: '0' }]
      return { body: JSON.stringify({ pages: [{ eps: ['0'] }], ...(asked.at(-1) === '0' ? { result } : {}) }) }
    })
    const kaa = createKaa({
      ...fetcher,
      request: (url, o) => (String(url).includes('/episodes?') ? movie.fetcher : fetcher).request(url, o),
    })
    expect((await kaa.getStreams('movie-1234/1')).servers).toHaveLength(2)
    expect(asked).toEqual(['1', '0'])
  })

  it('getStreams errors: no servers (two requests, no more), not listed, no dub list, bad id', async () => {
    const { fetcher, calls } = await site()
    const kaa = createKaa(fetcher)
    await expect(kaa.getStreams(`${S}/2`)).rejects.toThrow(/^kaa: no sub video/)
    expect(calls).toHaveLength(2)
    await expect(kaa.getStreams(`${S}/99`, { audio: 'dub' })).rejects.toThrow(/^kaa: no dub video/)
    await expect(kaa.getStreams('nope')).rejects.toThrow(/^kaa: bad episode id/)
  })
})
