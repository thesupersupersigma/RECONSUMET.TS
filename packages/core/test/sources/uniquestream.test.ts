import { describe, expect, it } from 'vitest'
import {
  type ApiEpisode,
  type ApiMedia,
  chainOf,
  createUniqueStream,
  numberSeason,
  parseMedia,
  runOf,
  type SeasonInfo,
  seasonTitle,
} from '../../src/sources/uniquestream/index.ts'
import { fakeFetcher, fixture } from '../helpers.ts'

const fx = async (name: string) => JSON.parse(await fixture(`sources/uniquestream/__fixtures__/${name}.json`))
const media = (): Promise<Record<'sub' | 'dub' | 'fallback', ApiMedia>> => fx('media')

async function setup(extra: Record<string, unknown> = {}) {
  const files: Record<string, unknown> = { ...(await fx('spyxfamily')), ...(await fx('onepiece')), ...extra }
  const { fetcher, calls } = fakeFetcher((u) => {
    const body = files[u.href.replace('https://anime.uniquestream.net/api/v1', '')]
    return body === undefined ? undefined : { body: JSON.stringify(body) }
  })
  return { source: createUniqueStream(fetcher), calls }
}

const ep = (episode_number: number, over: Partial<ApiEpisode> = {}): ApiEpisode => ({
  content_id: `id${episode_number}`,
  title: '',
  episode: String(episode_number),
  episode_number,
  is_clip: false,
  duration_ms: 1_440_000,
  audio_locales: ['ja-JP'],
  ...over,
})
const numbers = (eps: ApiEpisode[]) => numberSeason(eps).map((e) => [e.number, e.ep.episode_number])
const season = (
  content_id: string,
  first: number,
  episode_count: number,
  mal_id: string | null = null,
): SeasonInfo => ({
  content_id,
  title: content_id,
  episode_count,
  first,
  mal_id,
})

describe('AnimeStream: episode numbering', () => {
  it('drops clips, recaps, specials and unlabelled zeros', () => {
    const list = [
      ep(0, { episode: '', is_clip: true }),
      ep(0, { episode: null }),
      ep(13.5),
      ep(1),
      ep(2),
      ep(1, { episode: 'SP1' }),
    ]
    expect(numbers(list)).toEqual([
      [1, 1],
      [2, 2],
    ])
  })

  it('continuing numbers start at 1, gaps stay, a labelled 0 is episode 1, a missing first one is not made up for', () => {
    expect(numbers([ep(26), ep(27), ep(29)])).toEqual([
      [1, 26],
      [2, 27],
      [4, 29],
    ])
    expect(numbers([ep(0), ep(1)])).toEqual([
      [1, 0],
      [2, 1],
    ])
    expect(numbers([ep(2), ep(3)])).toEqual([
      [2, 2],
      [3, 3],
    ])
  })

  it('mixed numbering counts by position; a film and a list of specials only are kept', () => {
    expect(numbers([ep(1), ep(2), ep(43), ep(44)]).map((n) => n[0])).toEqual([1, 2, 3, 4])
    expect(numbers([ep(0, { episode: null })])).toEqual([[1, 0]])
    expect(numbers([ep(1, { episode: 'FMI1' }), ep(2, { episode: 'FMI2' })]).map((n) => n[0])).toEqual([1, 2])
  })
})

