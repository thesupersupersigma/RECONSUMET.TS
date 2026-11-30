import { describe, expect, it } from 'vitest'
import { BlockedError } from '../../src/fetch/index.ts'
import { createMmani, parseEpisodes, parsePlayer, parseSearch, parseServers } from '../../src/sources/mmani/index.ts'
import { type FakeReply, fakeFetcher, fixture } from '../helpers.ts'

const fx = (name: string) => fixture(`sources/mmani/__fixtures__/${name}`)
const HOME = (key: string) => `}; })(window.fetch, "${key}");`
const TS = new Uint8Array([0x47, 0x40, 0, 0x10])

async function setup(over: (u: URL) => FakeReply | undefined = () => undefined) {
  const [search, single, episodes, eplink, player, playlist] = await Promise.all(
    ['search.json', 'single.json', 'episodes.json', 'eplink.json', 'player.html', 'playlist.m3u8'].map(fx),
  )
  const keys = ['aaaa', 'bbbb'] // the first one has expired by the time it's used
  const { fetcher, calls } = fakeFetcher((u, o) => {
    const special = over(u)
    if (special) return special
    if (u.pathname === '/') return { body: HOME(keys.shift() ?? 'bbbb') }
    if (u.host === 'mmani.com' && o.headers?.['x-kf-req'] !== 'bbbb')
      throw new BlockedError('forbidden', 403, u.href, 'plain')
    if (u.search.startsWith('?search&')) return { body: search as string }
    if (u.search === '?single&postid=407133') return { body: single as string }
    if (u.search === '?episodes&epid=146065') return { body: episodes as string }
    if (u.search === '?eplink&data=146065e2bd0sp') return { body: eplink as string }
    if (u.pathname === '/playsub.php') return { body: player as string }
    if (u.pathname.startsWith('/hls/mmani2/')) return { body: playlist as string }
    if (u.host === 'jsdelivr2.23t3k20.top') return { status: 206, body: TS }
    return undefined
  })
  return { source: createMmani(fetcher), calls }
}

