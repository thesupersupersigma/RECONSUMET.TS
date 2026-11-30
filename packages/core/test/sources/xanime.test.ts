import { describe, expect, it } from 'vitest'
import {
  createXanime,
  isAdult,
  moreComplete,
  parseEpisodes,
  parseSearch,
  parseServers,
  parseSubtitles,
  pickById,
} from '../../src/sources/xanime/index.ts'
import { type FakeRoute, fakeFetcher, fixture } from '../helpers.ts'

const fx = (name: string) => fixture(`sources/xanime/__fixtures__/${name}`)
const json = async (name: string) => JSON.parse(await fx(name))
const [search, lookup, show, episodes] = await Promise.all(
  ['search.json', 'lookup.json', 'show.json', 'episodes.json'].map(json),
)
const [master, variant] = await Promise.all(['master.m3u8', 'variant.m3u8'].map(fx))
const animes = search.s.items.map((i: { data: unknown }) => i.data)
const sources = (key: string) =>
  episodes[key].items[0].data.sourcesNode_list.map((s: { data: unknown }) => s.data) as Parameters<
    typeof parseServers
  >[0]

/** Answers API calls by what the query asks for; `host` answers the video hosts. */
const api = (reply: (query: string) => unknown, host: FakeRoute = () => undefined) =>
  fakeFetcher((url, options) => {
    if (url.hostname !== 'xanime.me') return host(url, options)
    if (options.method !== 'POST') return { body: '<html></html>' }
    return { body: JSON.stringify({ data: reply(JSON.parse(String(options.body)).query) }) }
  })

describe('Xanime parsers', () => {
  it('search: ids, years, AniList id only where the site has one', () => {
    const r = parseSearch(search.s)
    expect(r.find((x) => x.id === '98604')).toMatchObject({ anilistId: 154587, type: 'TV', year: 2023, episodes: 28 })
    expect(r.find((x) => x.id === '100016')).toMatchObject({
      title: 'Sousou no Frieren 2nd Season',
      anilistId: undefined,
    })
    expect(r.find((x) => x.id === '98604')?.altTitles).toContain('Sousou no Frieren')
  })

  it('search: no flagged titles, none with only a MAL id, none without files', () => {
    expect(search.adult.items.some((i: { data: Parameters<typeof isAdult>[0] }) => isAdult(i.data))).toBe(true)
    const ids = parseSearch(search.adult).map((r) => r.id)
    for (const { data } of search.adult.items) if (data.info_meta_rating_nsfw) expect(ids).not.toContain(data.ani_id)
    expect(parseSearch(lookup.mal)).toEqual([])
    const empty = { ...animes[0], info_sou_counts: { sub: null, dub: null } }
    expect(parseSearch({ items: [{ data: empty }] })).toEqual([])
    expect(isAdult({ ...animes[0], info_meta_genre: ['hentai'] })).toBe(true)
  })

  it('pickById: AniList id, else a MAL hit that has no AniList id', () => {
    expect(pickById(lookup.al, null, 182255)?.ani_id).toBe('94436')
    expect(pickById({ items: [] }, lookup.mal, 20958)?.ani_id).toBe('92946')
    const other = { items: [{ data: { ...lookup.mal.items[0].data, al_id: '1' } }] }
    expect(pickById(null, other, 20958)).toBeUndefined()
  })

  it('moreComplete: only the same show without ids and with more files', () => {
    const entry = lookup.al.items[0].data
    const twin = animes.find((a: { ani_id: string }) => a.ani_id === '100016')
    expect(moreComplete(entry, animes).ani_id).toBe('100016')
    for (const wrong of [
      { al_id: '1' },
      { ani_id_mal: '1' },
      { info_meta_year: '2023' },
      { info_meta_type: ['ONA'] },
      { info_title: 'Another show' },
      { info_sou_counts: { sub: { downloaded: 3 }, dub: null } },
    ]) {
      expect(moreComplete(entry, [{ ...twin, ...wrong }]).ani_id).toBe('94436')
    }
  })

  it('episodes: numbers with gaps, sub and dub per episode', () => {
    const list = parseEpisodes([show.p1], '94436')
    expect(list.map((e) => e.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 10])
    expect(list[0]).toEqual({ number: 1, title: undefined, id: '94436/1', sub: true, dub: true })
    expect(list.at(-1)).toMatchObject({ id: '94436/10', sub: false, dub: true })
  })

  it('subtitles: ASS instead of its VTT twin, no thumbnails, one default', () => {
    const subs = parseSubtitles(sources('soft')[0]?.track)
    expect(subs.map((s) => [s.lang, s.format, s.default])).toEqual([
      ['en', 'ass', true],
      ['pt', 'ass', false],
      ['ar', 'ass', false],
    ])
    const t = (label: string, file: string) => ({
      label,
      kind: 'captions',
      default: false,
      trackPath: `https://h/${file}`,
    })
    expect(parseSubtitles([t('Arabic', 'a.vtt'), t('English', 'b.vtt'), t('Odd', 'c.sup')])).toMatchObject([
      { lang: 'ar', default: false },
      { lang: 'en', default: true },
    ])
  })

  it('servers: soft subs before hardsubs', () => {
    expect(parseServers(sources('soft'), 'sub')[0]).toMatchObject({
      name: 'Xanime Vidstream-2',
      upstream: 'xanime',
      intro: { start: 142, end: 232 },
    })
    const hard = parseServers(sources('hard'), 'sub')
    expect(hard.map((s) => s.name)).toEqual(['Xanime Vidplay (hardsub)'])
    expect(hard[0]?.intro).toBeUndefined()
    const both = parseServers([...sources('hard'), ...sources('soft')], 'sub')
    expect(both.map((s) => s.name)).toEqual(['Xanime Vidstream-2', 'Xanime Vidplay (hardsub)'])
  })
})

