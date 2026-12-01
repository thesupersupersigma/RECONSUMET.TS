import { describe, expect, it } from 'vitest'
import { create0Neko, parseSeries, parseSubtitles } from '../../src/sources/0neko/index.ts'
import { fakeFetcher, fixture } from '../helpers.ts'

const fx = (name: string) => fixture(`sources/0neko/__fixtures__/${name}.json`)

async function setup() {
  const files: Record<string, string> = {
    '/series/154587': await fx('series'),
    '/series/213068': await fx('series-gap'),
    '/series/191656': await fx('series-empty'),
    '/subs/154587.1.json': await fx('subs'),
    '/health': '{"ok":true}',
  }
  const { fetcher, calls } = fakeFetcher((u) => {
    const body = u.host === 'sh.0neko.cc' ? files[u.pathname] : undefined
    if (body) return { body }
    if (u.pathname === '/series/21') return { status: 404, body: '{"error":"series not found"}' }
    return u.pathname === '/series/5' ? { status: 503, body: 'down' } : undefined
  })
  return { source: create0Neko(fetcher), calls }
}

describe('0neko', () => {
  it('lookup: exact by AniList id, null when it is missing or has no episode, errors are errors', async () => {
    const { source } = await setup()
    expect(await source.lookup?.({ anilistId: 154587 })).toEqual({
      id: '154587',
      title: 'Sousou no Frieren',
      altTitles: ['Frieren: Beyond Journey’s End'],
      episodes: 3,
      anilistId: 154587,
    })
    expect(await source.lookup?.({ anilistId: 21 })).toBeNull()
    expect(await source.lookup?.({ anilistId: 191656 })).toBeNull()
    await expect(source.lookup?.({ anilistId: 5 })).rejects.toThrow('0neko: HTTP 503')
    // a 404 that isn't the API's own answer (route gone, other server) doesn't mean "not on the site"
    await expect(source.lookup?.({ anilistId: 6 })).rejects.toThrow('0neko: HTTP 404')
    expect(await source.search('frieren')).toEqual([])
    expect((await source.health()).ok).toBe(true)
  })

  it('getShow: the uploaded episodes, gaps kept', async () => {
    const { source } = await setup()
    const show = await source.getShow('213068')
    expect(show.episodes.map((e) => e.number)).toEqual([1, 2, 3, 4, 5, 7])
    expect(show.episodes[5]).toEqual({ number: 7, id: source.episodeId('213068', 7), sub: true, dub: false })
    await expect(source.getShow('21')).rejects.toThrow('0neko: no episodes for 21')
    await expect(source.getShow('../x')).rejects.toThrow('0neko: bad show id')
    expect(() => parseSeries({ error: 'x' } as never, '1')).toThrow('0neko: no episode list')
  })

  it('getStreams: the master playlist and ASS subtitles, English first choice', async () => {
    const { source } = await setup()
    const { servers } = await source.getStreams('154587/1')
    expect(servers).toHaveLength(1)
    expect(servers[0]).toMatchObject({
      name: 'Neko',
      upstream: '0neko',
      streams: [{ url: 'https://sh.0neko.cc/watch/154587.1.m3u8', type: 'hls', quality: 'auto', headers: {} }],
    })
    const subs = servers[0]?.subtitles ?? []
    expect(subs.map((s) => [s.lang, s.label])).toEqual([
      ['en', 'English'],
      ['pt', 'Portuguese (Brazil)'],
      ['es', 'Spanish (Latin America)'],
      ['es', 'Spanish'],
      ['ar', 'Arabic'],
      ['fr', 'French'],
      ['de', 'German'],
      ['it', 'Italian'],
      ['ru', 'Russian'],
    ])
    expect(subs.filter((s) => s.default).map((s) => s.lang)).toEqual(['en'])
    expect(subs.every((s) => s.format === 'ass')).toBe(true)
  })

  it('getStreams: no subtitles listed → none asked for', async () => {
    const { fetcher, calls } = fakeFetcher(() => ({ body: '{"title":"x","episodes":[{"episode":1,"subs":false}]}' }))
    const { servers } = await create0Neko(fetcher).getStreams('1/1')
    expect(servers[0]?.subtitles).toEqual([])
    expect(calls).toHaveLength(1)
  })

  it('getStreams: no dub, missing episode, missing show, failing subtitles, bad id', async () => {
    const { source, calls } = await setup()
    await expect(source.getStreams('154587/1', { audio: 'dub' })).rejects.toThrow('0neko: no dubs')
    await expect(source.getStreams('154587')).rejects.toThrow('0neko: bad episode id')
    expect(calls).toHaveLength(0)
    await expect(source.getStreams('213068/6')).rejects.toThrow('0neko: 213068/6 is not on the site')
    await expect(source.getStreams('21/1')).rejects.toThrow('0neko: 21/1 is not on the site')
    await expect(source.getStreams('154587/2')).rejects.toThrow('0neko: HTTP 404 for /subs/154587.2.json')
  })

  it('subtitles: languages and labels of the other release groups', async () => {
    const list = async (name: string) =>
      parseSubtitles(JSON.parse(await fx(name))).map((s) => `${s.lang} ${s.label}${s.default ? '*' : ''}`)
    expect(await list('subs-many')).toEqual([
      'en English*',
      'en English (CC)',
      'ja Japanese (CC)',
      'no Norwegian',
      'el Greek',
      'zh Chinese (Traditional)',
      'cs Czech',
      'hr Croatian',
      'sk Slovak',
    ])
    expect(await list('subs-cr')).toEqual([
      'en English*',
      'pt Portuguese (Brazilian)',
      'es Spanish (Latin America)',
      'es Spanish',
      'ar Arabic',
      'fr French',
      'de German',
      'it Italian',
      'ru Russian',
      'pl Polish',
    ])
  })

  it('subtitles: only ASS files on the site’s storage; a marked one that is left out passes the default on', () => {
    const sub = (url: string, lang = 'eng', isDefault = false) => ({ lang, title: 'CR', default: isDefault, url })
    const good = 'https://cdn.discordapp.com/attachments/1/2/sub_00_eng.ass?ex=0'
    for (const bad of [
      'https://example.com/a.ass',
      'http://cdn.discordapp.com/a.ass',
      'https://cdn.discordapp.com/a.sup',
    ])
      expect(parseSubtitles({ subtitles: [sub(bad, 'fre', true), sub(good)] })).toEqual([
        { lang: 'en', label: 'English', url: good, format: 'ass', default: true },
      ])
    expect(() => parseSubtitles({ error: 'x' } as never)).toThrow('0neko: no subtitle list')
  })
})
