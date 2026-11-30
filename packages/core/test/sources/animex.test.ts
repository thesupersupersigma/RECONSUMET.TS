import { createCipheriv, createDecipheriv, createECDH, randomBytes } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { createVidcloud, deriveKey, parsePage, parsePayload, pngChunk } from '../../src/extractors/vidcloud.ts'
import { BlockedError } from '../../src/fetch/errors.ts'
import { createAnimeX, parseEpisodes } from '../../src/sources/animex/index.ts'
import { type FakeRoute, fakeFetcher, fixture } from '../helpers.ts'

const fx = (name: string) => fixture(`sources/animex/__fixtures__/${name}.json`)
const vc = (name: string) => fixture(`extractors/__fixtures__/vidcloud-${name}`)

const png = (type: string, data: Buffer) => {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const ihdr = Buffer.concat([Buffer.from([0, 0, 0, 1]), Buffer.from('IHDR'), Buffer.alloc(5)])
  return Buffer.concat([Buffer.alloc(8), ihdr, length, Buffer.from(type), data, Buffer.alloc(4)])
}

/** The server's side of the exchange, written from docs/recon/animex.md. */
function fakeVidcloud(payload: object) {
  const ecdh = createECDH('prime256v1')
  const publicKey = ecdh.generateKeys()
  const challenge = randomBytes(16)
  const time = Math.floor(Date.now() / 1000) + 5000 // a clock ahead of ours
  const keys = new Map<string, Buffer>()
  const log: { episodeId: number; reused: boolean }[] = []
  const state = { refuse: 0, bootstraps: 0, life: 1200 }

  const bootstrap = () => {
    state.bootstraps++
    const json = {
      v: 2,
      epoch: 7,
      expires: time + 200,
      time,
      publicKey: publicKey.toString('base64'),
      challenge: challenge.toString('base64'),
    }
    return png('pbCf', Buffer.from(JSON.stringify(json)))
  }
  const exchange = (body: Buffer) => {
    expect(body.toString('latin1', 0, 4)).toBe('VHR2')
    expect(body[4]).toBe(2)
    const reused = body[5] === 1
    expect(Number(body.readBigUInt64BE(8))).toBe(reused ? 0 : 7)
    const idLength = body.readUInt16BE(16)
    const id = body.subarray(18, 18 + idLength)
    const capLength = body.readUInt16BE(18 + idLength)
    const cap = body.subarray(20 + idLength, 20 + idLength + capLength)
    const aadLength = 20 + idLength + capLength
    if (state.refuse > 0) {
      state.refuse--
      throw new BlockedError('forbidden', 401, 'https://s.vidcloud.se/i/1448x', 'plain')
    }
    const key = reused ? keys.get(cap.toString('hex'))! : deriveKey(ecdh.computeSecret(id), challenge)
    const d = createDecipheriv('aes-256-gcm', key, body.subarray(aadLength, aadLength + 12))
    d.setAAD(body.subarray(0, aadLength)).setAuthTag(body.subarray(-16))
    const plain = Buffer.concat([d.update(body.subarray(aadLength + 12, -16)), d.final()])
    expect(plain[0]).toBe(1)
    expect(Math.abs(Number(plain.readBigUInt64BE(9)) - time)).toBeLessThan(5)
    expect(plain.toString('utf8', 35, 35 + plain.readUInt16BE(33))).toBe('https://vidcloud.se')
    expect(plain.subarray(-16)).toEqual(reused ? Buffer.alloc(16) : challenge)
    log.push({ episodeId: Number(plain.readBigUInt64BE(1)), reused })

    const c = randomBytes(20)
    keys.set(c.toString('hex'), key)
    const json = Buffer.from(JSON.stringify({ c: c.toString('base64url'), x: time + state.life, p: [payload] }))
    const seed = randomBytes(4)
    let x = seed.readInt32BE(0)
    for (let i = 0; i < json.length; i++) {
      x ^= x << 13
      x ^= x >>> 17
      x ^= x << 5
      json[i] = json[i]! ^ (x >>> 24)
    }
    const head = Buffer.from('VHS2\x02')
    const iv = randomBytes(12)
    const e = createCipheriv('aes-256-gcm', key, iv).setAAD(head)
    return png('vpAg', Buffer.concat([head, iv, e.update(Buffer.concat([seed, json])), e.final(), e.getAuthTag()]))
  }
  const route: FakeRoute = (u, o) => {
    if (u.href === 'https://s.vidcloud.se/i/1448b') return { body: bootstrap() }
    if (u.href === 'https://s.vidcloud.se/i/1448x' && o.method === 'POST')
      return { body: exchange(Buffer.from(o.body as Uint8Array)) }
    return undefined
  }
  return { route, log, state }
}

