import { describe, expect, it } from 'vitest'
import {
  createAnimotvslash,
  episodeIn,
  parseEmbeds,
  parsePlayerPage,
  parseSearch,
  parseShow,
  parseSkip,
  toServer,
  unflatten,
} from '../../src/sources/animotvslash/index.ts'
import { fakeFetcher, fixture } from '../helpers.ts'

const FX = 'sources/animotvslash/__fixtures__'
const GOBLIN = 'so-whats-wrong-with-getting-reborn-as-a-goblin'
const load = (name: string) => fixture(`${FX}/${name}`)
const json = async (name: string) => unflatten<never>(JSON.parse(await load(name)))

/** `players` = JSON per player id; `pages` = answer for the site's HTML players. */
async function site(page: string, players: Record<string, string> = {}, pages?: string) {
  const [search, show, html] = await Promise.all([load('search.json'), load('show.json'), load(page)])
  return fakeFetcher((u) => {
    if (u.pathname === '/search/__data.json') return { body: search }
    if (u.pathname === `/anime/${GOBLIN}/__data.json`) return { body: show }
    if (u.hostname === 'player.animotv.ru') {
      const body = players[u.pathname.slice(3, -5)]
      return body ? { body } : undefined
    }
    if (/-player\/i-/.test(u.pathname)) return pages ? { body: pages } : undefined
    if (u.pathname.startsWith(`/${GOBLIN}-episode-`)) return { body: html }
  })
}

/** Moves a fixture's release title to the wanted episode, so any page can stand in for goblin episode 9. */
const named = (body: string, n: string) => JSON.stringify({ ...JSON.parse(body), title: `[Animotv.ru] Show - ${n}` })

describe('parsers', () => {
  it('search: AniList ids, without the separate dub pages', async () => {
    const r = parseSearch(await json('search.json'))
    expect(r.find((x) => x.anilistId === 154587)).toMatchObject({
      id: 'frieren-beyond-journeys-end',
      altTitles: ['Sousou no Frieren'],
      type: 'TV',
      episodes: 28,
    })
    expect(r.some((x) => x.id === 'frieren-beyond-journeys-end-season-2')).toBe(true)
    expect(r.some((x) => x.id.endsWith('-dub'))).toBe(false)
  })

  it('show: padded numbers, page slugs, no claim about sub or dub; adult titles are refused', async () => {
    const data = { slug: 'a', title: 'A', anilist: 1 }
    const eps = ['01', '2', 'x'].map((number) => ({ slug: `a-episode-${number}-2`, number, title: null }))
    const { show, pages } = parseShow({ s: { ...data, episodes: eps } })
    expect(show.episodes).toEqual([
      { number: 1, title: undefined, id: 'a/1' },
      { number: 2, title: undefined, id: 'a/2' },
    ])
    expect(pages.get('a/1')).toBe('a-episode-01-2')
    expect(() => parseShow({ s: { ...data, episodes: eps, genres: [{ slug: 'hentai' }] } })).toThrow(/adult/)
  })

  it('embeds: only the own players, grouped by label', async () => {
    const embeds = parseEmbeds(await load('episode.html'))
    expect(embeds.map((e) => `${e.group} ${e.url}`)).toEqual([
      'hard https://player.animotv.ru/v/OEd7v10xEe.json',
      'hard https://animotvslash.org/jw-player/i-1kl1xKSKRp/',
      'hard https://animotvslash.org/plyr-player/i-xfxn5ehBYP/',
      'hard https://animotvslash.org/vidstack-player/i-sVOqLTkfqq/',
      'soft https://player.animotv.ru/v/kjgkKkE0NL.json',
    ])
    const inline = parseEmbeds(await load('episode-inline.html')).filter((e) => e.data)
    expect(inline.map((e) => `${e.group} ${e.data?.title}`)).toEqual([
      'hard [Animotv.ru] PSYREN - 04 (1080p)',
      'soft [Animotv.ru] PSYREN - 04 (1080p)',
      'dub [Animotv.ru] PSYREN - S01E04',
    ])
  })

  it('episode numbers in release and file names', () => {
    const cases: [string, number | undefined][] = [
      ['[Animotv.ru] Tensei Goblin dakedo Shitsumon Aru - 09 (1080p)', 9],
      ['[Animotv.ru] Diamond no Ace - Act II Second Season Part 2 - 08', 8],
      ['[Animotv.ru] One.Piece.EP1159.Destroy.the.Miniature.Garden.1080p.AAC2.0.H.264', 1159],
      ['[Animotv.ru] Blue Box S02E08 (1080p)', 8],
      ['[SubsPlease] Show S12 - 05v2 (1080p)', 5],
      ['animotvslash-org-subsplease-sousou-no-frieren-s2-01-1080p-4277ef46-mp4-source.mp4', 1],
      ['one-piece-episode-1180-mp4-source.mp4', 1180],
      ['[Animotv.ru] Peleliu.Guernica.of.Paradise.2025.1080p.v2', undefined],
      ['[Animotv.ru] All Wishes Come True - 八仙！ Baxian! (2026)', undefined],
      ['playlist.m3u8', undefined],
    ]
    for (const [name, n] of cases) expect([name, episodeIn(name)]).toEqual([name, n])
  })

  it('skip times, player pages, and the storages that are used', async () => {
    expect(parseSkip('op=02:22-03:49;ed=21:51-23:17')).toEqual({
      intro: { start: 142, end: 229 },
      outro: { start: 1311, end: 1397 },
    })
    expect(parseSkip('op=;ed=')).toEqual({ intro: undefined, outro: undefined })
    expect(parsePlayerPage(await load('jw-player.html')).url).toBe(
      'https://rumble.com/hls-vod/fHWJdEgdIzM/playlist.m3u8',
    )
    expect(() => parsePlayerPage('<html></html>')).toThrow(/no video/)
    expect(toServer('https://cdn4.videas.fr/ab/x-480p.mp4', 'hard')?.streams[0]).toMatchObject({
      type: 'mp4',
      quality: '480p',
    })
    // refuses the site's Referer: not ours to get around
    expect(toServer('https://cdn.videas.fr/v-medias/x/playlist.m3u8', 'hard')).toBeUndefined()
    expect(toServer('https://kwik.example/x.m3u8', 'hard')).toBeUndefined()
  })
})

