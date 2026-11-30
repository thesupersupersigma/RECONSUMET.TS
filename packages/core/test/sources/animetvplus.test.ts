import { describe, expect, it } from 'vitest'
import { BlockedError } from '../../src/fetch/errors.ts'
import { createAnimeTVplus, parsePlaylist, parseState, parseTracks } from '../../src/sources/animetvplus/index.ts'
import { fakeFetcher, fixture } from '../helpers.ts'

const FX = 'sources/animetvplus/__fixtures__'
const EDGE1 = 'edge.anihosts.xyz'
const EDGE2 = 'edge.animetvplus.com'
const EDGE3 = 'edge.animetvplus.site'
const EDGE4 = 'edge.animetvplus.xyz'

interface Opts {
  /** Playlist names that exist as a master / muxed. */
  master?: string[]
  muxed?: string[]
  /** Status per host, instead of its normal answer. */
  down?: Record<string, number>
  /** Hosts over their cap that still have the first playlist in their cache. */
  cacheOnly?: string[]
  tracks?: string | null
}

async function site(o: Opts = {}) {
  const [embed, unknown, master, muxed, tracks] = await Promise.all(
    ['embed.html', 'embed-unknown.html', 'master.m3u8', 'muxed.m3u8', 'tracks.json'].map((f) => fixture(`${FX}/${f}`)),
  )
  const { fetcher, calls } = fakeFetcher((u, options) => {
    const status = o.down?.[u.hostname]
    if (status) return { status, body: 'error code: 1027' }
    if (u.hostname === 'embed.animetvplus.site') {
      return { body: /\/(mal\/52991|anilist\/154587)\//.test(u.pathname) ? (embed as string) : (unknown as string) }
    }
    if (u.hostname === 'catalog.animetvplus.site') return { body: '{"num_episodes":30,"episodes":[]}' }
    if (options.method === 'HEAD') return { status: o.cacheOnly?.includes(u.hostname) ? 503 : 200, body: '' }
    const name = u.pathname.match(/^\/v\/(.+)\.m3u8$/)?.[1]
    if (name) {
      if ((o.master ?? ['52991/1/sub', '52991/1/dub']).includes(name)) return { body: master as string }
      return o.muxed?.includes(name) ? { body: muxed as string } : undefined
    }
    if (o.tracks === null) return { status: 404, body: '{"error":"no subtitles stored for this episode"}' }
    return { body: o.tracks ?? (tracks as string) }
  })
  return { calls, fetcher, src: createAnimeTVplus(fetcher), hosts: () => calls.map((c) => new URL(c.url).hostname) }
}

describe('animeTVplus parsers', () => {
  it('parseState: the state JSON, null for an unknown title', async () => {
    expect(parseState(await fixture(`${FX}/embed.html`))).toMatchObject({ mal: 52991, anilist: 154587 })
    expect(parseState(await fixture(`${FX}/embed-unknown.html`))).toBeNull()
    expect(() => parseState('<html>')).toThrow(/animetvplus: no state-data/)
  })

  it('parsePlaylist: the two layouts', async () => {
    expect(parsePlaylist(await fixture(`${FX}/master.m3u8`))).toEqual({
      master: true,
      audioLang: 'jpn',
      probe: 'video.m3u8',
    })
    expect(parsePlaylist(await fixture(`${FX}/muxed.m3u8`))).toEqual({
      master: false,
      audioLang: undefined,
      probe: 'sub/seg-av1-3.png',
    })
    expect(() => parsePlaylist('not found')).toThrow()
  })

  it('parseTracks: a sub gets the dialogue, a dub the signs; nothing that may be timed differently', async () => {
    const json = JSON.parse(await fixture(`${FX}/tracks.json`))
    const brief = (audio: 'sub' | 'dub', j = json) =>
      parseTracks(j, 'subs.example', audio)?.subtitles.map((s) => [s.label, s.lang, s.format, s.default])
    expect(brief('sub')).toEqual([
      ['English (Full Subtitles [9volt])', 'en', 'ass', true],
      ['English (Signs & Songs)', 'en', 'ass', false],
    ])
    expect(brief('dub')).toEqual([
      ['English (Full Subtitles [9volt])', 'en', 'ass', false],
      ['English (Signs & Songs)', 'en', 'ass', true],
      ['English (Dubtitle(AI))', 'en', 'srt', false],
    ])
    const full = parseTracks(json, 'subs.example', 'sub')
    expect(full?.subtitles[0]?.url).toBe('https://subs.example/52991/1/1.ass')
    expect(full).toMatchObject({ intro: { start: 0, end: 90 }, outro: { start: 1459, end: 1549 } })

    const outro = { start: 2905, end: 3178, title: 'Itomori Town that Disappeared' }
    expect(parseTracks({ ...json, chapters: { intro: null, outro } }, 'subs.example', 'sub')?.outro).toBeUndefined()

    expect(brief('sub', { ...json, source: 'elsewhere' })).toBeUndefined()
    expect(brief('sub', { ...json, tracks: json.tracks.slice(1) })).toBeUndefined()
    for (const bad of [{ cues: 0 }, { sync_shift_s: 2 }, { url: 'https://cdn.animetvplus.site/x.html' }]) {
      const tracks = [{ ...json.tracks[0], ...bad }, ...json.tracks.slice(1)]
      expect(brief('sub', { ...json, tracks })).toBeUndefined()
    }
  })
})

describe('animeTVplus', () => {
  it('lookup: by MAL id, by AniList id, not there', async () => {
    const { src } = await site()
    const frieren = { id: '52991', title: 'Sousou no Frieren', altTitles: [], anilistId: 154587 }
    expect(await src.lookup?.({ anilistId: 154587, malId: 52991 })).toEqual(frieren)
    expect(await src.lookup?.({ anilistId: 154587 })).toEqual(frieren)
    expect(await src.lookup?.({ anilistId: 1 })).toBeNull()
    // the site says that MAL id is another AniList entry
    expect(await src.lookup?.({ anilistId: 1, malId: 52991 })).toBeNull()
    // known title, nothing stored: two hosts are asked, not all four
    const empty = await site({ master: [] })
    expect(await empty.src.lookup?.({ anilistId: 154587, malId: 52991 })).toBeNull()
    expect(empty.hosts().filter((h) => h !== 'embed.animetvplus.site')).toEqual([EDGE1, EDGE2])
  })

  it('lookup: hosts that are all capped are an error, not "not there"', async () => {
    const down = Object.fromEntries([EDGE1, EDGE2, EDGE3, EDGE4].map((h) => [h, 503]))
    const { src } = await site({ down })
    await expect(src.lookup?.({ anilistId: 154587, malId: 52991 })).rejects.toThrow(/animetvplus: no video host works/)
  })

  it('getShow: 1..n by the larger count; episodeId matches', async () => {
    const { src } = await site()
    const show = await src.getShow('52991')
    expect(show).toMatchObject({ id: '52991', title: 'Sousou no Frieren', anilistId: 154587 })
    expect(show.episodes).toHaveLength(30)
    expect(show.episodes[27]).toEqual({ number: 28, id: src.episodeId('52991', 28) })
    await expect(src.getShow('7')).rejects.toThrow(/animetvplus: no show 7/)
    await expect(src.getShow('x')).rejects.toThrow(/animetvplus: bad show id/)
  })

  it('getStreams: two hosts with the same file, subtitles and chapters', async () => {
    const { src, calls } = await site()
    const { servers } = await src.getStreams('52991/1')
    expect(servers.map((s) => [s.name, s.upstream, s.streams[0]?.url, s.streams[0]?.audioLang])).toEqual([
      ['Edge 1', 'animetvplus', `https://${EDGE1}/v/52991/1/sub.m3u8`, 'jpn'],
      ['Edge 2', 'animetvplus', `https://${EDGE2}/v/52991/1/sub.m3u8`, 'jpn'],
    ])
    expect(servers[1]?.subtitles.map((s) => s.default)).toEqual([true, false])
    expect(servers[1]?.outro).toEqual({ start: 1459, end: 1549 })
    expect(calls.every((c) => c.options.retry === false)).toBe(true)
  })

  it('getStreams: goes on to the next host, also when only its cache still answers', async () => {
    const { src } = await site({ down: { [EDGE1]: 503 }, cacheOnly: [EDGE2] })
    const { servers } = await src.getStreams('52991/1', { audio: 'dub' })
    expect(servers.map((s) => s.streams[0]?.url)).toEqual([
      `https://${EDGE3}/v/52991/1/dub.m3u8`,
      `https://${EDGE4}/v/52991/1/dub.m3u8`,
    ])
    expect(servers[0]?.subtitles.find((s) => s.default)?.label).toBe('English (Signs & Songs)')
  })

  it('getStreams: muxed files are offered as dub only, without subtitles or chapters', async () => {
    const { src } = await site({ master: [], muxed: ['40834/3/sub', '40834/3/dub'] })
    await expect(src.getStreams('40834/3')).rejects.toThrow(/animetvplus: no subtitles that fit the video/)
    const { servers } = await src.getStreams('40834/3', { audio: 'dub' })
    expect(servers).toHaveLength(2)
    expect(servers[0]).toMatchObject({ name: 'Edge 1', subtitles: [] })
    expect(servers[0]?.intro ?? servers[0]?.outro).toBeUndefined()
  })

  it('getStreams: without subtitles there is a dub but no sub', async () => {
    const { src } = await site({ tracks: null })
    await expect(src.getStreams('52991/1')).rejects.toThrow(/animetvplus: no subtitles for 52991\/1/)
    expect((await src.getStreams('52991/1', { audio: 'dub' })).servers[0]?.subtitles).toEqual([])
    const broken = await site({ down: { 'cdn.anihosts.xyz': 503, 'cdn.animetvplus.site': 503 } })
    await expect(broken.src.getStreams('52991/1')).rejects.toThrow(/animetvplus: no subtitle list/)
    expect((await broken.src.getStreams('52991/1', { audio: 'dub' })).servers[0]?.subtitles).toEqual([])
  })

  it('getStreams: errors', async () => {
    const { src } = await site()
    await expect(src.getStreams('nope')).rejects.toThrow(/animetvplus: bad episode id/)
    await expect(src.getStreams('52991/29', { audio: 'dub' })).rejects.toThrow(/animetvplus: no dub for 52991\/29/)
  })

  it('a host over its daily cap is left alone; health asks none of them', async () => {
    const { calls, fetcher } = await site()
    let refused = 0
    const src = createAnimeTVplus({
      ...fetcher,
      request: async (url, options) => {
        if (new URL(url).hostname !== EDGE1) return fetcher.request(url, options)
        refused++
        throw new BlockedError('rate-limited', 429, String(url), 'plain')
      },
    })
    for (let i = 0; i < 2; i++) {
      const { servers } = await src.getStreams('52991/1')
      expect(servers.map((s) => s.name)).toEqual(['Edge 2', 'Edge 3'])
    }
    expect(refused).toBe(1)
    calls.length = 0
    expect((await src.health()).ok).toBe(true)
    expect(calls.map((c) => new URL(c.url).hostname)).toEqual(['embed.animetvplus.site'])
  })
})