describe('Mmani', () => {
  it('lookup: exact by AniList id among substring hits, with a fresh key after a 403', async () => {
    const { source, calls } = await setup()
    expect(await source.lookup?.({ anilistId: 21 })).toMatchObject({
      id: '410052',
      anilistId: 21,
      type: 'TV',
      year: 1999,
    })
    expect(calls.map((c) => new URL(c.url).pathname)).toEqual(['/', '/ajax.php', '/', '/ajax.php'])
    expect(calls[3]?.options.headers).toEqual({ referer: 'https://mmani.com/', 'x-kf-req': 'bbbb' })
    expect(await source.lookup?.({ anilistId: 999999 })).toBeNull()
    expect(calls.filter((c) => c.url.includes('keyword=999999'))).toHaveLength(6)
    expect(await source.lookup?.({ anilistId: 6 })).toBeNull() // 33 pages: the title search finds it
  })

  it('drops adult titles everywhere', async () => {
    const json = JSON.parse(await fx('search.json'))
    const [row] = json.data
    const data = [
      { ...row, postanigenres: 'Comedy, Hentai' },
      { ...row, postseasontype: 'ANI16+, Hentai, TV-WEB' },
      { ...row, anilist: '8861' }, // adult on AniList, not tagged by the site
    ]
    expect(parseSearch({ ...json, data })).toEqual([])
    for (const show of data) {
      const { source, calls } = await setup((u) =>
        u.search.startsWith('?single') ? { body: JSON.stringify({ data: show }) } : undefined,
      )
      await expect(source.getShow('1')).rejects.toThrow('mmani: 1 is an adult title')
      await expect(source.getStreams('1/1')).rejects.toThrow('mmani: 1 is an adult title')
      expect(calls.some((c) => /episodes|eplink/.test(c.url))).toBe(false)
    }
  })

  it('getShow: numbered episodes, the second "01" is episode 0, specials left out', async () => {
    const { source } = await setup()
    const show = await source.getShow('407133')
    expect(show).toMatchObject({ anilistId: 146065, title: 'Mushoku Tensei II: Isekai Ittara Honki Dasu' })
    expect(show.episodes.map((e) => e.number)).toEqual([...Array(25).keys()])
    expect(show.episodes[1]).toEqual({ number: 1, id: source.episodeId('407133', 1), sub: true, dub: false })
    expect(source.corrections?.[146065]).toEqual({ showId: '407133', episodeOffset: -1, episodeRange: [0, 12] })
    const rows = ['10', '12.5', '30 SP2'].map((name) => ({ name, link: `21eop${name}` }))
    expect([...parseEpisodes([{ server_name: 'S-sub', server_data: rows }]).keys()]).toEqual([10, 12.5])
    expect(() => parseEpisodes({ error: 1 } as never)).toThrow('mmani: no episode list')
    await expect(source.getShow('../x')).rejects.toThrow('mmani: bad show id')
    await expect(source.getShow('5')).rejects.toThrow('mmani: HTTP 404')
  })

  it('getStreams: R-HD before SR, quality from the file id, English default', async () => {
    const { source, calls } = await setup()
    const { servers } = await source.getStreams('407133/0')
    expect(servers.map((s) => [s.name, s.upstream, s.streams[0]?.quality])).toEqual([
      ['Mmani R-HD', 'mmani', '1080p'],
      ['Mmani SR', 'mmani', '720p'],
    ])
    expect(servers[0]?.streams[0]).toEqual({
      url: 'https://play.anien.top/hls/mmani2/MjAyNjEwMTAwOTQ1NTc3MjBwOTI4Njc2ODgyMzI5MTc5MzY/index.m3u8',
      type: 'hls',
      quality: '1080p',
      headers: { referer: 'https://mmani.com/' },
    })
    expect(servers[0]?.subtitles).toMatchObject([{ lang: 'en', label: 'English', format: 'vtt', default: true }])
    const player = calls.filter((c) => c.url.startsWith('https://play.anien.top/'))
    expect(player).toHaveLength(4)
    expect(player.every((c) => c.options.maxRedirects === 0 && c.options.headers?.referer)).toBe(true)
    expect(calls.some((c) => c.url.endsWith('-mmani-002.jpg'))).toBe(true)
  })

  it('getStreams: a dead server is left out, a dead episode throws', async () => {
    const dead = async (hit: (u: URL) => boolean, reply: FakeReply) =>
      (await setup((u) => (hit(u) ? reply : undefined))).source.getStreams('407133/0')
    const one = await dead((u) => u.search.includes('1080p'), { status: 502, body: '' })
    expect(one.servers.map((s) => s.name)).toEqual(['Mmani SR'])
    await expect(dead((u) => u.pathname.startsWith('/hls/'), { status: 502, body: '' })).rejects.toThrow(
      'mmani: the files of 407133/0 are gone (HTTP 502 for the R-HD playlist; HTTP 502 for the SR playlist)',
    )
    await expect(dead((u) => u.pathname.endsWith('.jpg'), { status: 404, body: '' })).rejects.toThrow('HTTP 404 for a')
    await expect(dead((u) => u.pathname.endsWith('.jpg'), { status: 206, body: '<html>' })).rejects.toThrow('not MPEG')
    const old = [{ server: 'SR', link: 'https://playeng.animeapps.top/r2/play.php?url=x' }]
    await expect(dead((u) => u.search.startsWith('?eplink'), { body: JSON.stringify(old) })).rejects.toThrow(
      "only on the site's dead old player",
    )
  })

  it('getStreams: no dub, bad ids', async () => {
    const { source, calls } = await setup()
    await expect(source.getStreams('407133/1', { audio: 'dub' })).rejects.toThrow('mmani: no dubs')
    await expect(source.getStreams('407133')).rejects.toThrow('mmani: bad episode id')
    expect(calls).toHaveLength(0)
    await expect(source.getStreams('407133/26')).rejects.toThrow('mmani: no episode 26')
  })

  it("only the site's own player and storage", async () => {
    const link = 'https://play.anien.top/playsub.php?id=mmani1&url=1'
    expect(
      parseServers([
        { server: 'SB', link },
        { server: 'SR', link: link.replace('.top', '.top.example.com') },
      ]),
    ).toEqual([])
    const html = await fx('player.html')
    expect(parsePlayer(html.replace('jsdelivr2.23t3k20.top', 'example.com')).subtitles).toEqual([])
    const absolute = html.replace('"/hls/', '"https://play.anien.top/hls/')
    expect(parsePlayer(absolute).playlist).toBe(parsePlayer(html).playlist)
    expect(() => parsePlayer(html.replace('"/hls/', '"https://example.com/hls/'))).toThrow('no playlist')
    expect(() => parsePlayer('<html>')).toThrow('no PLAYER_CONFIG')
  })
})