const muxed = {
  source: [
    { src: 'https://s-92.bcdn1.se/i/a/s/master.txt?token=FAKE', label: 'sub' },
    { src: 'https://s-96.bcdn3.se/i/b/d/master.txt?token=FAKE', label: 'dub' },
    { src: 'https://cdn.example.com/master.txt', label: 'sub' },
  ],
  tracks: [
    { url: 'https://s.anicdn.se/a/sub_fr.ass', vtt_url: 'https://s.anicdn.se/a/sub_fr.vtt', label: 'French [CR]' },
    { url: '', vtt_url: 'https://s.anicdn.se/a/sub_en.vtt', label: 'English (CC) [CR]' },
    { url: 'https://cdn.example.com/x.ass', label: 'English' },
  ],
  intro_start_ms: 0,
  intro_end_ms: 42020,
  outro_start_ms: 1345030,
  outro_end_ms: 1435000,
}

describe('Vidcloud', () => {
  it('player page: the episode id, or what is missing', async () => {
    expect(parsePage(await vc('page.html'))).toBe(3731)
    expect(parsePage(await vc('page-missing.html'))).toBe('no-episode')
    expect(() => parsePage('<html></html>')).toThrow('vidcloud: no episode')
  })

  it('payload "both": one master, its audio track per audio, the dub transcript only with the dub', async () => {
    const p = JSON.parse(await vc('both.json'))
    const [sub] = parsePayload(p, 'sub')
    expect(sub).toMatchObject({
      upstream: 'vidcloud',
      streams: [{ type: 'hls', audioLang: 'ja', ipLocked: true, headers: { referer: 'https://vidcloud.se/' } }],
    })
    expect(sub?.streams[0]?.headers['user-agent']).toContain('Chrome/')
    expect(sub?.subtitles.map((s) => [s.lang, s.label, s.format, s.default])).toEqual([['en', 'English', 'ass', true]])
    const [dub] = parsePayload(p, 'dub')
    expect(dub?.streams[0]?.audioLang).toBe('en')
    expect(dub?.subtitles.map((s) => s.label)).toEqual(['English', 'English (AI Dub)'])
  })

  it('payload "sub"/"dub": own CDN only, English by default, no marks shorter than a real opening', () => {
    for (const [audio, url] of [
      ['sub', muxed.source[0]!.src],
      ['dub', muxed.source[1]!.src],
    ] as const) {
      const servers = parsePayload(muxed, audio)
      expect(servers.map((s) => s.streams[0]?.url)).toEqual([url])
      expect(servers[0]?.streams[0]?.audioLang).toBeUndefined()
      expect(servers[0]?.subtitles.map((s) => [s.lang, s.format, s.default])).toEqual([
        ['fr', 'ass', false],
        ['en', 'vtt', true],
      ])
      expect(servers[0]?.intro).toBeUndefined()
      expect(servers[0]?.outro).toEqual({ start: 1345.03, end: 1435 })
    }
  })

  it('exchange: seals the request, opens the reply, reuses the capability', async () => {
    const server = fakeVidcloud(muxed)
    const { fetcher, calls } = fakeFetcher(server.route)
    const vidcloud = createVidcloud(fetcher)
    expect(await vidcloud.servers(3731, 'sub')).toHaveLength(1)
    expect(await vidcloud.servers(2 ** 33, 'dub')).toHaveLength(1)
    expect(server.log).toEqual([
      { episodeId: 3731, reused: false },
      { episodeId: 2 ** 33, reused: true },
    ])
    expect(server.state.bootstraps).toBe(1)
    const agents = calls.map((c) => c.options.headers?.['user-agent'])
    expect(new Set(agents)).toEqual(new Set([parsePayload(muxed, 'sub')[0]?.streams[0]?.headers['user-agent']]))
  })

  it('exchange: a refused or expired capability means one new bootstrap, a second refusal is an error', async () => {
    const server = fakeVidcloud(muxed)
    const vidcloud = createVidcloud(fakeFetcher(server.route).fetcher)
    await vidcloud.servers(1, 'sub')
    server.state.refuse = 1
    await vidcloud.servers(2, 'sub')
    expect(server.state.bootstraps).toBe(2)
    server.state.refuse = 5
    await expect(vidcloud.servers(3, 'sub')).rejects.toMatchObject({ status: 401 })
    expect(server.state.refuse).toBe(3)

    const short = fakeVidcloud(muxed)
    short.state.life = 60 // less than the margin kept for waiting
    const other = createVidcloud(fakeFetcher(short.route).fetcher)
    await other.servers(1, 'sub')
    await other.servers(2, 'sub')
    expect(short.log.map((l) => l.reused)).toEqual([false, false])
  })

  it('subtitles too big for the relay: the VTT twins instead', async () => {
    const server = fakeVidcloud(JSON.parse(await vc('both.json')))
    let size = '14562419'
    const { fetcher } = fakeFetcher((u, o) =>
      u.hostname === 's.anicdn.se' && o.method === 'HEAD'
        ? { body: '', headers: { 'content-length': size } }
        : server.route(u, o),
    )
    const vidcloud = createVidcloud(fetcher)
    expect((await vidcloud.servers(1, 'dub'))[0]?.subtitles.map((s) => s.format)).toEqual(['vtt', 'vtt'])
    size = '20000'
    expect((await vidcloud.servers(1, 'dub'))[0]?.subtitles.map((s) => s.format)).toEqual(['ass', 'ass'])
  })

  it('changed protocol: clear errors, no endless loop on a broken PNG', () => {
    expect(() => pngChunk(Buffer.alloc(64), 'pbCf')).toThrow('vidcloud: no pbCf chunk')
    expect(() => pngChunk(Buffer.alloc(0), 'pbCf')).toThrow('vidcloud: no pbCf chunk')
  })
})

