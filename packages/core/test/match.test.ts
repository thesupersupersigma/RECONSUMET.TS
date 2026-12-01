import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { AniListMedia } from '../src/anilist/client.ts'
import { createMatcher, fileMappingStore, matchSource, queriesFor, stripStructure } from '../src/match/index.ts'
import { normalizeTitle, parseTitle, similarity } from '../src/match/title.ts'
import type { Source } from '../src/sources/types.ts'
import { fixture, tempDir } from './helpers.ts'

describe('titles', () => {
  it('normalizes case, accents, punctuation and apostrophes', () => {
    expect(normalizeTitle('Frieren: Beyond Journey’s End')).toBe(normalizeTitle('frieren beyond journeys end'))
    expect(normalizeTitle('Pokémon')).toBe('pokemon')
  })

  it('treats season / part / cour / year markers as structure', () => {
    expect(parseTitle('Re:Zero kara Hajimeru Isekai Seikatsu 2nd Season Part 2')).toMatchObject({
      base: 're zero kara hajimeru isekai seikatsu',
      season: 2,
      part: 2,
    })
    expect(parseTitle('Spy x Family (2022)')).toMatchObject({ base: 'spy x family', year: 2022 })
    expect(parseTitle('Shingeki no Kyojin Season 3')).toMatchObject({ season: 3 })
    expect(parseTitle('Mushoku Tensei S2')).toMatchObject({ season: 2 })
    expect(parseTitle('Kaguya-sama: Cour 2').part).toBe(2)
    expect(parseTitle('Shingeki no Kyojin: The Final Season').base).toBe('shingeki no kyojin final')
  })

  it('similarity: identical 1, word-subset 0.8, unrelated low', () => {
    expect(similarity('one piece', 'one piece')).toBe(1)
    expect(similarity('gintama', 'gintama porori hen')).toBe(0.8)
    expect(similarity('naruto', 'bleach')).toBeLessThan(0.2)
  })

  it('broad queries strip the structure', () => {
    expect(stripStructure('Re:Zero kara Hajimeru Isekai Seikatsu 2nd Season Part 2')).toBe(
      'Re:Zero kara Hajimeru Isekai Seikatsu',
    )
    expect(stripStructure('Shingeki no Kyojin OVA')).toBe('Shingeki no Kyojin')
    expect(stripStructure('Spy x Family (2022)')).toBe('Spy x Family')
    const m = { title: { romaji: 'Gintama.: Porori-hen', english: 'Gintama.: Slip Arc', native: null } } as AniListMedia
    expect(queriesFor(m, ['Gintama. (2017)'])).toEqual([
      'Gintama.: Porori-hen',
      'Gintama.',
      'Gintama. (2017)',
      'Gintama.: Slip Arc',
    ])
  })
})

describe('createMatcher', () => {
  const media = async () => JSON.parse(await fixture('anilist/__fixtures__/media-119661.json')).data.Media

  it('caches mappings and lets overrides.json win', async () => {
    const dir = await tempDir()
    let searches = 0
    const source = {
      id: 'fake',
      search: async () => {
        searches++
        return [
          {
            id: 'abc',
            title: 'Re:Zero kara Hajimeru Isekai Seikatsu (2021)',
            altTitles: [],
            type: 'TV',
            year: 2021,
            episodes: 12,
          },
        ]
      },
      episodeId: (s: string, n: number) => `${s}/${n}`,
    } as unknown as Source
    const m = await media()
    const matcher = createMatcher({
      media: async () => m,
      catalog: { get: async () => undefined },
      store: fileMappingStore(dir),
    })

    const first = await matcher.match(119661, source)
    expect(first).toMatchObject({ showId: 'abc', episodeOffset: 0 })
    await matcher.match(119661, source)
    expect(searches).toBeGreaterThan(0)
    const before = searches
    await matcher.match(119661, source) // cached
    expect(searches).toBe(before)
    expect((await matcher.resolveEpisode(119661, 3, source)).episodeId).toBe('abc/3')

    await writeFile(
      join(dir, 'overrides.json'),
      JSON.stringify({ 'fake:119661': { showId: 'xyz', episodeOffset: 13, note: 'test' } }),
    )
    const o = await matcher.match(119661, source)
    expect(o).toMatchObject({ showId: 'xyz', episodeOffset: 13, reasons: ['manual override: test'] })
    expect((await matcher.resolveEpisode(119661, 1, source)).episodeId).toBe('xyz/14')

    await writeFile(join(dir, 'overrides.json'), JSON.stringify({ 'fake:119661': { showId: null } }))
    await expect(matcher.resolveEpisode(119661, 1, source)).rejects.toThrow(/no match/)
  })

  it('says "no match" instead of guessing below the threshold', async () => {
    const source = {
      id: 'fake',
      search: async () => [
        { id: 'x', title: 'Totally Different Show', altTitles: [], type: 'TV', year: 2021, episodes: 12 },
      ],
    }
    const m = await media()
    const matcher = createMatcher({
      media: async () => m,
      catalog: { get: async () => undefined },
      store: fileMappingStore(await tempDir()),
    })
    const r = await matcher.match(119661, source)
    expect(r.showId).toBeNull()
    expect(r.reasons[0]).toMatch(/scored .* < 0\.65/)
  })
})

