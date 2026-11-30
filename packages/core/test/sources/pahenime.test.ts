import { describe, expect, it } from 'vitest'
import { audioIndex, createPahenime, type Detail, toResults, withNewest } from '../../src/sources/pahenime/index.ts'
import { fakeFetcher, fixture } from '../helpers.ts'

const load = async (name: string) => JSON.parse(await fixture(`sources/pahenime/__fixtures__/${name}.json`))
const shows: Detail[] = await load('shows')
const byName = (name: string) => shows.find((d) => d.series.name === name) as Detail
const results = (name: string, all = shows) => toResults(byName(name), all)
const SPY = '2b2127db-60ba-47b6-b9af-97e8627a61ff'
const KUSURIYA_3 = '1f462fcc-0e95-46f4-af38-30c3a129550f'

const routes = {
  '/api/search': JSON.stringify(await load('search')),
  '/api/anime': JSON.stringify(await load('feed')),
}
const json = (body: string) => ({ body, headers: { 'content-type': 'application/json' } })

function site(overrides: Record<string, string> = {}) {
  return fakeFetcher((url, options) => {
    const path = url.pathname
    const own = { ...routes, ...overrides }[path]
    if (own) return json(own)
    const show = shows.find((d) => path === `/api/anime/${d.series.uuid}`)
    if (show) return json(JSON.stringify(show))
    if (path.startsWith('/stream/start/')) {
      if (options.headers?.['x-requested-with'] !== 'XMLHttpRequest') return { status: 403, body: 'Forbidden' }
      const { quality, audioIndex: audio } = JSON.parse(String(options.body))
      const id = path.split('/').pop()
      return json(
        JSON.stringify({ streamUrl: `https://black-box-1.example/streams/${id}/${quality}_a${audio}/index.png` }),
      )
    }
    return undefined
  })
}

async function episodeSite(overrides: Record<string, string> = {}) {
  const id = byName('SPY×FAMILY + Cour 2').episodes.find((e) => e.episode_number === '13')?.id
  return {
    id,
    ...site({
      [`/stream/metadata/${id}`]: JSON.stringify(await load('metadata')),
      [`/api/episode/${id}`]: JSON.stringify(await load('episode')),
      ...overrides,
    }),
  }
}

describe('Pahenime results', () => {
  it('a plain show carries its AniList id', () => {
    expect(results('Sousou no Frieren')).toMatchObject([{ anilistId: 154587, episodes: 28, type: 'TV', year: 2023 }])
  })

  it('two cours in one entry become two shows; only the first is certain', () => {
    const [first, second] = results('SPY×FAMILY + Cour 2')
    expect(first).toMatchObject({ id: `${SPY}~1-12`, title: 'SPY×FAMILY', episodes: 12, anilistId: 140960 })
    expect(second).toMatchObject({ id: `${SPY}~13-25`, title: 'SPY×FAMILY Season 1 Part 2', episodes: 13 })
    expect(second?.anilistId).toBeUndefined()
  })

  it('three cours in one entry: only the first is offered', () => {
    const r = results('Dr. STONE Science Future')
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ episodes: 12, anilistId: 172019 })
  })

  it('continued numbering is accepted when the earlier seasons add up', () => {
    expect(results('Kusuriya no Hitorigoto 3rd Season')).toMatchObject([
      { id: `${KUSURIYA_3}~49-60`, anilistId: 195516, episodes: 12 },
    ])
    expect(results('SPY×FAMILY Season 3')[0]?.id).toMatch(/~38-50$/)
    const without = shows.filter((d) => d.series.name !== 'Kusuriya no Hitorigoto 2nd Season')
    expect(results('Kusuriya no Hitorigoto 3rd Season', without)).toEqual([])
  })

  it('drops entries whose link or numbering is wrong', () => {
    expect(results('SPY×FAMILY')).toEqual([]) // episodes 13-25 linked to the first cour
    expect(results('Mob Psycho 100 II')).toEqual([]) // the folder is season 3
    expect(results('One Piece Season 09')).toEqual([]) // linked to a movie
    expect(results('Mushoku Tensei Jobless Reincarnation Season 02')).toEqual([]) // episode 0 missing
  })

  it("numbers a movie 1, whatever the site's number", () => {
    expect(byName('Majo no Takkyuubin').episodes[0]?.episode_number).toBe('1989')
    expect(results('Majo no Takkyuubin')).toMatchObject([{ anilistId: 512, episodes: 1, type: 'MOVIE' }])
  })

  it('places episode 0 only when AniList counts it, and refuses an unexplained gap of one', () => {
    const frieren = byName('Sousou no Frieren')
    const renumber = (by: number, count: number): Detail => ({
      ...frieren,
      episodes: frieren.episodes.slice(0, count).map((e, i) => ({ ...e, episode_number: String(i + by) })),
    })
    expect(toResults(renumber(0, 28), [])[0]?.id).toMatch(/~0-27$/)
    expect(toResults(renumber(0, 20), [])).toEqual([])
    expect(toResults(renumber(1, 27), [])).toEqual([])
    expect(toResults({ ...frieren, series: { ...frieren.series, genre: 'Hentai' } }, [])).toEqual([])
  })

  it('a newer version of an episode wins', () => {
    const d = byName('SPY×FAMILY Season 3')
    expect(d.episodes.map((e) => e.episode_number)).toContain('47v2')
    expect(results('SPY×FAMILY Season 3')[0]?.episodes).toBe(13)
  })
})

