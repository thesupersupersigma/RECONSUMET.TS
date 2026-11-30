// Static DASH manifest (SegmentTemplate + SegmentTimeline, one Period, separate CMAF files) → HLS playlists.
// shortcut: only what AnimeOnsen's manifests use; SegmentList/SegmentBase/templates without a timeline throw.

const attr = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1]

interface Rep {
  id: string
  video: boolean
  lang: string
  width?: string
  height?: string
  codecs: string
  bandwidth: string
  timescale: number
  init: string
  media: string
  start: number
  /** Segment lengths in timescale units. */
  lengths: number[]
}

export function parseMpd(xml: string): Rep[] {
  const reps: Rep[] = []
  for (const [, setTag = '', set = ''] of xml.matchAll(/<AdaptationSet\b([^>]*)>([\s\S]*?)<\/AdaptationSet>/g)) {
    for (const m of set.matchAll(/<Representation\b([^>]*?)(?:\/>|>([\s\S]*?)<\/Representation>)/g)) {
      const tag = m[1] ?? ''
      const scope = m[2] ?? ''
      const tmpl = scope.match(/<SegmentTemplate\b([^>]*)>([\s\S]*?)<\/SegmentTemplate>/) ??
        set.match(/<SegmentTemplate\b([^>]*)>([\s\S]*?)<\/SegmentTemplate>/) ?? ['', '', '']
      const id = attr(tag, 'id')
      const media = attr(tmpl[1] ?? '', 'media')
      const init = attr(tmpl[1] ?? '', 'initialization')
      const lengths: number[] = []
      for (const [, s = ''] of (tmpl[2] ?? '').matchAll(/<S\b([^>]*)\/?>/g)) {
        const d = Number(attr(s, 'd'))
        const r = Number(attr(s, 'r') ?? 0)
        if (!(d > 0) || r < 0) throw new Error('dash: unsupported segment timeline')
        for (let i = 0; i <= r; i++) lengths.push(d)
      }
      if (!id || !media || !init || !lengths.length) throw new Error('dash: unsupported manifest')
      const mime = attr(tag, 'mimeType') ?? attr(setTag, 'mimeType') ?? attr(setTag, 'contentType') ?? ''
      reps.push({
        id,
        video: mime.startsWith('video'),
        lang: attr(setTag, 'lang') ?? 'und',
        width: attr(tag, 'width') ?? attr(setTag, 'width'),
        height: attr(tag, 'height') ?? attr(setTag, 'height'),
        codecs: attr(tag, 'codecs') ?? attr(setTag, 'codecs') ?? '',
        bandwidth: attr(tag, 'bandwidth') ?? '1',
        timescale: Number(attr(tmpl[1] ?? '', 'timescale') ?? 1),
        init,
        media,
        start: Number(attr(tmpl[1] ?? '', 'startNumber') ?? 1),
        lengths,
      })
    }
  }
  if (!reps.some((r) => r.video)) throw new Error('dash: no video representation')
  return reps
}

/** `$RepresentationID$`, `$Number$` and `$Number%08d$` in a template. */
const fill = (t: string, id: string, n: number) =>
  t
    .replaceAll('$RepresentationID$', id)
    .replace(/\$Number(?:%0(\d+)d)?\$/g, (_, w?: string) => String(n).padStart(Number(w ?? 0), '0'))

/** A master playlist whose variant URIs come from `playlistUrl`, a token URL per representation. */
export function dashMaster(reps: Rep[], playlistUrl: (repId: string) => string): string {
  const audio = reps.filter((r) => !r.video)
  const out = ['#EXTM3U', '#EXT-X-VERSION:7']
  audio.forEach((r, i) => {
    out.push(
      `#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio",NAME="${r.lang}",LANGUAGE="${r.lang}",DEFAULT=${i ? 'NO' : 'YES'},AUTOSELECT=YES,URI="${playlistUrl(r.id)}"`,
    )
  })
  for (const r of reps.filter((x) => x.video)) {
    const codecs = [r.codecs, audio[0]?.codecs].filter(Boolean).join(',')
    const size = r.width && r.height ? `,RESOLUTION=${r.width}x${r.height}` : ''
    out.push(
      `#EXT-X-STREAM-INF:BANDWIDTH=${r.bandwidth}${size},CODECS="${codecs}"${audio.length ? ',AUDIO="audio"' : ''}`,
      playlistUrl(r.id),
    )
  }
  return `${out.join('\n')}\n`
}

/** The media playlist of one representation, with the manifest's own (relative) URLs. */
export function dashMedia(reps: Rep[], id: string): string {
  const r = reps.find((x) => x.id === id)
  if (!r) throw new Error('dash: no such representation')
  const out = [
    '#EXTM3U',
    '#EXT-X-VERSION:7',
    `#EXT-X-TARGETDURATION:${Math.ceil(Math.max(...r.lengths) / r.timescale)}`,
    '#EXT-X-MEDIA-SEQUENCE:0',
    '#EXT-X-PLAYLIST-TYPE:VOD',
    `#EXT-X-MAP:URI="${fill(r.init, r.id, r.start)}"`,
  ]
  r.lengths.forEach((d, i) => {
    out.push(`#EXTINF:${(d / r.timescale).toFixed(6)},`, fill(r.media, r.id, r.start + i))
  })
  return `${out.join('\n')}\n#EXT-X-ENDLIST\n`
}
