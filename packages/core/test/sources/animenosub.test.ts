import { describe, expect, it } from 'vitest'
import { extractVidmoly, parseVidmoly } from '../../src/extractors/vidmoly.ts'
import {
  altTitles,
  createAnimenosub,
  parseEmbeds,
  parseSearch,
  parseShow,
  toResult,
} from '../../src/sources/animenosub/index.ts'
import { fakeFetcher, fixture } from '../helpers.ts'

const load = (name: string) => fixture(`sources/animenosub/__fixtures__/${name}.html`)
const vidmoly = (name: string) => fixture(`extractors/__fixtures__/${name}.html`)

const option = (src: string, label: string) =>
  `<option value="${Buffer.from(`<div><IFRAME SRC="${src}"></IFRAME></div>`).toString('base64')}">${label}</option>`
const mirrors = (...options: string[]) => `<select class="mirror">${options.join('\n')}</select>`
const article = (slug: string, title: string, type = 'TV') =>
  `<article class="bs"><a href="https://animenosub.to/anime/${slug}/" title="${title}"><div class="typez ${type}">${type}</div></a></article>`
const list = (...articles: string[]) => `<div class="listupd">${articles.join('')}</div>`
const showPage = (title: string, { alt = '', genre = 'action', year = 2025 } = {}) =>
  `<h1 class="entry-title">${title}</h1><span class="alter">${alt}</span>
  <div class="genxed"><a href="https://animenosub.to/genres/${genre}/">x</a></div>
  <span><b>Season:</b> <a href="#">Fall ${year}</a></span><span><b>Type:</b> TV</span>
  <div class="eplister"><a href="https://animenosub.to/x-1/"> <div class="epl-num">1</div> <div class="epl-title">A</div></a></div>`

/** Pages by path; a search is "/?s=<query>". */
const site = (pages: Record<string, string>) =>
  fakeFetcher((u) => {
    const body = pages[u.searchParams.has('s') ? `/?s=${u.searchParams.get('s')}` : u.pathname]
    if (u.hostname.endsWith('.vmpx.online'))
      return u.pathname.includes('/down_') ? { status: 502, body: '' } : { body: '#EXTM3U' }
    if (u.hostname.startsWith('vidmoly.')) return body ? { body } : { status: 404, body: '' }
    return body ? { body } : u.searchParams.has('s') ? { body: list() } : undefined
  })

async function frieren() {
  const [page, dub, show, showDub, search, file] = await Promise.all([
    load('episode'),
    load('episode-dub'),
    load('show'),
    load('show-dub'),
    load('search-frieren'),
    vidmoly('vidmoly'),
  ])
  return {
    '/anime/frieren-beyond-journeys-end-sub/': show,
    '/anime/frieren-beyond-journeys-end-dub/': showDub,
    '/frieren-beyond-journeys-end-episode-01/': page,
    '/frieren-beyond-journeys-end-dub-episode-01/': dub,
    "/?s=Frieren: Beyond Journey's End DUB": search,
    '/embed-2juogibc2usp.html': file,
    '/embed-u8gea10euzpk.html': file.replaceAll('ibz9wch3btn5', 'dubbed'),
  }
}
const ID = 'frieren-beyond-journeys-end-sub'

