import { describe, expect, it } from 'vitest'
import { matchSource } from '../../src/match/index.ts'
import {
  createAnimeHeaven,
  parseGate,
  parseSearch,
  parseShowPage,
  searchText,
  toResult,
} from '../../src/sources/animeheaven/index.ts'
import { fakeFetcher, fixture } from '../helpers.ts'

const load = (name: string) => fixture(`sources/animeheaven/__fixtures__/${name}.html`)
const page = async (id: string) => parseShowPage(await load(`show-${id}`))
const result = async (id: string) => toResult(id, await page(id))
const ids = ['yyfp6', 'b3g0f', 'ojfp5', 'cgw1v', 'ixx42', 'yvdz3', '524m8', '7u6me']
const shows = new Map(await Promise.all(ids.map(async (id) => [id, await load(`show-${id}`)] as const)))
const key = (await page('b3g0f')).keys.get(1) as string
const gate = await load('gate')
const searchPage = await load('search')
const MP4 = new Uint8Array([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d])

function site(files: (host: string) => { status: number; body: string | Uint8Array } | undefined = () => undefined) {
  return fakeFetcher((url, options) => {
    if (url.pathname === '/search.php') return { body: searchPage }
    if (url.pathname === '/anime.php') {
      const body = shows.get(url.search.slice(1))
      return body ? { body } : undefined
    }
    if (url.pathname === '/gate.php') return { body: options.headers?.cookie === `key=${key}` ? gate : '<html>' }
    if (url.pathname === '/video.mp4') return files(url.host)
    return undefined
  })
}