async function setup() {
  const server = fakeVidcloud(JSON.parse(await vc('both.json')))
  const search = await fx('search')
  const anime = await fx('anime')
  const adult = await fx('anime-adult')
  const episodes = await fx('episodes')
  const found = await vc('page.html')
  const missing = await vc('page-missing.html')
  /** Episodes of 154587 on the fake Vidcloud; every other show is unknown there. */
  const state = { last: 8, calls: [] as string[] }
  const { fetcher, calls } = fakeFetcher((u, o) => {
    if (u.hostname === 'graphql.animex.one') {
      const { query, variables } = JSON.parse(o.body as string)
      if (query.includes('catalogAnime')) return { body: search }
      if (variables.id === 113425) return { body: adult }
      if (variables.id === 5) return { body: '{"data":null,"errors":[{"message":"boom"}]}' }
      if (variables.id === 99999999) return { body: '{"data":{"anime":null}}' }
      return { body: anime.replace('"anilistId": 154587', `"anilistId": ${variables.id}`) }
    }
    if (u.href === 'https://pp.animex.one/rest/api/episodes?id=frieren-beyond-journey-s-end-faato')
      return { body: episodes }
    const m = u.pathname.match(/^\/s-1\/(\d+)\/(\d+)\/sub$/)
    if (m && u.hostname === 'vidcloud.se') {
      if (m[1] !== '154587') return { status: 404, body: missing.replace('EPISODE_NOT_FOUND', 'ANIME_NOT_FOUND') }
      return Number(m[2]) <= state.last ? { body: found } : { status: 404, body: missing }
    }
    return server.route(u, o)
  })
  return { source: createAnimeX(fetcher), calls, state }
}