describe('source', () => {
  it('search looks for the part before an apostrophe', async () => {
    const { fetcher, calls } = await site('episode.html')
    await createAnimotvslash(fetcher).search("Frieren: Beyond Journey's End")
    expect(new URL(calls[0]!.url).searchParams.get('q')).toBe('Frieren: Beyond Journey')
  })

  it('getShow lists the ids episodeId makes', async () => {
    const src = createAnimotvslash((await site('episode.html')).fetcher)
    const show = await src.getShow(GOBLIN)
    expect(show).toMatchObject({ anilistId: 209219 })
    expect(show.episodes).toHaveLength(9)
    for (const e of show.episodes) expect(e.id).toBe(src.episodeId(GOBLIN, e.number))
  })

  it('getStreams sub: soft subs first, one server per storage, Referer on all, HTML players left alone', async () => {
    const [soft, hard] = await Promise.all([load('player-soft.json'), load('player-hard.json')])
    const { fetcher, calls } = await site('episode.html', { kjgkKkE0NL: soft, OEd7v10xEe: hard })
    const { servers } = await createAnimotvslash(fetcher).getStreams(`${GOBLIN}/9`)
    expect(servers.map((s) => `${s.name} ${s.upstream}`)).toEqual([
      'Animo (soft subs) animotv',
      'Rumble (soft subs) rumble',
      'Animo 2 (soft subs) animotv',
      'Animo (hard subs) animotv',
      'Rumble (hard subs) rumble',
      'Animo 2 (hard subs) animotv',
    ])
    expect(servers[0]?.subtitles).toEqual([
      {
        lang: 'en',
        label: 'English subs',
        url: 'https://ia.animotvslash.ru/s/s3/ss/lasgwtemyoqsvc/1.ass',
        format: 'ass',
        default: true,
      },
    ])
    expect(servers[0]?.intro).toEqual({ start: 142, end: 229 })
    for (const s of servers) expect(s.streams[0]?.headers).toEqual({ Referer: 'https://animotvslash.org/' })
    expect(calls.some((c) => c.url.includes('-player/'))).toBe(false)
  })

  it('getStreams dub: a video without sound is left out, the dub player page takes over', async () => {
    const multi = named(await load('player-multi-audio.json'), '09')
    const hard = named(await load('player-hard.json'), '09')
    const { fetcher } = await site(
      'episode-multi-audio.html',
      { TwR1EercKT: multi, nHVcuqDjph: hard, UiOxM8j1ne: multi },
      await load('jw-player.html'),
    )
    const { servers } = await createAnimotvslash(fetcher).getStreams(`${GOBLIN}/9`, { audio: 'dub' })
    expect(servers.map((s) => s.name)).toEqual(['Rumble (dub)'])
    expect(servers[0]?.streams[0]?.url).toContain('fHWJdEgdIzM')
  })

  it('subtitle languages beyond the shared table', async () => {
    const { audio_tracks: _a, main_audio: _m, ...p } = JSON.parse(await load('player-multi-audio.json'))
    const body = named(JSON.stringify(p), '09')
    const { fetcher } = await site('episode-multi-audio.html', { UiOxM8j1ne: body, nHVcuqDjph: body })
    const { servers } = await createAnimotvslash(fetcher).getStreams(`${GOBLIN}/9`)
    const subs = servers[0]?.subtitles ?? []
    expect(subs.map((s) => s.lang)).toEqual(['en', 'en', 'en', 'en', 'ar', 'ar', 'zh', 'zh', 'hr', 'cs', 'da', 'nl'])
    expect(subs.filter((s) => s.default)).toHaveLength(1)
  })

  it('drops everything when the file is another episode, or when that cannot be checked', async () => {
    const wrong = await load('player-wrong-file.json')
    const players = { '7nWBsIzuOk': wrong, bsmJaoYAHv: wrong, j7DmYeMnFr: wrong }
    const jw = await load('jw-player.html')
    const a = createAnimotvslash((await site('episode-wrong-file.html', players, jw)).fetcher)
    await expect(a.getStreams(`${GOBLIN}/1`)).rejects.toThrow(/the file is episode 1159/)
    await expect(a.getStreams(`${GOBLIN}/1`, { audio: 'dub' })).rejects.toThrow(/the file is episode 1159/)
    const b = createAnimotvslash((await site('episode-wrong-file.html', {}, jw)).fetcher)
    await expect(b.getStreams(`${GOBLIN}/1`)).rejects.toThrow(/HTTP 404/)
  })

  it('errors: no own files for that audio, unknown episode, bad id', async () => {
    const src = createAnimotvslash((await site('episode.html')).fetcher)
    await expect(src.getStreams(`${GOBLIN}/9`, { audio: 'dub' })).rejects.toThrow('animotvslash: no own dub files')
    await expect(src.getStreams(`${GOBLIN}/99`)).rejects.toThrow('animotvslash: no episode')
    await expect(src.getShow('../x')).rejects.toThrow('animotvslash: bad show id')
  })
})
