import { createCipheriv, createHash, randomBytes } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { langCode } from '../src/extractors/lang.ts'
import { decryptFile, extractMegaPlay } from '../src/extractors/megaplay.ts'
import { keyHeaders, unwrapKey } from '../src/extractors/uniquestream.ts'
import { unpack } from '../src/extractors/unpack.ts'
import { fakeFetcher } from './helpers.ts'

const encMega = (url: string) => {
  const key = Buffer.concat([Buffer.from('i?LMTAx0Q6,:}50U'), Buffer.alloc(16)])
  const c = createCipheriv('aes-256-cbc', key, Buffer.from("W0;27ToaUpl_P%'c"))
  return Buffer.concat([c.update(JSON.stringify({ file: url })), c.final()]).toString('base64url')
}
const sources = (url: string) =>
  JSON.stringify({
    tracks: [
      { file: 'https://subs.example/eng-2.vtt', label: 'English', kind: 'captions', default: true },
      { file: 'https://subs.example/eng.ass', label: 'English', kind: 'captions', styled: true },
      { file: 'https://subs.example/thumbs.vtt', kind: 'thumbnails' },
    ],
    intro: { start: 0, end: 89 },
    outro: { start: 0, end: 0 },
    enc: encMega(url),
  })

describe('shared extractor helpers', () => {
  it('langCode reads names, regions and three-letter codes', () => {
    expect(['English (CC)', 'Portuguese - Brazilian', 'pt-BR', 'jpn', 'German', 'Klingon'].map(langCode)).toEqual([
      'en',
      'pt',
      'pt',
      'ja',
      'de',
      'und',
    ])
  })

  it('unpack undoes a packed script as text', () => {
    const html = `<script>eval(function(p,a,c,k,e,d){while(c--)if(k[c])p=p.replace(1)}('0 1={2:\\'3\\'};',4,4,'var|x|file|https'.split('|'),0,{}))</script>`
    expect(unpack(html)).toEqual(["var x={file:'https'};"])
    expect(unpack('<script>nothing</script>')).toEqual([])
  })

  it('unwrapKey reverses UniqueStream key wrapping; a wrong body throws', () => {
    const id = 'media-1'
    const raw = randomBytes(16)
    const h = (l: string) =>
      createHash('sha256')
        .update(l + id)
        .digest()
        .subarray(0, 16)
    const c = createCipheriv('aes-128-cbc', h('key'), h('iv'))
    const body = `${Buffer.concat([c.update(raw), c.final()]).toString('base64')}\n`
    expect(unwrapKey(body, id)).toEqual(raw)
    expect(() => unwrapKey(body, 'other')).toThrow()
    expect(keyHeaders(id)).toEqual({ 'x-am-media-id': id })
  })
})

describe('MegaPlay', () => {
  it('decrypts the enc field', () => {
    expect(decryptFile(encMega('https://x.example/master.m3u8'))).toBe('https://x.example/master.m3u8')
  })

  it('one server per CDN that has the file, with subtitles, Referer and prefix', async () => {
    const { fetcher, calls } = fakeFetcher((u) => {
      if (u.pathname === '/stream/ani/1/1/sub') return { body: '<div class="player" data-id="77"></div>' }
      if (u.pathname !== '/stream/getSourcesNew') return undefined
      const s = u.searchParams.get('s')
      if (s === 'bcdn') return { status: 500, body: 'no' }
      return { body: sources(`https://${s === 'tcdn' ? 'tcdn' : 'fetch'}.example/hash/master.m3u8`) }
    })
    const servers = await extractMegaPlay(fetcher, 'https://megaplay.buzz/stream/ani/1/1/sub', 'https://site.example/')
    expect(servers.map((s) => [s.name, s.upstream, s.streams[0]?.skip])).toEqual([
      ['Vidstream-2 (MegaPlay)', 'megaplay', undefined],
      ['HD-1 (MegaPlay)', 'megaplay', { segment: 252 }],
    ])
    expect(servers[0]?.streams[0]?.headers.referer).toBe('https://megaplay.buzz/')
    expect(servers[0]?.subtitles.map((s) => [s.lang, s.format, s.default])).toEqual([
      ['en', 'vtt', true],
      ['en', 'ass', false],
    ])
    expect(servers[0]?.intro).toEqual({ start: 0, end: 89 })
    expect(servers[0]?.outro).toBeUndefined()
    expect(calls[0]?.options.headers?.referer).toBe('https://site.example/')
  })

  it('a missing episode is an error, not an empty result', async () => {
    const { fetcher } = fakeFetcher(() => ({ body: '<title>Error - MegaPlay</title>' }))
    await expect(extractMegaPlay(fetcher, 'https://megaplay.buzz/stream/ani/1/1/sub', 'https://x/')).rejects.toThrow(
      /not found/,
    )
  })
})