describe('parsers', () => {
  it('search rows', async () => {
    const rows = parseSearch(await load('search'))
    expect(rows).toHaveLength(7)
    expect(rows[2]).toEqual({
      slug: 'spy-x-family-movie-code-white',
      title: 'Spy x Family Movie: Code: White',
      type: 'Movie',
    })
    expect(parseSearch(await load('search-empty'))).toEqual([])
    expect(() => parseSearch('<html></html>')).toThrow(/no result list/)
  })

  it('show: titles, year, count, episodes oldest first', async () => {
    const show = parseShow(await load('show'))
    expect(toResult(ID, show)).toEqual({
      id: ID,
      title: 'Frieren: Beyond Journey’s End',
      altTitles: ['Sousou no Frieren', 'Frieren at the Funeral', '葬送のフリーレン'],
      type: 'TV',
      year: 2023,
      episodes: 28,
    })
    expect(show.episodes.map((e) => e.number)).toEqual([1, 2, 27, 28])
    expect(show.episodes.at(-1)).toMatchObject({
      title: 'It Would Be Embarrassing When We Met Again',
      page: 'frieren-beyond-journeys-end-episode-28',
    })
  })

  it('show: recaps and specials are left out, a movie is episode 1 of 1', async () => {
    expect(parseShow(await load('show-long')).episodes.map((e) => e.number)).toEqual([1, 1150, 1180])
    const movie = parseShow(await load('show-movie'))
    expect(movie.episodes.map((e) => e.number)).toEqual([1])
    expect(toResult('x', movie)).toMatchObject({ type: 'MOVIE', year: 2025, episodes: 1 }) // the page says 3
  })

  it("a sequel doesn't carry its franchise's bare title", async () => {
    const r = toResult('x', parseShow(await load('show-part')))
    expect(r).toMatchObject({ title: 'Spy x Family Part 2', altTitles: [], year: 2022, episodes: 13 })
  })

  it('other titles: fragments of the title are dropped', () => {
    expect(
      altTitles('The 100 Girlfriends Who Really, Really, Hyakkano', 'The 100 Girlfriends Who Really, Really Love You'),
    ).toEqual(['Hyakkano'])
  })

  it('embeds: by host, audio by label', async () => {
    expect(parseEmbeds(await load('episode-new'))).toEqual([
      { url: 'https://vidmoly.biz/embed-osmmbaqc2lgt.html', audio: 'sub' },
      { url: 'https://vidmoly.biz/embed-u6kp7pqi2avr.html', audio: 'dub' },
      { url: 'https://vidmoly.org/embed-ayk1fyz2h60m.html', audio: 'raw' },
    ])
    const html = mirrors(
      option('//vidmoly.net/embed-a.html', 'SUB- Moon'),
      option('https://vidmoly.biz.example.com/embed-b.html', 'SUB - Omega'),
      option('https://bysesayeveum.com/e/c', 'SUB - Omega'),
    )
    expect(parseEmbeds(html)).toEqual([{ url: 'https://vidmoly.net/embed-a.html', audio: 'sub' }])
    expect(() => parseEmbeds('<html></html>')).toThrow(/no server list/)
  })
})

describe('vidmoly', () => {
  it('takes the master, not the thumbnails', async () => {
    expect(parseVidmoly(await vidmoly('vidmoly'))).toMatch(/^https:\/\/prx-1\.vmpx\.online\/.*master\.m3u8\?t=FAKE/)
    const missing = await vidmoly('vidmoly-missing')
    expect(() => parseVidmoly(missing)).toThrow(/no file/)
  })

  it('a deleted file answers 404', async () => {
    await expect(extractVidmoly(site({}).fetcher, 'https://vidmoly.biz/embed-a.html')).rejects.toThrow(/HTTP 404/)
  })
})