it('a source correction beats search and lookup', async () => {
  const m = {
    id: 5,
    idMal: null,
    title: { romaji: 'X', english: null, native: null },
    synonyms: [],
    startDate: { year: 2024 },
  }
  const r = await matchSource(
    5,
    {
      id: 's',
      search: async () => [],
      corrections: { 5: { showId: 'merged', episodeOffset: 12, episodeRange: [13, 22] } },
    },
    { media: async () => m as unknown as AniListMedia, catalog: { get: async () => undefined } },
  )
  expect(r).toMatchObject({ showId: 'merged', episodeOffset: 12, episodeRange: [13, 22], confidence: 1 })
})

describe('sources keyed by ID', () => {
  const m = {
    id: 9,
    idMal: 99,
    title: { romaji: 'X', english: null, native: null },
    synonyms: [],
    startDate: { year: 2024 },
  } as unknown as AniListMedia
  const deps = { media: async () => m, catalog: { get: async () => undefined } }

  it('a MAL id on a search result is exact or nothing, like an AniList id', async () => {
    const hit = (malId: number) => ({ id: `mal${malId}`, title: 'X', altTitles: [], year: 2024, malId })
    const source = (...ids: number[]) => ({ id: 's', search: async () => ids.map(hit) })
    const named = { ...deps, media: async () => ({ ...m, title: { ...m.title, romaji: 'Some Show' } }) }
    expect((await matchSource(9, source(98, 99), named)).showId).toBe('mal99')
    expect((await matchSource(9, source(98), named)).showId).toBeNull()
  })

  it('lookup wins over a title search and gets both IDs; null falls back to searching', async () => {
    const asked: unknown[] = []
    const source = (hit: boolean) => ({
      id: 's',
      search: async () => [],
      lookup: async (ids: unknown) => {
        asked.push(ids)
        return hit ? { id: 'show9', title: 'X', altTitles: [] } : null
      },
    })
    expect(await matchSource(9, source(true), deps)).toMatchObject({ showId: 'show9', confidence: 1, episodeOffset: 0 })
    expect((await matchSource(9, source(false), deps)).showId).toBeNull()
    expect(asked[0]).toEqual({ anilistId: 9, malId: 99 })
  })
})

describe('sequels are not their first season', () => {
  const entry = (o: object) =>
    ({
      id: 2,
      idMal: null,
      synonyms: [],
      format: 'TV',
      status: 'NOT_YET_RELEASED',
      startDate: { year: null },
      ...o,
    }) as unknown as AniListMedia
  const run = async (m: AniListMedia, cands: object[], others: AniListMedia[] = []) =>
    matchSource(
      m.id,
      { id: 's', search: async () => cands.map((c) => ({ altTitles: [], type: 'TV', ...c })) as never },
      { media: async (id) => [m, ...others].find((x) => x.id === id) ?? null, catalog: { get: async () => undefined } },
    )

  it('an undated Season 2 whose synonyms hold the bare title does not match the bare show', async () => {
    const m = entry({
      title: { romaji: 'Bocchi the Rock! 2nd Season', english: null },
      synonyms: ['Bocchi the Rock!'],
      episodes: null,
    })
    expect((await run(m, [{ id: 's1', title: 'Bocchi the Rock!', year: 2022, episodes: 12 }])).showId).toBeNull()
  })

  it('Part 2 does not match the unmarked first part of the same year, unless the count says it is the same', async () => {
    const m = entry({
      title: { romaji: 'Show III Part 2', english: null },
      seasonYear: 2026,
      episodes: 12,
      status: 'RELEASING',
    })
    expect((await run(m, [{ id: 'p1', title: 'Show III', year: 2026, episodes: 13 }])).showId).toBeNull()
    expect((await run(m, [{ id: 'p2', title: 'Show III', year: 2026, episodes: 12 }])).showId).toBe('p2')
  })

  it('a merged run takes the offset whose episodes add up, not the first that is merely possible', async () => {
    const rel = (id: number) => ({ edges: [{ relationType: 'PREQUEL', node: { id, type: 'ANIME' } }] })
    const part = (id: number, n: string, pre?: number) =>
      entry({
        id,
        title: { romaji: `Science Future${n}`, english: null },
        seasonYear: 2025,
        episodes: id === 3 ? 13 : 12,
        status: 'FINISHED',
        ...(pre ? { relations: rel(pre) } : {}),
      })
    const p1 = part(1, '')
    const p2 = part(2, ' Part 2', 1)
    const p3 = part(3, ' Part 3', 2)
    const r = await run(p3, [{ id: 'all', title: 'Science Future', year: 2025, episodes: 37 }], [p1, p2])
    expect([r.showId, r.episodeOffset]).toEqual(['all', 24])
  })
})