describe('Pahenime source', () => {
  it('search reads every close result before naming it', async () => {
    const { fetcher, calls } = site({
      ...Object.fromEntries(
        (await load('search')).map((r: { id: string }) => [
          `/api/anime/${r.id}`,
          JSON.stringify(
            shows.find((d) => d.series.uuid === r.id) ?? { series: { uuid: r.id, name: '' }, episodes: [] },
          ),
        ]),
      ),
    })
    const r = await createPahenime(fetcher).search('SPY×FAMILY')
    expect(r.map((x) => x.anilistId)).toEqual(expect.arrayContaining([140960, 158927, 177937]))
    expect(calls[0]?.url).toContain('/api/search?q=SPY%C3%97FAMILY')
    expect(calls.length).toBeLessThan(11)
  })

  it('getShow lists a slice from 1, with episodeId() ids', async () => {
    const source = createPahenime(site().fetcher)
    const show = await source.getShow(`${SPY}~13-25`)
    expect(show.episodes.map((e) => e.number)).toEqual([...Array(13)].map((_, i) => i + 1))
    expect(show.episodes[0]).toMatchObject({ sub: true, dub: true })
    for (const e of show.episodes) expect(source.episodeId(show.id, e.number)).toBe(e.id)
  })

  it('adds the newest episode of an airing show from the feed', async () => {
    const show = await createPahenime(site().fetcher).getShow(`${KUSURIYA_3}~49-60`)
    expect(show.episodes.map((e) => e.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9])
    const d = byName('Kusuriya no Hitorigoto 3rd Season')
    expect(withNewest(d, { id: KUSURIYA_3, latest_episode: '56', latest_episode_id: 'x' })).toBe(d)
  })

  it('survives a broken feed', async () => {
    const show = await createPahenime(site({ '/api/anime': 'oops' }).fetcher).getShow(`${KUSURIYA_3}~49-60`)
    expect(show.episodes).toHaveLength(8)
  })

  it('getStreams: sub, with disguise bytes and intro/outro', async () => {
    const { fetcher, id } = await episodeSite()
    const { servers } = await createPahenime(fetcher).getStreams(`${SPY}~13-25/1`)
    expect(servers).toHaveLength(1)
    expect(servers[0]).toMatchObject({ upstream: 'pahenime', subtitles: [], intro: { start: 0 } })
    expect(servers[0]?.streams).toEqual([
      {
        url: `https://black-box-1.example/streams/${id}/1080p_a0/index.png`,
        type: 'hls',
        quality: '1080p',
        headers: {},
        skip: { playlist: 8, segment: 20 },
      },
    ])
  })

  it('getStreams: the dub is the English track', async () => {
    const { fetcher } = await episodeSite()
    const { servers } = await createPahenime(fetcher).getStreams(`${SPY}~13-25/1`, { audio: 'dub' })
    expect(servers[0]?.streams[0]?.url).toContain('/1080p_a1/')
  })

  it('picks audio tracks', () => {
    expect(audioIndex([], 'sub')).toBe(0)
    expect(audioIndex([], 'dub')).toBeNull()
    expect(audioIndex([{ index: 0, lang: 'eng' }], 'sub')).toBeNull()
    expect(audioIndex([{ index: 0, lang: 'eng' }, { index: 1, lang: 'jpn' }], 'sub')).toBe(1) // biome-ignore format: one line
  })

  it('falls back to 720p', async () => {
    const { id } = await episodeSite()
    const { fetcher } = await episodeSite({
      [`/stream/metadata/${id}`]: JSON.stringify({ resolutions: [{ quality: '720p' }], audioTracks: [] }),
    })
    const source = createPahenime(fetcher)
    expect((await source.getStreams(`${SPY}~13-25/1`)).servers[0]?.streams[0]?.url).toContain('/720p_a0/')
    await expect(source.getStreams(`${SPY}~13-25/1`, { audio: 'dub' })).rejects.toThrow('pahenime: no dub audio')
  })

  it('reports bad ids, unknown episodes and site errors', async () => {
    const source = createPahenime(site().fetcher)
    await expect(source.getShow('../x')).rejects.toThrow('pahenime: bad show id')
    await expect(source.getStreams(`${SPY}~13-25/99`)).rejects.toThrow('pahenime: no episode')
    await expect(source.getShow('00000000-0000-4000-8000-000000000000')).rejects.toThrow('pahenime: HTTP 404')
  })
})
