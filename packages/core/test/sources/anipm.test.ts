import { describe, expect, it } from 'vitest'
import {
  createAniPm,
  parseInventory,
  parseSearch,
  parseSession,
  parseSubtitles,
} from '../../src/sources/anipm/index.ts'
import { fakeFetcher, fixture } from '../helpers.ts'

const read = (name: string) => fixture(`sources/anipm/__fixtures__/${name}.json`)
const json = async (name: string) => JSON.parse(await read(name))
const player = (t: string) =>
  JSON.stringify({
    embedUrl: `https://embed.settlar.io/embed/v1?t=${t}`,
    player: `https://embed.settlar.io/embed/v1?t=${t}`,
  })

/** The whole chain for Frieren; `override` replaces a reply by the URL's path (query string after a space). */
async function site(override: Record<string, string | number> = {}) {
  const f: Record<string, string> = {}
  for (const n of [
    'ani',
    'packages',
    'beta',
    'catalog',
    'bootstrap',
    'session-beta-sub',
    'session-beta-dub',
    'session-own-sub',
  ])
    f[n] = await read(n)
  return fakeFetcher((u) => {
    const o = Object.entries(override).find(([k]) => u.pathname === k)?.[1]
    if (typeof o === 'number') return { status: o, body: 'error' }
    if (o) return { body: o }
    const q = u.searchParams
    const lang = q.get('lang')
    const body = {
      '/api/anime/ani/154587': f.ani,
      '/api/anime/anipm-server/_packages': f.packages,
      '/api/anime/beta-server/154587': f.beta,
      '/api/anime/catalog': f.catalog,
      '/api/anime/beta-server/154587/copy': player(`beta-${lang}`),
      '/api/anime/playback-bootstrap/anilist/154587': f.bootstrap?.replace(
        '"effectiveLanguage": "sub"',
        `"effectiveLanguage": "${lang}"`,
      ),
      '/api/anime/settlar/session': player(`own-${q.get('channel')}`),
      '/api/embed/session': q.get('t') === 'own-subhard' ? f['session-own-sub'] : f[`session-${q.get('t')}`],
    }[u.pathname]
    return body ? { body } : undefined
  })
}

describe('parsers', () => {
  it('inventory: the channels of both servers; hardOnly and an episode without English audio', async () => {
    const packages = await json('packages')
    packages.episodes['3'] = { sub: true, dub: false, subhard: true, hardOnly: true }
    const beta = await json('beta')
    beta.episodeLangs = { sets: [[['jpn'], ['eng']], [['eng'], ['eng']]], runs: [[1, 1, 0], [2, 2, 1]] } // biome-ignore format: rows
    const inv = parseInventory(packages, beta)
    expect(inv.get(1)).toMatchObject({ beta: { sub: true, dub: false }, own: { sub: true, dub: true, subhard: true } })
    expect(inv.get(2)?.beta).toEqual({ sub: false, dub: true })
    expect(inv.get(3)).toEqual({
      beta: { sub: false, dub: false },
      own: { sub: false, dub: false, subhard: true, dubhard: false },
    })
  })

  it('search: AniList ids, adult titles and rows without an id dropped', async () => {
    const list = await json('catalog')
    list.items.push({ ...list.items[0], anilistId: null }, { ...list.items[0], genres: ['Hentai'] })
    const r = parseSearch(list)
    expect(r.map((x) => x.id)).toEqual(['154587', '182255'])
    expect(r[0]).toMatchObject({ anilistId: 154587, type: 'TV', year: 2023, episodes: 28 })
    expect(r[0]?.altTitles).toEqual(['葬送のフリーレン', 'Sousou no Frieren'])
  })

  it('subtitles: English is the default only if the site marks none', () => {
    const t = (srclang: string, d?: boolean) => ({ url: `https://x/${srclang}`, label: srclang, srclang, default: d })
    expect(parseSubtitles([t('en'), t('ar', true)]).map((s) => s.default)).toEqual([false, true])
    expect(parseSubtitles([t('ar'), t('en'), t('en')]).map((s) => s.default)).toEqual([false, true, false])
    expect(parseSubtitles([])).toEqual([])
  })

  it("session: refuses another site's server, a foreign host and a dub that isn't English", async () => {
    const s = await json('session-own-sub')
    expect(() => parseSession({ ...s, provider: 'other' }, 'anipm', 'sub')).toThrow('provider "other"')
    expect(() => parseSession({ ...s, source: 'https://cdn.example/m.m3u8' }, 'anipm', 'sub')).toThrow('not their HLS')
    expect(() => parseSession(s, 'anipm', 'dub')).toThrow('dub is "ja"')
  })
})

