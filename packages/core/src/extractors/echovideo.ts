// EchoVideo (play.vhscdn.to, play2.echovideo.ru): the player of AniWaves and 123anime. No encryption. Recon:
// docs/recon/aniwaves.md
//  1. GET <origin>/embed-<n>/getSources?id=<id> with the embed as Referer → { sources: master, tracks, intro, outro }
//  2. the tracks' paths name the file's slug in the host's library, so a caller can tell a wrong upload
// Playlists, segments and subtitles need no headers.
import type { Fetcher } from '../fetch/index.ts'
import type { Server, Subtitle } from '../sources/types.ts'
import { langCode } from './lang.ts'

interface Sources {
  /** A master playlist; an object of MP4s on another host (savedly) for embed-20. */
  sources?: unknown
  tracks?: { file?: unknown; label?: string; kind?: string }[]
  intro?: { start: number; end: number }
  outro?: { start: number; end: number }
}

export interface EchoVideo extends Pick<Server, 'intro' | 'outro'> {
  url: string
  subtitles: Subtitle[]
  /** "one-piece", "one-piece-dub"; undefined when there are no tracks. */
  slug?: string
}

// the times are detected by a machine: "Your Name" has a 273 s outro in the middle of the film
const times = (t: { start: number; end: number } | undefined) =>
  t && t.end > t.start && t.end - t.start <= 180 ? { start: t.start, end: t.end } : undefined

export function parseEchoVideo(json: Sources): EchoVideo {
  const url = json?.sources
  if (typeof url !== 'string' || !/^https:\/\/\S+$/.test(url)) throw new Error('echovideo: no playlist in the answer')
  const subtitles: Subtitle[] = []
  let slug: string | undefined
  for (const t of json.tracks ?? []) {
    const file = String(t.file)
    slug ??= file.match(/\/sprites\/([^/]+)\//)?.[1] ?? file.match(/\/([^/]+)\/[^/]+\/subtitles\//)?.[1]
    const format = file.match(/^https:\/\/\S+\.(vtt|srt|ass)$/)?.[1] as Subtitle['format'] | undefined
    if (t.kind !== 'captions' || !format) continue
    const label = t.label ?? 'Unknown'
    const name = file.match(/\/([a-z]{3})(?:_\d+)?\.\w+$/)?.[1] ?? label
    subtitles.push({ lang: langCode(name), label, url: file, format, default: false })
  }
  const english = subtitles.find((s) => s.lang === 'en')
  if (english) english.default = true
  return { url, subtitles, slug, intro: times(json.intro), outro: times(json.outro) }
}

export async function extractEchoVideo(fetcher: Fetcher, embedUrl: string): Promise<EchoVideo> {
  const [, base, id] = embedUrl.match(/^(https:\/\/[^/?#]+\/embed-\d+)\/([\w-]+)/) ?? []
  if (!base || !id) throw new Error('echovideo: not an embed URL')
  const res = await fetcher.request(`${base}/getSources?id=${id}`, {
    headers: { referer: embedUrl, accept: 'application/json' },
  })
  if (res.status !== 200) {
    await res.body.cancel()
    throw new Error(`echovideo: sources HTTP ${res.status}`)
  }
  return parseEchoVideo(await res.body.json<Sources>())
}