describe('Xanime source', () => {
  it('lookup asks by both ids and prefers the complete duplicate', async () => {
    const { fetcher, calls } = api((q) => (q.includes('al_id:"182255"') ? lookup : { w0: search.s }))
    const r = await createXanime(fetcher).lookup?.({ anilistId: 182255, malId: 59978 })
    expect(r).toMatchObject({ id: '100016', anilistId: 182255, episodes: 10 })
    expect(String(calls[0]?.options.body)).toContain('mal_id')
    expect(calls).toHaveLength(2)
  })

  it('lookup: null when the site has neither id, or only a flagged entry', async () => {
    const none = createXanime(api(() => ({ al: { items: [] }, mal: { items: [] } })).fetcher)
    expect(await none.lookup?.({ anilistId: 1, malId: 1 })).toBeNull()
    const data = { ...lookup.al.items[0].data, info_meta_rating_nsfw: true }
    const adult = createXanime(api(() => ({ al: { items: [{ data }] } })).fetcher)
    expect(await adult.lookup?.({ anilistId: 182255 })).toBeNull()
  })

  it('getShow: every page, the later ones in one request, ids like episodeId()', async () => {
    const { fetcher, calls } = api((q) =>
      q.includes('get_q02')
        ? { ...show, p1: { ...show.p1, paging: { pages: 3 } } }
        : { p2: { paging: { pages: 3 }, items: [] }, p3: { paging: { pages: 3 }, items: show.p1.items.slice(0, 1) } },
    )
    const source = createXanime(fetcher)
    const r = await source.getShow('94436')
    expect(r).toMatchObject({ id: '94436', anilistId: 182255, title: 'Frieren: Beyond Journey’s End Season 2' })
    expect(r.episodes).toHaveLength(10)
    expect(r.episodes.at(-1)?.id).toBe(source.episodeId('94436', 10))
    expect(calls).toHaveLength(2)
  })

  it('getStreams: one request when the numbering has no gap', async () => {
    const { fetcher, calls } = api(() => ({ e: episodes.hard }))
    const { servers } = await createXanime(fetcher).getStreams('88514/1000')
    expect(servers[0]?.streams[0]).toMatchObject({ type: 'hls', quality: 'auto', headers: {} })
    expect(servers[0]?.streams[0]?.url).toContain('/media/s3v/')
    expect(calls).toHaveLength(1)
    const dub = await createXanime(fetcher).getStreams('88514/1000', { audio: 'dub' })
    expect(dub.servers.map((s) => s.name)).toEqual(['Xanime Vidplay'])
  })

  it('getStreams: looks the position up when episodes are missing', async () => {
    const { fetcher } = api((q) =>
      q.includes('page:9)') || q.includes('page:9}')
        ? { e: episodes.ep10 }
        : q.startsWith('{e:')
          ? { e: { paging: { pages: 9 }, items: [] } }
          : { p1: show.p1 },
    )
    const source = createXanime(fetcher)
    expect((await source.getStreams('94436/10', { audio: 'dub' })).servers).toHaveLength(1)
    await expect(source.getStreams('94436/10')).rejects.toThrow('xanime: no sub for 94436/10')
    await expect(source.getStreams('94436/9')).rejects.toThrow('xanime: no episode 9 in show 94436')
  })

  it('getStreams: leaves out s6v copies whose segments were never stored', async () => {
    const host =
      (segment: number, playlist = 200): FakeRoute =>
      (url) => {
        if (url.pathname.endsWith('a-master.m3u8')) return { body: master as string, status: playlist }
        if (url.pathname.endsWith('.ico')) return { body: variant as string }
        return { status: segment, body: 'x' }
      }
    const reply = () => ({ e: episodes.mixed })
    const ok = api(reply, host(206))
    expect((await createXanime(ok.fetcher).getStreams('88514/1', { audio: 'dub' })).servers).toHaveLength(1)
    expect(ok.calls.at(-1)).toMatchObject({
      url: expect.stringMatching(/\/seg-2-f1-v1-a1\.gif$/),
      options: { untrusted: true, headers: { range: 'bytes=0-0' } },
    })
    for (const bad of [host(404), host(206, 404)]) {
      const broken = createXanime(api(reply, bad).fetcher)
      await expect(broken.getStreams('88514/1', { audio: 'dub' })).rejects.toThrow(
        'xanime: no complete dub for 88514/1',
      )
      expect((await broken.getStreams('88514/1')).servers).toHaveLength(1) // the s3v sub copy isn't checked
    }
  })

  it('errors: bad ids, unknown show, HTTP and GraphQL errors', async () => {
    const source = createXanime(api(() => ({ show: { data: null }, p1: { paging: { pages: 0 }, items: [] } })).fetcher)
    await expect(source.getShow('1"){x}')).rejects.toThrow('xanime: bad show id')
    await expect(source.getStreams('abc/1')).rejects.toThrow('xanime: bad show id')
    await expect(source.getStreams('1/x')).rejects.toThrow('xanime: bad episode id')
    await expect(source.getShow('999999')).rejects.toThrow('xanime: no show 999999')
    const down = createXanime(fakeFetcher(() => ({ status: 502, body: '' })).fetcher)
    await expect(down.search('x')).rejects.toThrow('xanime: HTTP 502')
    const gql = createXanime(fakeFetcher(() => ({ body: '{"errors":[{"message":"nope"}]}' })).fetcher)
    await expect(gql.search('x')).rejects.toThrow('xanime: nope')
  })
})
