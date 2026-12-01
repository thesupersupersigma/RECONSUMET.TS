import { describe, expect, it } from 'vitest'
import { parseUqload } from '../src/extractors/uqload.ts'

describe('Uqload', () => {
  it('reads the master and captions out of the packed script', () => {
    const js = `jwplayer("v").setup({sources: [{file:"https://strm5.uqload.vc/hls2/a_,l,n,.urlset/master.m3u8?e=14400"}],tracks: [{file:"https://uqload.vc/x_eng.vtt",label:"English",kind:"captions"},{file:"https://uqload.vc/t.vtt",kind:"thumbnails"},{file:"https://uqload.vc/srt/empty.srt",label:"Upload",kind:"captions"}]})`
    const packed = `eval(function(p,a,c,k,e,d){return p}('${js}',10,0,''.split('|'),0,{}))`
    const r = parseUqload(packed)
    expect(r.url).toContain('master.m3u8')
    expect(r.subtitles.map((s) => [s.lang, s.label])).toEqual([['en', 'English']])
    expect(() => parseUqload('<html>File Not Found</html>')).toThrow(/no file/)
  })
})
