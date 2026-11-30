// MegaPlay (megaplay.buzz): the old HiAnime library plus Anikoto's new uploads. Used by KotoPlay and most "mirror"
// sites. Recon: docs/recon/kotoplay.md.
//  1. GET the embed page (any Referer; without one it answers an error page) → data-id
//  2. GET /stream/getSourcesNew?id=…&platform=OTHER&st=other → { tracks[], intro, outro, enc } — the platform/st pair is
//     what makes the styled ASS tracks appear; `s=tcdn|bcdn` picks another CDN, or falls back silently to the default one
//  3. enc: AES-256-CBC, base64url, with the fixed key and IV of the player's e1-player.min.js → { file: master.m3u8 }
// Playlists, segments and subtitles all need MegaPlay's Referer.
import { createDecipheriv } from 'node:crypto'
import type { Fetcher } from '../fetch/index.ts'
import type { Server, Stream, Subtitle } from '../sources/types.ts'
import { langCode } from './lang.ts'

const KEY = Buffer.concat([Buffer.from('i?LMTAx0Q6,:}50U'), Buffer.alloc(16)])
const IV = Buffer.from("W0;27ToaUpl_P%'c")

/** Server name on the sites → CDN parameter, and the fake image header in front of its segments. */
const CDNS = [
  { name: 'Vidstream-2', s: '' },
  { name: 'HD-1', s: 'tcdn', prefix: 252 },
  { name: 'HD-2', s: 'bcdn' },
]

interface Sources {
  tracks?: { file: string; label?: string; kind?: string; default?: boolean }[]
  intro?: { start: number; end: number }
  outro?: { start: number; end: number }
  enc?: string
  sources?: { file: string }
}

export function decryptFile(enc: string): string {
  const d = createDecipheriv('aes-256-cbc', KEY, IV)
  const json = Buffer.concat([d.update(Buffer.from(enc, 'base64url')), d.final()]).toString('utf8')
  return (JSON.parse(json) as { file: string }).file
}

const times = (t: { start: number; end: number } | undefined) =>
  t && t.end > 0 ? { start: t.start, end: t.end } : undefined

export function parseSources(json: Sources): { url: string; subtitles: Subtitle[] } & Pick<Server, 'intro' | 'outro'> {
  const url = json.enc ? decryptFile(json.enc) : json.sources?.file
  if (!url || !/^https:\/\/\S+$/.test(url)) throw new Error('megaplay: no playlist URL in the answer (player changed?)')
  const subtitles: Subtitle[] = []
  for (const t of json.tracks ?? []) {
    const format = t.file.match(/\.(vtt|ass|srt)(?:$|\?)/)?.[1] as Subtitle['format'] | undefined
    if (t.kind !== 'captions' || !format) continue
    const label = t.label ?? 'Unknown'
    subtitles.push({ lang: langCode(label), label, url: t.file, format, default: !!t.default })
  }
  return { url, subtitles, intro: times(json.intro), outro: times(json.outro) }
}

/** The episode's MegaPlay servers, one per CDN that really has the file. `referer` = the site embedding the player. */
export async function extractMegaPlay(fetcher: Fetcher, embedUrl: string, referer: string): Promise<Server[]> {
  const { origin } = new URL(embedUrl)
  const page = await fetcher.request(embedUrl, { headers: { referer } })
  if (page.status !== 200) {
    await page.body.cancel()
    throw new Error(`megaplay: embed HTTP ${page.status}`)
  }
  const id = (await page.body.text()).match(/data-id="(\d+)"/)?.[1]
  if (!id) throw new Error('megaplay: not found')

  const servers: Server[] = []
  const hosts = new Set<string>()
  for (const cdn of CDNS) {
    const q = `id=${id}&platform=OTHER&st=other${cdn.s ? `&s=${cdn.s}` : ''}`
    try {
      const res = await fetcher.request(`${origin}/stream/getSourcesNew?${q}`, {
        headers: { 'x-requested-with': 'XMLHttpRequest', referer: embedUrl },
      })
      if (res.status !== 200) {
        await res.body.cancel()
        throw new Error(`megaplay: sources HTTP ${res.status}`)
      }
      const { url, subtitles, intro, outro } = parseSources(await res.body.json<Sources>())
      const { host } = new URL(url)
      if (hosts.has(host)) continue // the file isn't on that CDN: it fell back to the default one
      hosts.add(host)
      const stream: Stream = {
        url,
        type: 'hls',
        quality: 'auto',
        headers: { referer: `${origin}/`, origin },
        skip: cdn.prefix ? { segment: cdn.prefix } : undefined,
      }
      servers.push({ name: `${cdn.name} (MegaPlay)`, upstream: 'megaplay', streams: [stream], subtitles, intro, outro })
    } catch (e) {
      if (!cdn.s) throw e // no default CDN = no stream; a missing alternative is normal
    }
  }
  return servers
}
