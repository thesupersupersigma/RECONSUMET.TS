import { describe, expect, it } from 'vitest'
import { dashMaster, dashMedia, parseMpd } from '../src/dash.ts'

const MPD = `<?xml version="1.0"?><MPD><Period>
<AdaptationSet contentType="video" mimeType="video/mp4"><SegmentTemplate timescale="1000" initialization="stream_init$RepresentationID$.m4s" media="$RepresentationID$-seg_$Number%08d$.m4s" startNumber="1"><SegmentTimeline><S t="0" d="5005" r="1"/><S d="2000"/></SegmentTimeline></SegmentTemplate>
<Representation id="0" bandwidth="800000" width="1280" height="720" codecs="avc1.4d401f"/></AdaptationSet>
<AdaptationSet contentType="audio" lang="ja" mimeType="audio/mp4"><SegmentTemplate timescale="48000" initialization="stream_init$RepresentationID$.m4s" media="$RepresentationID$-seg_$Number%08d$.m4s"><SegmentTimeline><S d="240240"/></SegmentTimeline></SegmentTemplate>
<Representation id="1" bandwidth="128000" codecs="mp4a.40.2"/></AdaptationSet></Period></MPD>`

describe('DASH → HLS', () => {
  it('master: video variant plus audio group, playlist URLs from the token minter', () => {
    const reps = parseMpd(MPD)
    const m = dashMaster(reps, (id) => `tok-${id}`)
    expect(m).toContain(
      '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio",NAME="ja",LANGUAGE="ja",DEFAULT=YES,AUTOSELECT=YES,URI="tok-1"',
    )
    expect(m).toContain('RESOLUTION=1280x720,CODECS="avc1.4d401f,mp4a.40.2",AUDIO="audio"\ntok-0')
  })

  it('media: init, segment names and durations from the timeline (r = repeats after the first)', () => {
    const m = dashMedia(parseMpd(MPD), '0')
    expect(m).toContain('#EXT-X-MAP:URI="stream_init0.m4s"')
    expect(m.match(/EXTINF/g)).toHaveLength(3)
    expect(m).toContain('#EXTINF:5.005000,\n0-seg_00000001.m4s')
    expect(m).toContain('#EXTINF:2.000000,\n0-seg_00000003.m4s')
    expect(m.trimEnd().endsWith('#EXT-X-ENDLIST')).toBe(true)
  })

  it('refuses manifests it cannot serve', () => {
    expect(() =>
      parseMpd('<MPD><AdaptationSet contentType="video"><Representation id="0"/></AdaptationSet></MPD>'),
    ).toThrow()
    expect(() => parseMpd(MPD.replace('contentType="video" mimeType="video/mp4"', 'contentType="audio"'))).toThrow(
      /no video/,
    )
  })
})
