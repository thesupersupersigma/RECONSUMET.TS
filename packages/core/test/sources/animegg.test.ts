import { describe, expect, it } from 'vitest'
import { matchSource } from '../../src/match/index.ts'
import {
  createAnimegg,
  parseEmbed,
  parseEpisodePage,
  parseSearch,
  parseShow,
  searchText,
  spellings,
} from '../../src/sources/animegg/index.ts'
import { fakeFetcher, fixture } from '../helpers.ts'

const load = (name: string) => fixture(`sources/animegg/__fixtures__/${name}.html`)

async function site(embeds: Record<string, string> = {}) {
  const [search, show, none, episode, embed, empty] = await Promise.all(
    ['search', 'show', 'show-none', 'episode', 'embed', 'embed-empty'].map(load),
  )
  const body: Record<string, string | undefined> = {
    '/search/': search,
    '/series/sousou-no-frieren': show,
    '/series/nothing-here': none,
    '/sousou-no-frieren-episode-1': episode,
    '/embed/131519': embeds.sub ?? embed,
    '/embed/131769': embeds.dub ?? empty,
  }
  const list = (n: number) =>
    Array.from({ length: n }, (_, i) => `<strong>x ${i + 1}</strong></a><span class="btn-subbed"></li>`)
      .map((x) => `<a href="/x" class="anm_det_pop">${x}`)
      .join('')
  const spy: Record<string, number> = {
    '': 12,
    '-movie-code-white': 1,
    '-part-2': 13,
    '-season-2': 12,
    '-season-3': 13,
  }
  for (const [k, n] of Object.entries(spy)) body[`/series/spy-x-family${k}`] = `<h1>Spy</h1>${list(n)}`
  return fakeFetcher((u) => {
    const b = body[u.pathname]
    return b === undefined ? undefined : { body: b }
  })
}

describe('parsers', () => {
  it('search rows without the separate dub shows, and a search without results', async () => {
    const rows = parseSearch(await load('search'))
    expect(rows.map((r) => r.slug)).toEqual([
      'spy-x-family',
      'spy-x-family-part-2',
      'spy-x-family-season-2',
      'spy-x-family-movie-code-white',
      'spy-x-family-season-3',
    ])
    expect(rows[2]?.titles).toEqual(['Spy x Family Season 2', 'SPY×FAMILY Season 2'])
    expect(parseSearch(await load('search-empty'))).toEqual([])
    expect(() => parseSearch('<html></html>')).toThrow('animegg: no result list')
  })

  it('spellings of one title', () => {
    expect(spellings('Frieren beyond journeys end season 2')).toContain('Frieren beyond journeys end 2nd Season')
    expect(spellings('Haikyuu!! Second Season')).toContain('Haikyuu!! 2nd Season')
    expect(spellings('Jujutsu Kaisen (TV)')).toContain('Jujutsu Kaisen')
    expect(spellings('Fruits Basket (2019)')).toContain('Fruits Basket')
    expect(spellings('Spy x Family Part 2')).toContain('Spy × Family Part 2')
    expect(spellings('One Piece')).toEqual(['One Piece'])
  })

  it('searches the words before any punctuation, without the season', () => {
    expect(searchText("Frieren: Beyond Journey's End Season 2")).toBe('Frieren')
    expect(searchText('SPY×FAMILY Part 2')).toBe('SPY x FAMILY')
    expect(searchText('Re:Zero kara Hajimeru')).toBe('Re:Zero kara Hajimeru')
  })

  it('show: gaps stay, sub and dub come from the badges, an episode without badges is left out', async () => {
    const eps = parseShow(await load('show'))?.episodes ?? []
    expect(eps).toHaveLength(24)
    expect(eps[0]).toEqual({
      number: 1,
      title: undefined,
      page: 'sousou-no-frieren-episode-1',
      sub: true,
      dub: true,
    })
    expect(eps.map((e) => e.number)).not.toContain(21)
    expect(eps.at(-1)).toMatchObject({ number: 28, sub: true, dub: false })
  })

  it('show: double episodes, real titles, and no show at all', async () => {
    const eps = parseShow(await load('show-ranges'))?.episodes ?? []
    expect(eps.map((e) => `${e.number} ${e.title}`)).toEqual([
      "1 I'm Luffy! The Man Who's Gonna Be King of the Pirates!",
      '277 undefined',
      expect.stringMatching(/^278 /),
      '1180 undefined',
    ])
    expect(parseShow(await load('show-none'))).toBeNull()
  })

  it('adult genres are refused', async () => {
    const html = (await load('show')).replace('/genre/adventure', '/genre/hentai')
    const { fetcher } = fakeFetcher(() => ({ body: html }))
    await expect(createAnimegg(fetcher).getShow('x')).rejects.toThrow('animegg: no show x')
  })

  it('embed: own files only, best first; backup links are never used', async () => {
    expect(parseEmbed(await load('embed')).map((s) => s.quality)).toEqual(['1080p', '720p', '480p', '360p'])
    expect(parseEmbed(await load('embed-backup'))[0]).toEqual({
      url: 'https://www.animegg.org/play/550876/video.mp4',
      type: 'mp4',
      quality: '1080p',
      headers: { Referer: 'https://www.animegg.org/' },
    })
    expect(parseEmbed(await load('embed-empty'))).toEqual([])
    expect(() => parseEmbed('<html></html>')).toThrow('animegg: no video list')
    expect(parseEpisodePage(await load('episode'), 'dubbed')).toEqual(['131769'])
  })
})

