import { describe, expect, it } from 'vitest'
import { parseMixdrop } from '../../src/extractors/mixdrop.ts'
import { parseVoe, parseVoeRedirect } from '../../src/extractors/voe.ts'
import { createAniHq, parseSearch, parseShow, parseWatch } from '../../src/sources/anihq/index.ts'
import { type FakeReply, fakeFetcher, fixture } from '../helpers.ts'

const FX = 'sources/anihq/__fixtures__'
const FRIEREN = 'sousou-no-frieren'
const BASE = 'https://anihq.cc'

async function site(override: Record<string, FakeReply> = {}) {
  const [search, show, watch, voe, redirect, mixdrop] = await Promise.all([
    fixture(`${FX}/search.json`),
    fixture(`${FX}/show.html`),
    fixture(`${FX}/watch.html`),
    fixture('extractors/__fixtures__/voe.html'),
    fixture('extractors/__fixtures__/voe-redirect.html'),
    fixture('extractors/__fixtures__/mixdrop.html'),
  ])
  return fakeFetcher((u) => {
    const own = override[u.hostname] ?? override[u.pathname]
    if (own) return own
    if (u.pathname.endsWith('/anime/search')) return { body: search }
    if (u.pathname === `/anime-show/${FRIEREN}/`) return { body: show }
    if (u.pathname.startsWith(`/watch/${FRIEREN}-episode-`)) return { body: watch }
    if (u.hostname === 'voe.sx') return { body: redirect }
    if (u.hostname === 'voe-of-the-day.example') return { body: voe }
    if (u.hostname === 'mixdrop.ag') return { body: mixdrop }
    return undefined
  })
}

/** A show page with the given facts, and one watch page per episode. */
const showPage = (slug: string, title: string, facts: Record<string, string>, numbers: number[]) =>
  `<h1>${title}</h1>${Object.entries(facts)
    .map(([k, v]) => `<dt>${k}</dt> <dd>${v}</dd>`)
    .join('')}${numbers
    .map((n) => `<a href="${BASE}/watch/${slug}-episode-${n}/" title="x">${title} Episode ${n}</a>`)
    .join('')}`
const watchPage = (slug: string, embed = '') =>
  `<li><a href='${BASE}/anime-show/${slug}/' title='x'>x</a></li>${embed ? `<span data-embed-id="${btoa('Stream-1sub')}:${btoa(embed)}">` : ''}`