describe('AnimeStream: seasons', () => {
  it('chains running numbers, skips restarts, stops at a gap', () => {
    const list = [
      season('a', 1, 61),
      season('log', 1, 21),
      season('b', 62, 76),
      season('c', 136, 71),
      season('d', 300, 9),
    ]
    expect(chainOf(list).map((s) => s.content_id)).toEqual(['a', 'b', 'c'])
    expect(chainOf([season('film', 1, 1)])).toEqual([])
  })

  it('one show: seasons without a MAL id of their own, or a very long run; not one that lacks its start', () => {
    const ids = (l: SeasonInfo[]) => runOf(l).map((s) => s.content_id)
    expect(ids([season('a', 1, 51, '1'), season('b', 52, 51), season('c', 103, 9, '2')])).toEqual(['a', 'b'])
    expect(ids([season('a', 1, 28, 'None'), season('b', 29, 10, '59978')])).toEqual(['a'])
    expect(ids([season('a', 1, 110, '1'), season('b', 111, 110, '2')])).toEqual(['a', 'b'])
    expect(ids([season('a', 26, 25), season('b', 51, 16)])).toEqual(['a'])
  })

  it('titles', () => {
    expect(seasonTitle('SPY x FAMILY', 'Season 2')).toBe('SPY x FAMILY Season 2')
    expect(seasonTitle('Attack on Titan', 'Attack on Titan Season 2 (English Dub)')).toBe('Attack on Titan Season 2')
    expect(seasonTitle('Gintama', 'Gintama Season 2 (Eps 202-252)')).toBe('Gintama Season 2')
    expect(seasonTitle('One Piece (Movies)', 'One Piece: Stampede')).toBe('One Piece: Stampede')
  })
})