describe('source', () => {
  const match = async (media: { id: number; title: unknown; episodes: number; format?: string }) => {
    const full = {
      idMal: null,
      synonyms: ['Spy x Family'],
      format: 'TV',
      status: 'FINISHED',
      seasonYear: 2022,
      ...media,
    }
    const deps = { media: async () => full as never, catalog: { get: async () => undefined } }
    const src = createAnimegg((await site()).fetcher)
    return (await matchSource(media.id, src, deps)).showId
  }
  const title = (romaji: string, english: string | null = null) => ({ romaji, english, native: null })

  it('search: titles, type and last episode of the rows that share the title', async () => {
    const r = await createAnimegg((await site()).fetcher).search('SPY×FAMILY Part 2')
    expect(r.map((x) => `${x.id} ${x.type} ${x.episodes}`)).toEqual([
      'spy-x-family TV 12',
      'spy-x-family-part-2 TV 13',
      'spy-x-family-season-2 TV 12',
      'spy-x-family-season-3 TV 13',
    ])
    expect(r[1]?.altTitles).not.toContain('SPY×FAMILY')
  })

  it('the strict match tells seasons, parts and unknown sequels apart', async () => {
    expect(await match({ id: 1001, title: title('SPY×FAMILY'), episodes: 12 })).toBe('spy-x-family')
    const part2 = { id: 1002, title: title('SPY×FAMILY Part 2', 'SPY x FAMILY Cour 2'), episodes: 13 }
    expect(await match(part2)).toBe('spy-x-family-part-2')
    const s2 = title('SPY×FAMILY 2nd Season')
    expect(await match({ id: 1003, title: s2, episodes: 12 })).toBe('spy-x-family-season-2')
    expect(await match({ id: 1004, title: title('SPY×FAMILY 4th Season'), episodes: 12 })).toBeNull()
    expect(await match({ id: 1005, title: title('SPY×FAMILY'), episodes: 11 })).toBeNull()
    expect(await match({ id: 1006, title: title('SPY×FAMILY'), episodes: 1, format: 'MOVIE' })).toBeNull()
    const movie = { title: title('SPY×FAMILY CODE: White'), episodes: 1, format: 'MOVIE' }
    expect(await match({ id: 1007, ...movie })).toBe('spy-x-family-movie-code-white')
    expect(await match({ id: 1008, ...movie, episodes: 12, format: 'TV' })).toBeNull()
    expect(await match({ id: 6956, title: title('SPY×FAMILY'), episodes: 12 })).toBeNull()
  })

  it('corrections: ranges and offsets, and an id has only one', () => {
    const c = createAnimegg(fakeFetcher(() => undefined).fetcher).corrections ?? {}
    expect(c[129608]).toEqual({ showId: 'the-big-o', episodeOffset: 13, episodeRange: [14, 26] })
    expect(c[146065]).toMatchObject({ episodeOffset: 0, episodeRange: [1, 12] })
    expect(c[5760]).toEqual({ showId: null })
  })

  it('getShow lists the ids episodeId makes', async () => {
    const src = createAnimegg((await site()).fetcher)
    const show = await src.getShow('sousou-no-frieren')
    expect(show.title).toBe('Sousou no Frieren')
    for (const e of show.episodes) expect(e.id).toBe(src.episodeId(show.id, e.number))
  })

  it('getStreams sub and dub', async () => {
    const { fetcher } = await site({ dub: await load('embed-backup') })
    const src = createAnimegg(fetcher)
    const sub = await src.getStreams('sousou-no-frieren/1')
    expect(sub.servers).toHaveLength(1)
    expect(sub.servers[0]).toMatchObject({ name: 'AnimeGG', upstream: 'animegg', subtitles: [] })
    expect(sub.servers[0]?.streams[0]?.url).toBe('https://www.animegg.org/play/445672/video.mp4')
    const dub = await src.getStreams('sousou-no-frieren/1', { audio: 'dub' })
    expect(dub.servers[0]?.streams.map((s) => s.quality)).toEqual(['1080p', '720p', '480p'])
  })

  it('errors: empty video list, no dub badge, unknown episode, bad id, no such show', async () => {
    const src = createAnimegg((await site()).fetcher)
    await expect(src.getStreams('sousou-no-frieren/1', { audio: 'dub' })).rejects.toThrow('animegg: no dub video')
    await expect(src.getStreams('sousou-no-frieren/28', { audio: 'dub' })).rejects.toThrow('animegg: no dub video')
    await expect(src.getStreams('sousou-no-frieren/99')).rejects.toThrow('animegg: no sub video')
    await expect(src.getStreams('../x/1')).rejects.toThrow('animegg: bad episode id')
    await expect(src.getShow('nothing-here')).rejects.toThrow('animegg: no show')
  })
})