describe('source', () => {
  it('search: straight quotes, no dubs, no live action, no BD twin, no adult shows', async () => {
    const { fetcher, calls } = site({
      "/?s=Frieren: Beyond Journey's End": list(
        article('f', 'Frieren'),
        article('f-dub', 'Frieren (Dub)'),
        article('f-bd', 'Frieren BD', 'BD'),
        article('f-live', 'Frieren (Live Action)'),
        article('f-adult', 'Frieren Adult'),
      ),
      '/anime/f/': showPage('Frieren'),
      '/anime/f-adult/': showPage('Frieren Adult', { genre: 'hentai' }),
    })
    const r = await createAnimenosub(fetcher).search('Frieren: Beyond Journey’s End')
    expect(r.map((x) => x.id)).toEqual(['f'])
    expect(calls).toHaveLength(3)
  })

  it('search: a sequel only comes with what is before it, or when asked for', async () => {
    const two = article('s2', 'Show Season 2')
    const three = article('s2p2', 'Show Season 2 Part 2')
    const pages = {
      '/anime/s1/': showPage('Show'),
      '/anime/s2/': showPage('Show Season 2', { alt: 'Sho no Shou' }),
      '/anime/s2p2/': showPage('Show Season 2 Part 2', { alt: 'Show' }),
    }
    const ids = async (query: string, ...rows: string[]) =>
      (await createAnimenosub(site({ ...pages, [`/?s=${query}`]: list(...rows) }).fetcher).search(query)).map(
        (r) => r.id,
      )
    expect(await ids('Show', three, two)).toEqual([])
    expect(await ids('Show', three, two, article('s1', 'Show'))).toEqual(['s1', 's2', 's2p2'])
    expect(await ids('Show 2nd Season', three, two)).toEqual(['s2p2', 's2'])
    expect(await ids('Sho no Shou', two)).toEqual(['s2'])
  })

  it('search: falls back to the title without season', async () => {
    const { fetcher } = site({
      '/?s=Show': list(article('s2', 'Show Season 2')),
      '/anime/s2/': showPage('Show Season 2'),
    })
    expect((await createAnimenosub(fetcher).search('Show 2nd Season')).map((r) => r.id)).toEqual(['s2'])
  })

  it('getShow lists the ids episodeId makes, and refuses adult shows and bad ids', async () => {
    const src = createAnimenosub(
      site({ ...(await frieren()), '/anime/a/': showPage('A', { genre: 'erotica' }) }).fetcher,
    )
    const show = await src.getShow(ID)
    expect(show.episodes).toHaveLength(4)
    for (const e of show.episodes) expect(e.id).toBe(src.episodeId(ID, e.number))
    await expect(src.getShow('a')).rejects.toThrow('animenosub: no show a')
    await expect(src.getShow('../x')).rejects.toThrow('animenosub: bad show id')
    await expect(src.getStreams('a/1')).rejects.toThrow('animenosub: no show a')
  })

  it('getStreams sub: the unlabelled embed, never RAW', async () => {
    const { servers } = await createAnimenosub(site(await frieren()).fetcher).getStreams(`${ID}/1`)
    expect(servers).toHaveLength(1)
    expect(servers[0]).toMatchObject({ name: 'Vidmoly', upstream: 'vidmoly', subtitles: [] })
    expect(servers[0]?.streams[0]).toMatchObject({ type: 'hls', quality: 'auto', headers: {}, ipLocked: true })
  })

  it('getStreams dub: from the separate dub show', async () => {
    const { servers } = await createAnimenosub(site(await frieren()).fetcher).getStreams(`${ID}/1`, { audio: 'dub' })
    expect(servers[0]?.streams[0]?.url).toContain('/dubbed_')
  })

  it('getStreams: a dead file, then the next one of the same audio', async () => {
    const pages = await frieren()
    const page = mirrors(
      option('https://vidmoly.biz/embed-dead.html', 'SUB - Omega'),
      option('https://vidmoly.biz/embed-raw.html', 'RAW - Omega'),
      option('https://vidmoly.net/embed-2juogibc2usp.html', 'SUB - Moon'),
    )
    const { fetcher } = site({ ...pages, '/frieren-beyond-journeys-end-episode-01/': page })
    expect((await createAnimenosub(fetcher).getStreams(`${ID}/1`)).servers).toHaveLength(1)
  })

  it('getStreams: a file whose storage box is down is not returned', async () => {
    const pages = await frieren()
    const file = pages['/embed-2juogibc2usp.html'].replaceAll('ibz9wch3btn5', 'down')
    const src = createAnimenosub(site({ ...pages, '/embed-2juogibc2usp.html': file }).fetcher)
    await expect(src.getStreams(`${ID}/1`)).rejects.toThrow('vidmoly: master HTTP 502')
  })

  it('errors: dead file, unlisted episode, bad id', async () => {
    const { '/embed-2juogibc2usp.html': _, ...pages } = await frieren()
    const src = createAnimenosub(site(pages).fetcher)
    await expect(src.getStreams(`${ID}/1`)).rejects.toThrow(/^animenosub: no sub file for .*vidmoly: embed HTTP 404/)
    await expect(src.getStreams(`${ID}/99`)).rejects.toThrow('animenosub: no sub file')
    await expect(src.getStreams('x')).rejects.toThrow('animenosub: bad episode id')
  })
})
