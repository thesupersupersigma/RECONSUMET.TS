import { describe, expect, it } from 'vitest'
import { parseEchoVideo } from '../../src/extractors/echovideo.ts'
import { aniwaves, createAniWaves, parseSearch, parseTooltip, slugFits } from '../../src/sources/aniwaves/index.ts'
import { type FakeReply, fakeFetcher, fixture } from '../helpers.ts'

const file = (name: string) => fixture(`sources/aniwaves/__fixtures__/${name}`)
const [search, gintama, tooltip, episodes, servers, sourcesText] = await Promise.all(
  ['search.html', 'search-gintama.html', 'tooltip.html', 'episodes.json', 'servers.json', 'sources.json'].map(file),
)
const sources = JSON.parse(sourcesText as string)
const master =
  '#EXTM3U\n#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio",NAME="Japanese",LANGUAGE="jpn",DEFAULT=YES,URI="/cdn/1"\n' +
  '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio",NAME="English",LANGUAGE="eng",DEFAULT=NO,URI="/cdn/2"\n'
const name = (jp: string, en: string) =>
  `<div class="title d-title" data-jp="${jp}">${en}</div><div><span>Aired :</span><span>Oct 3, 2026 to ?</span></div>`

function setup(routes: Record<string, FakeReply> = {}) {
  const { fetcher, calls } = fakeFetcher((u) => {
    const known = routes[u.pathname]
    if (known) return known
    if (u.pathname === '/ajax/server/list') return { body: servers as string }
    if (u.pathname === '/ajax/sources') {
      const url = `https://play.vhscdn.to/embed-1/${u.searchParams.get('id')}?asi=0&autoPlay=0`
      return { body: JSON.stringify({ status: 200, result: { url } }) }
    }
    if (u.host === 'play.vhscdn.to') return { body: JSON.stringify(sources[u.searchParams.get('id') ?? '']) }
    if (u.host.startsWith('ru-maud')) return { body: master }
    if (u.pathname === '/ajax/anime/tooltip/82769')
      return { body: name('Black Clover 2nd Season', 'Black Clover Season 2') }
    if (u.pathname.startsWith('/ajax/anime/tooltip/')) return { body: tooltip as string }
    if (u.pathname === '/filter') return { body: search as string }
    if (u.pathname === '/ajax/episode/list/81553') return { body: episodes as string }
    if (u.pathname.startsWith('/ajax/episode/list/')) return { body: '{"status":false}' }
  })
  return { source: createAniWaves(fetcher), calls }
}

