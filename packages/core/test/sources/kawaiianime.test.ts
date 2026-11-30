import { describe, expect, it } from 'vitest'
import { createKawaiiAnime, parseEpisodes, parseVideo } from '../../src/sources/kawaiianime/index.ts'
import { fakeFetcher, fixture } from '../helpers.ts'

const fx = (name: string) => fixture(`sources/kawaiianime/__fixtures__/${name}.json`)

async function setup() {
  const files: Record<string, string> = {
    '/api/cached-episodes?anilistId=457': await fx('episodes'),
    '/api/video-cache?episodeId=154587-ep1': await fx('video'),
    '/api/video-cache?episodeId=457-ep12': await fx('video-missing'),
  }
  const { fetcher, calls } = fakeFetcher((u) => {
    const body = files[u.pathname + u.search]
    if (body) return { body }
    return u.pathname === '/api/cached-episodes' && u.searchParams.get('anilistId') === '99999999'
      ? { body: '{"eps":[]}' }
      : undefined
  })
  return { source: createKawaiiAnime(fetcher), calls }
}

describe('Kawaii Anime', () => {
  it('lookup: exact by AniList id, null when nothing is stored, errors are errors', async () => {
    const { source } = await setup()
    expect(await source.lookup?.({ anilistId: 457 })).toMatchObject({ id: '457', anilistId: 457, episodes: 25 })
    expect(await source.lookup?.({ anilistId: 99999999 })).toBeNull()
    await expect(source.lookup?.({ anilistId: 5 })).rejects.toThrow('kawaiianime: HTTP 404')
    expect(await source.search('mushishi')).toEqual([])
  })

  it('getShow: stored episodes only, gaps included', async () => {
    const { source } = await setup()
    const show = await source.getShow('457')
    expect(show.episodes.map((e) => e.number)).toEqual([...Array(26).keys()].map((i) => i + 1).filter((n) => n !== 12))
    expect(show.episodes[0]).toEqual({ number: 1, id: source.episodeId('457', 1), sub: true, dub: false })
    await expect(source.getShow('99999999')).rejects.toThrow('kawaiianime: no episodes')
    expect(() => parseEpisodes({ error: 'x' } as never, '1')).toThrow('kawaiianime: no episode list')
    await expect(source.getShow('../x')).rejects.toThrow('kawaiianime: bad show id')
  })

  it('getStreams: the stored MP4, English subtitles as default, no Referer sent', async () => {
    const { source, calls } = await setup()
    const { servers } = await source.getStreams('154587/1')
    expect(servers).toHaveLength(1)
    expect(servers[0]).toMatchObject({
      upstream: 'kawaiianime',
      streams: [{ url: 'https://video.kawaii-anime.com/video/154587-ep1', type: 'mp4', headers: {} }],
      intro: { start: 0, end: 89 },
      outro: { start: 1460, end: 1549 },
    })
    expect(servers[0]?.subtitles.map((s) => [s.lang, s.format, s.default])).toEqual([
      ['ar', 'vtt', false],
      ['en', 'vtt', true],
    ])
    expect(Object.keys(calls[0]?.options.headers ?? {})).not.toContain('referer')
  })

  it('getStreams: no dub, not stored, bad id', async () => {
    const { source, calls } = await setup()
    await expect(source.getStreams('154587/1', { audio: 'dub' })).rejects.toThrow('kawaiianime: no dubs')
    await expect(source.getStreams('154587')).rejects.toThrow('kawaiianime: bad episode id')
    expect(calls).toHaveLength(0)
    await expect(source.getStreams('457/12')).rejects.toThrow('kawaiianime: 457/12 is not stored')
  })

  it('never uses other hosts: their subtitles are left out, their videos refused', async () => {
    const json = JSON.parse(await fx('video-foreign-subtitle'))
    expect(parseVideo(json)).toMatchObject({ subtitles: [], intro: undefined, outro: undefined })
    for (const url of [
      'https://bl.krussdomi.com/playlist/x/master.m3u8',
      'http://video.kawaii-anime.com/video/1-ep1',
      'https://video.kawaii-anime.com.example.com/video/1-ep1',
      'not a url',
    ])
      expect(parseVideo({ ...json, url })).toBeNull()
  })
})