describe('ani.pm', () => {
  it('lookup + getShow: only the episodes their own servers have', async () => {
    const { fetcher, calls } = await site()
    const src = createAniPm(fetcher)
    expect(await src.lookup?.({ anilistId: 154587 })).toMatchObject({ id: '154587', anilistId: 154587, year: 2023 })
    const show = await src.getShow('154587')
    expect(show.episodes.map((e) => e.number)).toEqual([1, 2, 3])
    expect(show.episodes[0]).toEqual({ number: 1, title: "The Journey's End", id: '154587/1', sub: true, dub: true })
    expect(src.episodeId('154587', 1)).toBe('154587/1')
    expect(calls).toHaveLength(3) // cached
  })

  it('lookup: null when the site has no such show or no stream of its own, an error is thrown', async () => {
    const gone = createAniPm((await site({ '/api/anime/ani/154587': 404 })).fetcher)
    expect(await gone.lookup?.({ anilistId: 154587 })).toBeNull()
    const empty = {
      '/api/anime/anipm-server/_packages': '{"episodes":{}}',
      '/api/anime/beta-server/154587': '{"available":false}',
    }
    expect(await createAniPm((await site(empty)).fetcher).lookup?.({ anilistId: 154587 })).toBeNull()
    const down = createAniPm((await site({ '/api/anime/anipm-server/_packages': 503 })).fetcher)
    await expect(down.lookup?.({ anilistId: 154587 })).rejects.toThrow('anipm: /anipm-server/_packages: HTTP 503')
  })

  it('getStreams sub: beta first with its audio track, then the own server with the skip times', async () => {
    const { fetcher, calls } = await site()
    const { servers } = await createAniPm(fetcher).getStreams('154587/1')
    expect(servers.map((s) => [s.name, s.upstream])).toEqual([
      ['Beta', 'anipm-beta'],
      ['Ani.pm', 'anipm'],
    ])
    expect(servers[0]?.streams).toEqual([
      {
        url: 'https://embed.settlar.io/backup/v1/h/fake-master',
        type: 'hls',
        quality: 'auto',
        headers: { referer: 'https://embed.settlar.io/' },
        tier: 'impersonate',
        ipLocked: true,
        audioLang: 'ja',
      },
    ])
    expect(servers[1]?.streams[0]?.audioLang).toBeUndefined()
    expect(servers[1]).toMatchObject({ intro: { start: 2.55, end: 89.99 }, outro: { start: 1459.96, end: 1553.32 } })
    expect(servers[1]?.subtitles.map((s) => [s.lang, s.format, s.default])).toEqual([
      ['en', 'vtt', false],
      ['en', 'vtt', true],
      ['ar', 'vtt', false],
    ])
    const embed = calls.find((c) => c.url.includes('/api/embed/session?t=own-sub'))
    expect(embed?.options.headers).toMatchObject({
      referer: 'https://embed.settlar.io/embed/v1?t=own-sub',
      'sec-fetch-site': 'same-origin',
    })
  })

  it('getStreams dub: the English track; a server that fails is left out', async () => {
    const { fetcher } = await site({ '/api/anime/settlar/session': 500 })
    const { servers } = await createAniPm(fetcher).getStreams('154587/1', { audio: 'dub' })
    expect(servers.map((s) => [s.name, s.streams[0]?.audioLang])).toEqual([['Beta', 'en']])
    expect(servers[0]?.subtitles.map((s) => s.default)).toEqual([true, false, false])
  })

  it('getStreams: the hardsub channel only when nothing else plays', async () => {
    const { fetcher } = await site({
      '/api/anime/beta-server/154587': '{"available":false}',
      '/api/anime/anipm-server/_packages': '{"episodes":{"1":{"sub":true,"subhard":true,"hardOnly":true}}}',
    })
    const { servers } = await createAniPm(fetcher).getStreams('154587/1')
    expect(servers.map((s) => s.name)).toEqual(['Ani.pm (hardsub)'])
  })

  it('getStreams errors: bad id, missing episode, nothing working', async () => {
    const { fetcher } = await site({ '/api/embed/session': 403 })
    const src = createAniPm(fetcher)
    await expect(src.getStreams('frieren/1')).rejects.toThrow('anipm: bad episode id')
    await expect(src.getStreams('154587/99')).rejects.toThrow('anipm: no sub for 154587/99')
    await expect(src.getStreams('154587/1')).rejects.toThrow(/^anipm: no working sub server.*HTTP 403/)
  })
})