describe('AnimeHeaven pages', () => {
  it('search results', () => {
    const found = parseSearch(searchPage)
    expect(found.map((r) => r.id)).toEqual(['yyfp6', 'b3g0f', 'ojfp5', 'cgw1v', 'ixx42'])
    expect(found[1]?.title).toBe('SPY x FAMILY: Part II')
  })

  it('searches for the longest plain piece of a title', () => {
    expect(searchText('SPY×FAMILY Part 2')).toBe('SPYxFAMILY')
    expect(searchText('Re:Zero kara Hajimeru Isekai Seikatsu 2nd Season')).toBe('Zero kara Hajimeru Isekai Seikatsu')
    expect(searchText('[Oshi no Ko]')).toBe('Oshi no Ko')
    expect(searchText('Kuroshitsuji II')).toBe('Kuroshitsuji')
    expect(searchText('K-ON!')).toBe('K-ON!')
  })

  it('tells seasons, parts and movies apart', async () => {
    expect(await result('b3g0f')).toMatchObject({ title: 'SPY x FAMILY: Part 2', type: 'TV', year: 2022, episodes: 13 })
    expect(await result('cgw1v')).toMatchObject({ type: 'MOVIE', year: 2023, episodes: 1 })
    expect((await result('4ltin')).altTitles).toContain('Is It Wrong to Try to Pick Up Girls in a Dungeon? Season 2')
    expect((await result('mbsa5')).title).toBe("The Ancient Magus' Bride Season 2: Part 2")
    expect((await result('524m8')).type).toBe('TV') // three movies in one entry
    const jjk = await result('dcsxf')
    expect(jjk).toMatchObject({ title: 'Sorcery Fight 0', type: 'MOVIE' })
    expect(jjk.altTitles).toContain('Jujutsu Kaisen 0')
  })

  it('reads episode numbers', async () => {
    const numbers = async (id: string) => [...(await page(id)).keys.keys()].sort((a, b) => a - b)
    expect(await numbers('1ht8d')).toEqual([1, 130, 1033, 1180])
    expect(await numbers('yvdz3')).toEqual([...Array(13).keys()]) // "0.0" is episode 0
    expect(await numbers('9klyz')).toEqual([9, 10]) // 11 is an OVA past the count of 10
    const uncensored = await load('show-a3v5y')
    expect(uncensored).toContain('>12un<')
    expect(await numbers('a3v5y')).toEqual([...Array(12).keys()].map((n) => n + 1))
    expect((await page('a3v5y')).keys.get(12)).toBe(
      uncensored.match(/id ="([0-9a-f]{32})"(?:(?! id =")[\s\S])*?>12</)?.[1],
    )
    const v2 = await load('show-pnz3r')
    expect((await page('pnz3r')).keys.get(8)).toBe(v2.match(/id ="([0-9a-f]{32})"(?:(?! id =")[\s\S])*?>8v2</)?.[1])
  })

  it('a page without a title is an error', () => {
    expect(() => parseShowPage('<html>')).toThrow('animeheaven: not a show page')
  })

  it('ignores the decoy video and other files', () => {
    expect(gate).toMatch(/^<!-- <video><source/)
    const urls = parseGate(gate, key)
    expect(urls).toHaveLength(3)
    expect(new Set(urls.map((u) => new URL(u).host)).size).toBe(3)
    expect(urls.every((u) => u.includes(`?${key}&`))).toBe(true)
    expect(parseGate(gate, '0'.repeat(32))).toEqual([])
  })
})

describe('AnimeHeaven matching', () => {
  const media = (id: number, romaji: string, english: string, episodes: number, year: number, format = 'TV') => ({
    id,
    idMal: null,
    title: { romaji, english, native: null },
    synonyms: [],
    format,
    episodes,
    status: 'FINISHED',
    season: null,
    seasonYear: year,
    startDate: { year, month: null, day: null },
    endDate: { year, month: null, day: null },
    duration: null,
    nextAiringEpisode: null,
  })
  const match = async (m: ReturnType<typeof media>) =>
    matchSource(m.id, createAnimeHeaven(site().fetcher), {
      media: async () => m,
      catalog: { get: async () => undefined },
    })

  it('season 1, split cour, season 2, season 3 and the movie each get their own entry', async () => {
    expect((await match(media(140960, 'SPY×FAMILY', 'SPY x FAMILY', 12, 2022))).showId).toBe('yyfp6')
    expect(await match(media(142838, 'SPY×FAMILY Part 2', 'SPY x FAMILY Cour 2', 13, 2022))).toMatchObject({
      showId: 'b3g0f',
      episodeOffset: 0,
    })
    expect((await match(media(158927, 'SPY×FAMILY Season 2', 'SPY x FAMILY Season 2', 12, 2023))).showId).toBe('ojfp5')
    expect((await match(media(177937, 'SPY×FAMILY Season 3', 'SPY x FAMILY Season 3', 13, 2025))).showId).toBe('ixx42')
    const movie = media(158928, 'SPY×FAMILY CODE: White', 'SPY x FAMILY CODE: White', 1, 2023, 'MOVIE')
    expect((await match(movie)).showId).toBe('cgw1v')
  })

  it('corrections: episode 0 and movies in one entry', async () => {
    const m = await match(media(146065, 'Mushoku Tensei II: Isekai Ittara Honki Dasu', '', 13, 2023))
    expect(m).toMatchObject({ showId: 'yvdz3', episodeOffset: 0, episodeRange: [1, 12] })
    const heroes = await match(media(108553, 'Boku no Hero Academia THE MOVIE', '', 1, 2019, 'MOVIE'))
    expect(heroes).toMatchObject({ showId: '524m8', episodeOffset: 1, episodeRange: [2, 2] })
  })
})

describe('AnimeHeaven source', () => {
  it('search reads every result, and asks only once', async () => {
    const { fetcher, calls } = site()
    const source = createAnimeHeaven(fetcher)
    expect(await source.search('SPY x FAMILY')).toHaveLength(5)
    await source.search('SPY x FAMILY Part 2')
    expect(calls).toHaveLength(6)
  })

  it('getShow lists episodes with episodeId() ids', async () => {
    const source = createAnimeHeaven(site().fetcher)
    const show = await source.getShow('b3g0f')
    expect(show.episodes.map((e) => e.number)).toEqual([...Array(13).keys()].map((n) => n + 1))
    expect(show.episodes[0]).toEqual({ number: 1, id: 'b3g0f/1', sub: true, dub: false })
    for (const e of show.episodes) expect(source.episodeId(show.id, e.number)).toBe(e.id)
  })

  it('getStreams returns the servers that really have the file, in order', async () => {
    const { fetcher, calls } = site((host) => (host.startsWith('ct.') ? undefined : { status: 206, body: MP4 }))
    const { servers } = await createAnimeHeaven(fetcher).getStreams('b3g0f/1')
    expect(servers.map((s) => s.name)).toEqual(['AnimeHeaven', 'AnimeHeaven 2'])
    expect(servers[0]).toEqual({
      name: 'AnimeHeaven',
      upstream: 'animeheaven',
      streams: [{ url: parseGate(gate, key)[0], type: 'mp4', quality: '720p', headers: {} }],
      subtitles: [],
    })
    expect(new URL(servers[1]?.streams[0]?.url as string).host).toBe('ck.animeheaven.me')
    expect(calls.filter((c) => c.options.headers?.range)).toHaveLength(3)
  })

  it('a deleted file, or one that is not an MP4, is an error', async () => {
    await expect(createAnimeHeaven(site().fetcher).getStreams('b3g0f/1')).rejects.toThrow('animeheaven: no server has')
    const html = site(() => ({ status: 206, body: '<html><body>gone' })).fetcher
    await expect(createAnimeHeaven(html).getStreams('b3g0f/1')).rejects.toThrow('animeheaven: no server has')
  })

  it('reports bad ids, missing episodes, empty shows, dubs and site errors', async () => {
    const source = createAnimeHeaven(site().fetcher)
    await expect(source.getShow('../x')).rejects.toThrow('animeheaven: bad show id')
    await expect(source.getShow('7u6me')).rejects.toThrow('animeheaven: the site has no videos')
    await expect(source.getShow('zzzzz')).rejects.toThrow('animeheaven: HTTP 404')
    await expect(source.getStreams('b3g0f/x')).rejects.toThrow('animeheaven: bad episode id')
    await expect(source.getStreams('b3g0f/99')).rejects.toThrow('animeheaven: no episode')
    await expect(source.getStreams('b3g0f/1', { audio: 'dub' })).rejects.toThrow('animeheaven: no dubs')
  })
})
