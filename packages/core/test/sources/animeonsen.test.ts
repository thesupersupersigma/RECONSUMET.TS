import { describe, expect, it } from 'vitest'
import { BlockedError } from '../../src/fetch/errors.ts'
import { type ApiContent, createAnimeOnsen, decodeSession, parseVideo } from '../../src/sources/animeonsen/index.ts'
import { type FakeReply, fakeFetcher, fixture } from '../helpers.ts'

const S1 = 'rIHuCZ7LThldJ773'
const S2 = 'TEO4aQwjYU8Vdhwx'
const MOVIE = 'U097UyllaZ9Lb97g'
const fx = (name: string) => fixture(`sources/animeonsen/__fixtures__/${name}`)
/** What the site does to a token to make the cookie. */
const cookie = (token: string) =>
  encodeURIComponent(Buffer.from(Buffer.from(token).map((c) => c - 1)).toString('base64'))

async function site(override: (path: string) => FakeReply | undefined = () => undefined) {
  const [search, contents, episodes, video] = await Promise.all(
    ['search.json', 'contents.json', 'episodes.json', 'video.json'].map(fx),
  )
  const all = JSON.parse(contents!) as Record<string, ApiContent>
  let tokens = 0
  let valid = 'fake-token-1'
  const fake = fakeFetcher((u, { headers }) => {
    if (u.hostname === 'www.animeonsen.xyz') {
      valid = `fake-token-${++tokens}`
      return { body: '<html>', headers: { 'set-cookie': `ao.session=${cookie(valid)}; Path=/; SameSite=Strict` } }
    }
    if (headers?.authorization !== `Bearer ${valid}`) throw new BlockedError('forbidden', 401, u.href, 'plain')
    const path = u.pathname.replace('/v4', '')
    const id = path.split('/')[2] ?? ''
    const own = override(path)
    if (own) return own
    if (path.startsWith('/search/SPY')) return { body: search! }
    if (path.endsWith('/episodes') && all[id]) return { body: episodes! }
    if (path.endsWith('/video/1') && all[id]) return { body: video! }
    if (path === `/content/${id}` && all[id]) return { body: JSON.stringify(all[id]) }
    return { status: 404, body: '{"status":404,"message":"Content not found"}' }
  })
  return {
    ...fake,
    source: createAnimeOnsen(fake.fetcher),
    expire: () => {
      valid = 'fake-token-other'
    },
  }
}

describe('AnimeOnsen', () => {
  it('decodes the session cookie', () => {
    expect(decodeSession(cookie('eyJ.fake-token_0~'))).toBe('eyJ.fake-token_0~')
  })

  it('search: drops padding, adds what the entry says', async () => {
    const { source } = await site()
    const hits = await source.search('SPY x FAMILY')
    expect(hits.map((h) => [h.id, h.title, h.type, h.episodes, h.anilistId])).toEqual([
      [S1, 'SPY x FAMILY', 'UNKNOWN', 12, undefined],
      [S2, 'SPY x FAMILY Part 2', 'UNKNOWN', 13, undefined],
    ])
    expect(await source.search('no such show')).toEqual([])
  })

  it('search: an HTML 404 (unknown path) is an error, not an empty result', async () => {
    const { source } = await site((p) =>
      p.startsWith('/search/') ? { status: 404, body: '<!DOCTYPE html>' } : undefined,
    )
    await expect(source.search('SPY x FAMILY')).rejects.toThrow('animeonsen: HTTP 404')
  })

  it('search results carry the MAL id the matcher decides by', async () => {
    const { source } = await site()
    expect((await source.search('SPY×FAMILY')).find((h) => h.id === S2)).toMatchObject({ malId: 50602 })
  })

  it('search: adult entries are left out', async () => {
    const adult = JSON.parse(await fx('contents.json'))[S1]
    const body = JSON.stringify({ ...adult, genres: ['4', '12'] })
    const { source } = await site((p) => (p === `/content/${S1}` ? { body } : undefined))
    expect((await source.search('SPY x FAMILY')).map((h) => h.id)).toEqual([S2])
  })

  it('getShow', async () => {
    const { source } = await site()
    const show = await source.getShow(S2)
    expect(show).toMatchObject({ id: S2, title: 'SPY x FAMILY Part 2' })
    expect(show.episodes).toHaveLength(13)
    expect(show.episodes.at(-1)?.id).toBe(source.episodeId(S2, 13))
    expect(show.episodes[0]).toEqual({ number: 1, title: 'Project Apple', id: `${S2}/1`, sub: true, dub: false })
    await expect(source.getShow('zzzzzzzzzzzzzzzz')).rejects.toThrow('animeonsen: no show')
  })

  it('getStreams: DASH with the Referer, every subtitle language, English first', async () => {
    const { source } = await site()
    const { servers } = await source.getStreams(`${S2}/1`)
    expect(servers).toHaveLength(1)
    expect(servers[0]).toMatchObject({
      upstream: 'animeonsen',
      intro: { start: 64, end: 154 },
      streams: [
        {
          url: `https://cdn.animeonsen.xyz/video/mp4-dash/${S2}/1/manifest.mpd`,
          type: 'hls',
          dash: true,
          headers: { referer: 'https://www.animeonsen.xyz/' },
        },
      ],
    })
    const subs = servers[0]!.subtitles
    expect(subs.map((s) => s.lang)).toEqual(['en', 'ar', 'de', 'es', 'es', 'fr', 'it', 'pt', 'ru'])
    expect(subs.filter((s) => s.default)).toEqual([
      {
        lang: 'en',
        label: 'English',
        url: `https://api.animeonsen.xyz/v4/subtitles/${S2}/en-US/1`,
        format: 'ass',
        default: true,
      },
    ])
  })

  it('getStreams: no dubs, no such episode, not a DASH file', async () => {
    const { source } = await site()
    await expect(source.getStreams(`${S2}/1`, { audio: 'dub' })).rejects.toThrow('animeonsen: no dubs')
    await expect(source.getStreams('nope')).rejects.toThrow('animeonsen: bad episode id')
    await expect(source.getStreams(`${MOVIE}/7`)).rejects.toThrow('animeonsen: no episode')
    const video = JSON.parse(await fx('video.json'))
    // the API answers 200 for episodes it doesn't have
    const none = { ...video, metadata: { ...video.metadata, episode: [99, null, {}] } }
    expect(() => parseVideo(none)).toThrow('animeonsen: no such episode')
    const file = { ...video, uri: { ...video.uri, stream: 'https://cdn.animeonsen.xyz/a.mp4' } }
    expect(() => parseVideo(file)).toThrow('animeonsen: not a DASH stream')
  })

  it('token: fetched once, and again after a 401', async () => {
    const { source, calls, expire } = await site()
    const pages = () => calls.filter((c) => c.url === 'https://www.animeonsen.xyz/').length
    await Promise.all([source.getStreams(`${S1}/1`), source.getStreams(`${S2}/1`)])
    expect(pages()).toBe(1)
    expire()
    await source.getStreams(`${S2}/1`)
    expect(pages()).toBe(2)
  })
})