describe('AniWaves', () => {
  it('reads the main list of the search page only', () => {
    expect(parseSearch(search as string)).toEqual([
      {
        id: '74575',
        romaji: 'Sousou no Frieren',
        english: "Frieren: Beyond Journey's End",
        type: 'TV',
        episodes: 28,
      },
      {
        id: '82499',
        romaji: 'Sousou no Frieren 2nd Season',
        english: "Frieren: Beyond Journey's End Season 2",
        type: 'TV',
        episodes: 10,
      },
      {
        id: '74578',
        romaji: 'Sousou no Frieren: ●● no Mahou',
        english: "Frieren: Beyond Journey's End Mini Anime",
        type: 'ONA',
        episodes: 23,
      },
    ])
    const hits = parseSearch(gintama as string)
    expect(hits.map((h) => [h.romaji, h.episodes])).toEqual([
      ['Gintama.', 12],
      ['Gintama°', 51],
      ['Gintama', 265], // 201 + the two sequels on the same entry
    ])
    expect(parseSearch((gintama as string).replaceAll('/genre/comedy', '/genre/erotica'))).toEqual([])
    expect(() => parseSearch('<html></html>')).toThrow(/^aniwaves: no result list/)
  })

  it('gives the matcher romaji, English and other names, year and episode count', async () => {
    const { source, calls } = setup()
    const results = await source.search('Sousou no Frieren 2nd Season')
    expect(results.map((r) => r.id)).toEqual(['82499', '74575', '74578'])
    expect(results[1]).toMatchObject({ title: 'Sousou no Frieren', type: 'TV', year: 2023, episodes: 28 })
    expect(results[1]?.altTitles).toContain('Frieren at the Funeral')
    await source.search('Ranma 1/2')
    expect(calls.filter((c) => c.url.includes('/tooltip/'))).toHaveLength(3) // remembered
    expect(new URL(calls.at(-1)?.url ?? '').searchParams.get('keyword')).toBe('Ranma ½')
  })

  it('decodes the names', () => {
    expect(parseTooltip(name('Ranma &frac12;', 'Caf&eacute; &amp; &#039;K&#039;'))).toEqual({
      names: ['Ranma ½', "Cafe & 'K'"],
      year: 2026,
    })
    expect(parseTooltip('404')).toBeNull()
  })

  it('lists episodes in order, with half episodes', async () => {
    const { source } = setup()
    const show = await source.getShow('81553')
    expect(show.episodes.map((e) => [e.number, e.sub, e.dub])).toEqual([
      [1, true, true],
      [1128, true, true],
      [1128.5, true, true],
      [1180, true, false],
    ])
    expect(show.episodes[2]).toMatchObject({ id: source.episodeId('81553', 1128.5), title: undefined })
    expect(show.episodes[3]?.title).toBe('Elbaph in Despair: Diabolical Covenant, "Domi Reversi"')
    await expect(source.getShow('1')).rejects.toThrow('aniwaves: no episodes for show 1')
    await expect(source.getShow('x/1')).rejects.toThrow(/^aniwaves: bad show id/)
  })

  it('sub: multi-audio and soft-sub servers first, MuL-AuD with the SRTs of the same video', async () => {
    const { source, calls } = setup()
    const r = await source.getStreams('82769/2')
    expect(r.servers.map((s) => [s.name, s.upstream, s.streams[0]?.audioLang])).toEqual([
      ['MuL-AuD', 'echovideo', 'jpn'],
      ['MyCloud', 'echovideo', undefined],
      ['Vidplay', 'echovideo', undefined],
    ])
    for (const s of r.servers.slice(0, 2)) {
      expect(s.subtitles.map((t) => [t.lang, t.format, t.default, new URL(t.url).host])).toEqual([
        ['ar', 'srt', false, 'hlsxsb4.dragonbyte.cc'],
        ['en', 'srt', true, 'hlsxsb4.dragonbyte.cc'],
        ['es', 'srt', false, 'hlsxsb4.dragonbyte.cc'],
      ])
    }
    expect(r.servers[2]).toMatchObject({ subtitles: [], intro: { start: 11, end: 136 }, outro: undefined })
    const embed = calls.find((c) => c.url.startsWith('https://play.vhscdn.to'))
    expect(embed?.url).toMatch(/\/embed-1\/getSources\?id=ssub12$/)
    expect(calls.some((c) => /sub(14|1|2)(&|$)/.test(new URL(c.url).searchParams.get('id') ?? ''))).toBe(false)
  })

  it('dub: the English track of MuL-AuD and the dub file', async () => {
    const { source } = setup()
    const r = await source.getStreams('82769/2', { audio: 'dub' })
    expect(r.servers.map((s) => [s.name, s.streams[0]?.audioLang])).toEqual([
      ['MuL-AuD', 'eng'],
      ['Vidplay', undefined],
    ])
    expect(r.servers[1]?.streams[0]?.url).toContain('/cdns/bbbb')
  })

  it('refuses an upload that is another show', async () => {
    const { source } = setup({ '/ajax/anime/tooltip/5': { body: name('Aldnoah.Zero Part 2', 'Aldnoah.Zero') } })
    await expect(source.getStreams('5/1')).rejects.toThrow(
      'aniwaves: no sub of 5/1: the site plays "black-clover-2nd-season" as Aldnoah.Zero Part 2',
    )
    expect(slugFits('fruity-robo-2nd-season', ['Fruits Basket 1st Season', 'Furuba'])).toBe(false)
    expect(slugFits('aldnoahzero', ['Aldnoah.Zero Part 2', 'Aldnoah.Zero'])).toBe(false)
    expect(slugFits('ajin-2nd-season-dub', ['Ajin Part 2', 'Ajin: Demi-Human Season 2'])).toBe(true)
    expect(slugFits('hataraku-maou-sama-3', ['Hataraku Maou-sama!! 2nd Season', 'Hataraku Maou-sama 3'])).toBe(true)
    expect(slugFits('gintama-2017', ['Gintama.', 'Gintama Season 5'])).toBe(true)
    expect(slugFits('quanzhi-fashi-vii', ['Quanzhi Fashi Season 7', 'Quanzhi Fashi VII'])).toBe(true)
    expect(slugFits('steinsgate-dub', ['Steins;Gate'])).toBe(true)
  })

  it('fails with the reason', async () => {
    const { source } = setup({ '/ajax/server/list': { body: '{"status":false,"html":null}' } })
    await expect(source.getStreams('74575/99')).rejects.toThrow('aniwaves: no sub of 74575/99')
    await expect(source.getStreams('nope')).rejects.toThrow(/^aniwaves: bad episode id/)
    const down = setup({ '/ajax/server/list': { status: 503, body: '' } }).source
    await expect(down.getStreams('74575/1')).rejects.toThrow('aniwaves: HTTP 503 for /ajax/server/list')
    const odd = parseEchoVideo({ sources: 'https://x/1.m3u8', outro: { start: 2905, end: 3178 } })
    expect(odd).toMatchObject({ outro: undefined, subtitles: [], slug: undefined })
    expect(() => parseEchoVideo(sources.dub14)).toThrow('echovideo: no playlist in the answer')
    expect(aniwaves.create(setup().source as never).upstreams).toEqual(['echovideo'])
  })
})