describe('runs and queries', () => {
  const entry = (o: object) =>
    ({
      idMal: null,
      synonyms: [],
      format: 'TV',
      status: 'FINISHED',
      startDate: { year: null },
      ...o,
    }) as unknown as AniListMedia

  it('a run never starts in a season the candidate says it is not', async () => {
    const rel = (id: number) => ({ edges: [{ relationType: 'PREQUEL', node: { id, type: 'ANIME' } }] })
    const s2 = entry({ id: 2, title: { romaji: 'Show Season 2', english: null }, seasonYear: 2024, episodes: 12 })
    const s3 = entry({
      id: 3,
      title: { romaji: 'Show Season 3', english: null },
      seasonYear: 2025,
      episodes: 12,
      relations: rel(2),
    })
    const r = await matchSource(
      3,
      { id: 's', search: async () => [{ id: 's1', title: 'Show Season 1', altTitles: [], type: 'TV', episodes: 24 }] },
      { media: async (id) => [s2, s3].find((x) => x.id === id) ?? null, catalog: { get: async () => undefined } },
    )
    expect(r.showId).toBeNull()
  })

  it('a show without a season number does not match a Season 2 of another year', async () => {
    const m = entry({ id: 7, title: { romaji: 'Basket', english: null }, seasonYear: 2019, episodes: 25 })
    const run = (year: number) =>
      matchSource(
        7,
        {
          id: 's',
          search: async () => [{ id: 's2', title: 'Basket Season 2', altTitles: [], type: 'TV', year, episodes: 25 }],
        },
        { media: async (id) => (id === 7 ? m : null), catalog: { get: async () => undefined } },
      )
    expect((await run(2020)).showId).toBeNull()
    expect((await run(2019)).showId).toBe('s2') // arc-named seasons carry no number on AniList
  })

  it('a show without a part number does not match a Part 2 that only shares its year', async () => {
    const m = entry({ id: 11, title: { romaji: 'Grand Show', english: null }, seasonYear: 2025, episodes: 12 })
    const run = (episodes: number) =>
      matchSource(
        11,
        {
          id: 's',
          search: async () => [
            { id: 'p2', title: 'Grand Show Part 2', altTitles: [], type: 'TV', year: 2025, episodes },
          ],
        },
        { media: async (id) => (id === 11 ? m : null), catalog: { get: async () => undefined } },
      )
    expect((await run(13)).showId).toBeNull()
  })

  it('a show that has not aired matches nothing', async () => {
    const m = entry({
      id: 8,
      title: { romaji: 'Basket: The Next Arc', english: null },
      synonyms: ['Basket'],
      status: 'NOT_YET_RELEASED',
    })
    const source = {
      id: 's',
      search: async () => [{ id: 'old', title: 'Basket', altTitles: [], type: 'TV', year: 2019 }],
    }
    const deps = { media: async () => m, catalog: { get: async () => undefined } }
    expect((await matchSource(8, source, deps)).showId).toBeNull()
  })

  it('strict titles: only a full main title counts, with nothing contradicting it', async () => {
    const m = entry({
      id: 9,
      title: { romaji: 'Haikyuu TO THE TOP 2nd Season', english: null },
      synonyms: ['Haikyuu'],
      seasonYear: 2020,
      episodes: 12,
    })
    const prequel = entry({ id: 10, title: { romaji: 'Haikyuu', english: null }, seasonYear: 2014, episodes: 25 })
    const run = async (target: AniListMedia, title: string, episodes?: number) => {
      const cand = { id: 'c', title, altTitles: [], episodes }
      const source = { id: 's', strictTitles: true, search: async () => [cand] }
      const deps = {
        media: async (id: number) => [m, prequel].find((x) => x.id === id) ?? null,
        catalog: { get: async () => undefined },
      }
      return (await matchSource(target.id, source, deps)).showId
    }
    expect(await run(m, 'Haikyuu', 12)).toBeNull() // a synonym
    expect(await run(m, 'Haikyuu TO THE TOP', 25)).toBeNull()
    expect(await run(m, 'Haikyuu!! To the Top 2nd Season', 12)).toBe('c')
    expect(await run(m, 'Haikyuu!! To the Top 2nd Season', 10)).toBe('c') // gaps on the site
    expect(await run(prequel, 'Haikyuu', 62)).toBeNull() // more episodes than the show has: another one
  })

  it('the full English title always gets a query, also when romaji fills the list', () => {
    const m = {
      title: { romaji: 'Shingeki no Kyojin: The Final Season', english: 'Attack on Titan Final Season', native: null },
    } as AniListMedia
    const q = queriesFor(m, ['Shingeki no Kyojin: The Final Season (2020)'])
    expect(q).toHaveLength(4)
    expect(q).toContain('Attack on Titan Final Season')
  })
})