describe('AniHQ', () => {
  it('search: titles, type, year and count from the show pages of the close results', async () => {
    const { fetcher, calls } = await site({
      '/anime-show/sousou-no-frieren-2nd-season/': {
        body: showPage(
          'sousou-no-frieren-2nd-season',
          'Sousou no Frieren 2nd Season',
          { Type: 'TV', Episodes: '10', 'Released Year': 'N/A', Aired: '16 Jan 2026 to 27 Mar 2026' },
          [10],
        ),
      },
      '/anime-show/sousou-no-frieren-%e2%97%8f%e2%97%8f-no-mahou/': {
        body: showPage('x', 'Sousou no Frieren: ●● no Mahou', { Type: 'ONA', Genres: 'Comedy, Hentai' }, [1]),
      },
    })
    const r = await createAniHq(fetcher).search('Sousou no Frieren')
    expect(calls[0]?.url).toBe(`${BASE}/wp-json/kiranime/v1/anime/search?query=Sousou%20no%20Frieren`)
    expect(r).toEqual([
      {
        id: FRIEREN,
        title: 'Sousou no Frieren',
        altTitles: ['Frieren: Beyond Journey’s End', '葬送のフリーレン'],
        type: 'TV',
        year: 2023,
        episodes: 28,
      },
      {
        id: 'sousou-no-frieren-2nd-season',
        title: 'Sousou no Frieren 2nd Season',
        altTitles: [],
        type: 'TV',
        year: 2026,
        episodes: 10,
      },
    ]) // the third one is flagged adult
  })

  it('search: nothing unrelated is read', async () => {
    const { fetcher, calls } = await site()
    expect(await createAniHq(fetcher).search('Hyouka')).toEqual([])
    expect(calls).toHaveLength(1)
    expect(parseSearch('')).toEqual([])
  })

  it('search: a full page of junk → the show whose slug the title makes', async () => {
    const row = `<a href="${BASE}/anime-show/koisuru-one-piece/"><h3>Koisuru ONE PIECE</h3></a>`
    const { fetcher } = await site({
      '/wp-json/kiranime/v1/anime/search': { body: JSON.stringify({ result: row.repeat(24) }) },
      '/anime-show/k-on-2/': { body: showPage('k-on-2', 'K-ON!!', { Type: 'TV', 'Released Year': '2010' }, [26]) },
    })
    const r = await createAniHq(fetcher).search('K-ON!!')
    expect(r.map((x) => [x.id, x.year, x.episodes])).toEqual([['k-on-2', 2010, 26]])
  })

  it('getShow: the full list from a watch page; episodeId matches', async () => {
    const { fetcher } = await site()
    const source = createAniHq(fetcher)
    const show = await source.getShow(FRIEREN)
    expect(show.title).toBe('Sousou no Frieren')
    expect(show.episodes.map((e) => [e.number, e.id])).toEqual([
      [1, `${FRIEREN}/1`],
      [2, `${FRIEREN}/2`],
      [28, `${FRIEREN}/28`],
    ])
    expect(source.episodeId(FRIEREN, 28)).toBe(show.episodes[2]?.id)
    await expect(source.getShow('../evil')).rejects.toThrow(/anihq: bad show id/)
  })

  it('getShow: a movie has no list; placeholders, cut movies and surplus episodes are kept out', async () => {
    const movie = (slug: string, count: string, numbers: number[], embed?: string) => ({
      [`/anime-show/${slug}/`]: { body: showPage(slug, slug, { Type: 'MOVIE', Episodes: count }, numbers) },
      ...Object.fromEntries(numbers.map((n) => [`/watch/${slug}-episode-${n}/`, { body: watchPage(slug, embed) }])),
    })
    const { fetcher } = await site({
      ...movie('whole', '1', [1], 'https://voe.sx/e/a'),
      ...movie('cut', '1', [3, 2, 1], 'https://voe.sx/e/a'),
      ...movie('surplus', '2', [4, 3, 2, 1], 'https://mixdrop.ag/e/a'),
      ...movie('empty', '2', [2, 1]),
      ...movie('unusable', '1', [1], 'https://embedditch.st/e/a'),
      '/anime-show/foreign/': { body: showPage('whole', 'x', { Type: 'TV' }, [1]) },
    })
    const source = createAniHq(fetcher)
    expect((await source.getShow('whole')).episodes.map((e) => e.number)).toEqual([1])
    expect((await source.getShow('surplus')).episodes.map((e) => e.number)).toEqual([1, 2])
    await expect(source.getShow('cut')).rejects.toThrow('anihq: cut is cut into 3 videos')
    await expect(source.getShow('empty')).rejects.toThrow('anihq: empty has no videos')
    await expect(source.getShow('unusable')).rejects.toThrow('anihq: unusable has no videos')
    await expect(source.getShow('foreign')).rejects.toThrow('is not an episode of foreign')
    expect(() => parseShow('<html></html>', 'x')).toThrow(/anihq: no show data/)
  })

  it('parseWatch: duplicate slugs and an episode 0', () => {
    const a = (path: string, q: string) =>
      `<a href="${BASE}/watch/${path}/" class="x episode-list-item " data-episode-search-query="${q}">`
    const { pages } = parseWatch(
      a('gintama-episode-36-3', '36') + a('opm-3-episode-0', 'OPM 3 Episode 0') + a('op-x', '1100.5'),
    )
    expect([...pages]).toEqual([
      [36, `${BASE}/watch/gintama-episode-36-3/`],
      [0, `${BASE}/watch/opm-3-episode-0/`],
      [1100.5, `${BASE}/watch/op-x/`],
    ])
  })

  it('getStreams: one server per known host, VOE first; sub and dub', async () => {
    const { fetcher, calls } = await site()
    const source = createAniHq(fetcher)
    const { servers } = await source.getStreams(`${FRIEREN}/1`)
    expect(servers.map((s) => [s.name, s.upstream])).toEqual([
      ['VOE', 'voe'],
      ['MixDrop', 'mixdrop'],
    ])
    expect(servers[0]?.streams[0]).toMatchObject({ type: 'hls', quality: '720p', headers: {}, ipLocked: true })
    expect(servers[0]?.streams[0]?.url).toMatch(/fakesubvoe01_,n,\.urlset\/master\.m3u8/)
    const mixdrop = servers[1]?.streams[0]
    expect(mixdrop).toMatchObject({ type: 'mp4', url: expect.stringMatching(/^https:\/\/\w+\.mxcontent\.net\/v2\//) })
    // the link only answers to the User-Agent of the embed request
    expect(mixdrop?.headers).toEqual(calls.find((c) => c.url.includes('mixdrop.ag'))?.options.headers)
    expect((await source.getStreams(`${FRIEREN}/1`, { audio: 'dub' })).servers.map((s) => s.name)).toEqual(['VOE'])
    expect(calls.some((c) => c.url === 'https://voe.sx/e/fakedubvoe01')).toBe(true)
    expect(calls.filter((c) => c.url.includes('/anime-show/'))).toHaveLength(1)
  })

  it('getStreams: a dead host does not take the others down; errors', async () => {
    const dead = { status: 404, body: 'Not Found' }
    const one = createAniHq((await site({ 'voe.sx': dead })).fetcher)
    expect((await one.getStreams(`${FRIEREN}/1`)).servers.map((s) => s.name)).toEqual(['MixDrop'])
    const none = createAniHq((await site({ 'voe.sx': dead, 'mixdrop.ag': dead })).fetcher)
    await expect(none.getStreams(`${FRIEREN}/1`)).rejects.toThrow(
      'anihq: no server works for sousou-no-frieren/1: voe: embed HTTP 404; uqload: embed HTTP 404; mixdrop: embed HTTP 404',
    )
    await expect(none.getStreams(`${FRIEREN}/99`)).rejects.toThrow('anihq: no episode')
    await expect(none.getStreams('nope')).rejects.toThrow(/anihq: bad episode id/)
  })
})

describe('VOE, MixDrop', () => {
  it('VOE: the last location.href, the decoded config', async () => {
    const html = await fixture('extractors/__fixtures__/voe-redirect.html')
    expect(parseVoeRedirect(html)).toBe('https://voe-of-the-day.example/e/fakesubvoe01')
    const config = parseVoe(await fixture('extractors/__fixtures__/voe.html'))
    expect(config.title).toBe('Sousou no Frieren Episode 001.mp4')
    expect(() => parseVoe('<html>')).toThrow(/voe: no player config/)
    expect(() => parseVoe('<script type="application/json">["abc"]</script>')).toThrow(/does not decode/)
  })

  it('MixDrop: the MP4 from the packed script', async () => {
    expect(parseMixdrop(await fixture('extractors/__fixtures__/mixdrop.html'))).toBe(
      'https://usx2f826m.mxcontent.net/v2/fakemix.mp4?s=FAKESIGNATURE&e=1111111111&_t=1111100000',
    )
    expect(() => parseMixdrop('<h2>WE ARE SORRY</h2>')).toThrow(/mixdrop: no file/)
  })
})