describe('AnimeX', () => {
  it('lookup: exact by AniList id; null when adult, unknown or not on Vidcloud', async () => {
    const { source } = await setup()
    expect(await source.lookup?.({ anilistId: 154587 })).toMatchObject({
      id: '154587',
      title: 'Sousou no Frieren',
      type: 'TV',
      year: 2023,
      episodes: 28,
      anilistId: 154587,
    })
    for (const anilistId of [113425, 99999999, 182255]) expect(await source.lookup?.({ anilistId })).toBeNull()
    await expect(source.lookup?.({ anilistId: 5 })).rejects.toThrow('animex: GraphQL: boom')
  })

  it('search: keyed by AniList id, never adult, never a show lookup found missing on Vidcloud', async () => {
    const { source, calls } = await setup()
    const before = await source.search('frieren')
    expect(before.map((r) => r.anilistId)).toContain(182255)
    expect(before[0]).toMatchObject({ id: '154587', altTitles: ['Frieren: Beyond Journey’s End'] })
    expect(calls[0]?.options.body).toContain('includeAdult:false')
    await source.lookup?.({ anilistId: 182255 })
    expect((await source.search('frieren')).map((r) => r.anilistId)).not.toContain(182255)
  })

  it('getShow: drops the newest episodes Vidcloud lacks, says only what holds for Vidcloud', async () => {
    const { source, state } = await setup()
    const show = await source.getShow('154587')
    expect(show.episodes.map((e) => e.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(show.episodes[0]).toEqual({
      number: 1,
      title: 'Hello Daisy',
      id: source.episodeId('154587', 1),
      sub: undefined,
      dub: undefined,
    })
    expect(show.episodes[7]?.dub).toBe(false)
    state.last = 2
    expect((await source.getShow('154587')).episodes).toHaveLength(6) // looks at three episodes, no more
    await expect(source.getShow('113425')).rejects.toThrow('animex: no show')
    await expect(source.getShow('frieren')).rejects.toThrow('animex: bad show id')
  })

  it('getShow: a list that runs on past the entry is cut at its episode count', async () => {
    const missingPage = await vc('page-missing.html')
    const list = Array.from({ length: 40 }, (_, i) => ({ number: i + 1 }))
    const { fetcher } = fakeFetcher((u, o) => {
      if (u.hostname === 'pp.animex.one') return { body: JSON.stringify(list) }
      if (u.hostname === 'graphql.animex.one')
        return { body: '{"data":{"anime":{"id":"x","anilistId":1,"episodeCount":12}}}' }
      return o.method ? undefined : { status: 404, body: missingPage }
    })
    expect((await createAnimeX(fetcher).getShow('1')).episodes.at(-1)?.number).toBe(12)
    expect(parseEpisodes([{ number: 1.5 }, { number: 2 }], '1').map((e) => e.id)).toEqual(['1/2'])
  })

  it('getStreams: sub and dub, and errors that say what is missing', async () => {
    const { source } = await setup()
    const sub = await source.getStreams('154587/1')
    const dub = await source.getStreams('154587/1', { audio: 'dub' })
    expect(sub.servers.map((s) => [s.name, s.upstream, s.streams[0]?.audioLang])).toEqual([
      ['Vidcloud', 'vidcloud', 'ja'],
    ])
    expect(dub.servers[0]?.streams[0]?.audioLang).toBe('en')
    await expect(source.getStreams('154587/9')).rejects.toThrow("animex: Vidcloud doesn't have 154587/9 (no-episode)")
    await expect(source.getStreams('7/1')).rejects.toThrow('(no-anime)')
    await expect(source.getStreams('154587/1/x')).rejects.toThrow('animex: bad episode id')
  })
})