describe('AnimeStream', () => {
  it('search: split cours as one result, a reset season by itself, foreign dub seasons left out', async () => {
    const { source } = await setup()
    const found = await source.search('SPY×FAMILY')
    expect(found).toEqual([
      { id: 'Ilvpzpjv.URSM3qOW', title: 'SPY x FAMILY Season 3', altTitles: [], type: 'TV', episodes: 13 },
      { id: 'Ilvpzpjv', title: 'SPY x FAMILY', altTitles: ['SPY x FAMILY Season 1'], type: 'TV', episodes: 37 },
      expect.objectContaining({ id: 'vSzztP6l', title: 'SPY x FAMILY CODE: White', type: 'MOVIE', episodes: 1 }),
    ])
  })

  it('search: live proxies of other services are dropped, films of the movie list kept', async () => {
    const { source } = await setup({
      '/search?query=x&limit=20': {
        series: ['vx_1', 'wtv_1', 'bs_1', 'bl_1', 'ao_1', 'yt_1'].map((content_id) => ({ content_id, title: 'x' })),
        movies: [
          { content_id: 'nf_1', title: 'x' },
          { content_id: 'ao_2', title: 'x' },
        ],
      },
    })
    expect(await source.search('x')).toEqual([
      { id: 'movie.nf_1', title: 'x', altTitles: [], type: 'MOVIE', episodes: 1 },
    ])
  })

  it('search: a numbered sequel is found under the plain name, and only that season', async () => {
    const season = (id: string, n: number) => ({ content_id: id, title: 'Show X', episode_count: 2, season_number: n })
    const eps = [ep(1), ep(2)]
    const { source } = await setup({
      '/search?query=Show%20X%20II&limit=20': { series: [], movies: [] },
      '/search?query=Show%20X&limit=20': { series: [{ content_id: 'x', title: 'Show X' }], movies: [] },
      '/series/x': { title: 'Show X', seasons: [season('a', 1), season('b', 2)] },
      '/season/a/episodes?page=1&limit=20&order_by=asc': eps,
      '/season/b/episodes?page=1&limit=20&order_by=asc': eps,
    })
    expect((await source.search('Show X')).map((r) => [r.id, r.title])).toEqual([
      ['x.a', 'Show X'],
      ['x.b', 'Show X Season 2'],
    ])
    expect((await source.search('Show X II')).map((r) => r.id)).toEqual(['x.b'])
  })

  it('getShow: both seasons under one numbering, ids as episodeId makes them', async () => {
    const { source } = await setup()
    const show = await source.getShow('Ilvpzpjv')
    expect(show.episodes.map((e) => e.number)).toEqual([...Array(37).keys()].map((i) => i + 1))
    expect(show.episodes[0]).toMatchObject({ id: source.episodeId('Ilvpzpjv', 1), sub: true, dub: undefined })
    const s3 = await source.getShow('Ilvpzpjv.URSM3qOW')
    expect(s3.title).toBe('SPY x FAMILY Season 3')
    expect(s3.episodes.map((e) => e.number)).toEqual([...Array(13).keys()].map((i) => i + 1))
  })

  it('getStreams: finds the episode in the saga, sends nothing to the CDN, marks IP lock and wrapped keys', async () => {
    const { sub, dub, fallback } = await media()
    const op = await fx('onepiece')
    const id = (n: number, path: string) =>
      (op[path] as ApiEpisode[]).find((e) => e.episode_number === n && e.episode === String(n))?.content_id
    const last = id(1180, '/season/e1fg4nGM/episodes?page=2&limit=20&order_by=asc')
    const wano = id(1000, '/season/43FZOYkV/episodes?page=6&limit=20&order_by=asc')
    const { source, calls } = await setup({
      [`/episode/${last}/media/hls/ja-JP`]: sub,
      [`/episode/${wano}/media/hls/ja-JP`]: sub,
      [`/episode/${last}/media/hls/en-US`]: fallback,
      [`/episode/${wano}/media/hls/en-US`]: dub,
    })
    const { servers } = await source.getStreams('olTmHHez/1180')
    expect(calls.map((c) => new URL(c.url).pathname)).not.toContain('/api/v1/season/dHTiu8rG/episodes')
    expect(servers).toHaveLength(1)
    expect(servers[0]).toMatchObject({ name: 'AnimeStream', upstream: 'uniquestream' })
    expect(servers[0]?.streams).toEqual([
      {
        url: sub.hls.playlist,
        type: 'hls',
        quality: 'auto',
        headers: {},
        ipLocked: true,
        keyMediaId: 'f53adb363d089d22bb717b25da8d5f9d',
      },
    ])
    expect(servers[0]?.subtitles.filter((s) => s.default)).toMatchObject([{ lang: 'en', format: 'vtt' }])
    const dubbed = await source.getStreams('olTmHHez/1000', { audio: 'dub' })
    expect(dubbed.servers[0]?.streams[0]?.keyMediaId).toBe(dub.media_id)
    expect(dubbed.servers[0]?.subtitles.some((s) => s.default)).toBe(false)
    await expect(source.getStreams('olTmHHez/1180', { audio: 'dub' })).rejects.toThrow('uniquestream: no dub')
    await expect(source.getStreams('olTmHHez/1000')).resolves.toBeTruthy()
    await expect(source.getStreams('Ilvpzpjv.URSM3qOW/14')).rejects.toThrow('uniquestream: no episode')
  })

  it('getStreams: bad ids, proxied ids and error answers', async () => {
    const { source, calls } = await setup()
    await expect(source.getStreams('olTmHHez')).rejects.toThrow('uniquestream: bad episode id')
    await expect(source.getStreams('../x/1')).rejects.toThrow('uniquestream: bad episode id')
    await expect(source.getStreams('movie.vx_1/1')).rejects.toThrow('uniquestream: vx_1 is not a stored copy')
    await expect(source.getStreams('movie.nf_1/2')).rejects.toThrow('uniquestream: no episode')
    expect(calls).toHaveLength(0)
    await expect(source.getShow('nope')).rejects.toThrow('uniquestream: HTTP 404')
  })

  it('parseMedia refuses other hosts and drops foreign subtitle URLs', async () => {
    const { sub } = await media()
    const at = (playlist: string) => ({ ...sub, hls: { ...sub.hls, playlist } })
    for (const url of [
      'https://yte.mediacache.cc/vx/1/master.m3u8',
      'http://get4.mediacache.cc/a.m3u8',
      'https://get4.mediacache.cc.example.com/a.m3u8',
      'not a url',
    ])
      expect(() => parseMedia(at(url), 'sub')).toThrow('uniquestream: not a stored copy')
    const foreign = { language: 'en-US', url: 'https://example.com/a.vtt', mimeType: 'text/vtt' }
    expect(parseMedia({ ...sub, hls: { ...sub.hls, subtitles: [foreign] } }, 'sub').subtitles).toEqual([])
  })
})
