import { createCipheriv } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { createKotoPlay, parseSearch, parseShow } from '../../src/sources/kotoplay/index.ts'
import { fakeFetcher, fixture } from '../helpers.ts'

const FX = 'sources/kotoplay/__fixtures__'
const OP = 'one-piece-odmau'

const enc = (file: string) => {
  const key = Buffer.concat([Buffer.from('i?LMTAx0Q6,:}50U'), Buffer.alloc(16)])
  const c = createCipheriv('aes-256-cbc', key, Buffer.from("W0;27ToaUpl_P%'c"))
  return Buffer.concat([c.update(JSON.stringify({ file })), c.final()]).toString('base64url')
}

async function site(listed = true) {
  const [search, show] = await Promise.all([fixture(`${FX}/search.json`), fixture(`${FX}/show.json`)])
  return fakeFetcher((u) => {
    if (u.pathname === '/data/browse') return { body: search }
    if (u.pathname === '/data/anime') return u.searchParams.get('slug') === OP ? { body: show } : undefined
    if (u.pathname.startsWith('/stream/s-2/')) return { body: listed ? '<div data-id="1">' : '<title>Error</title>' }
    const cdn = u.searchParams.get('s') === 'tcdn' ? 'hd1' : 'default'
    return { body: JSON.stringify({ tracks: [], enc: enc(`https://${cdn}.example/a/b/master.m3u8`) }) }
  })
}

describe('KotoPlay', () => {
  it('search: AniList ids from the site, flagged adult shows dropped', async () => {
    const { fetcher, calls } = await site()
    const r = await createKotoPlay(fetcher).search('Sousou no Frieren')
    expect(calls[0]?.url).toBe('https://kotoplay.to/data/browse?keyword=Sousou%20no%20Frieren&page=1')
    expect(r[1]).toEqual({
      id: 'frieren-beyond-journey-s-end-c6fbj',
      title: "Frieren: Beyond Journey's End",
      altTitles: ['Sousou no Frieren'],
      type: 'TV',
      year: 2023,
      episodes: 28,
      anilistId: 154587,
    })
    expect(r.find((x) => x.id.startsWith('one-piece-recap'))?.anilistId).toBeUndefined()
    expect(r.map((x) => x.id).filter((id) => /uncensored|snow-widow/.test(id))).toEqual([])
    expect(parseSearch({ anime: [] })).toEqual([])
  })

  it('getShow: episodes with sub/dub flags, entities decoded; episodeId matches', async () => {
    const { fetcher } = await site()
    const ks = createKotoPlay(fetcher)
    const show = await ks.getShow(OP)
    expect(show).toMatchObject({ id: OP, title: 'One Piece', anilistId: 21 })
    expect(show.episodes.map((e) => [e.number, e.id, e.sub, e.dub])).toEqual([
      [1, `${OP}/1`, true, true],
      [2, `${OP}/2`, true, true],
      [1180, `${OP}/1180`, true, false],
    ])
    expect(show.episodes[0]?.title).toBe("I'm Luffy! The Man Who's Gonna Be King of the Pirates!")
    expect(show.episodes[2]?.title).toBeUndefined()
    expect(ks.episodeId(OP, 1180)).toBe(show.episodes[2]?.id)
  })

  it('parseShow: no chapters, or only a related show, is an error', () => {
    expect(() => parseShow({ anime: [{ slug: 'x', title: 'X', ani_id: 1 }] }, 'x')).toThrow(/kotoplay: no episode list/)
    expect(() => parseShow({ anime: [] }, 'x')).toThrow(/kotoplay: no episode list/)
  })

  it('getStreams: the MegaPlay id of the episode, one server per CDN, one show request for sub and dub', async () => {
    const { fetcher, calls } = await site()
    const ks = createKotoPlay(fetcher)
    const r = await ks.getStreams(`${OP}/2`)
    expect(r.servers.map((s) => [s.name, s.upstream])).toEqual([
      ['Vidstream-2 (MegaPlay)', 'megaplay'],
      ['HD-1 (MegaPlay)', 'megaplay'],
    ])
    expect(r.servers[0]?.streams[0]?.headers.referer).toBe('https://megaplay.buzz/')
    const embed = calls.find((c) => c.url === 'https://megaplay.buzz/stream/s-2/2143/sub')
    expect(embed?.options.headers?.referer).toBe('https://kotoplay.to/')
    await ks.getStreams(`${OP}/2`, { audio: 'dub' })
    expect(calls.some((c) => c.url === 'https://megaplay.buzz/stream/s-2/2143/dub')).toBe(true)
    expect(calls.filter((c) => c.url.includes('/data/anime'))).toHaveLength(1)
  })

  it('getStreams: errors', async () => {
    const ks = createKotoPlay((await site(false)).fetcher)
    await expect(ks.getStreams(`${OP}/1180`, { audio: 'dub' })).rejects.toThrow(/kotoplay: no dub/)
    await expect(ks.getStreams(`${OP}/3`)).rejects.toThrow(/kotoplay: no sub/)
    await expect(ks.getStreams('nope')).rejects.toThrow(/kotoplay: bad episode id/)
    await expect(ks.getStreams('gone/1')).rejects.toThrow(/kotoplay: HTTP 404/)
    await expect(ks.getStreams(`${OP}/1`)).rejects.toThrow(/kotoplay: megaplay: not found/)
  })
})
