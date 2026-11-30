// Dean Edwards' packer (`eval(function(p,a,c,k,e,d){…}('payload',radix,count,'a|b|c'.split('|')…))`), undone as text:
// nothing is ever evaluated.
const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'

/** Every packed script in `html`, unpacked. */
export function unpack(html: string): string[] {
  const out: string[] = []
  for (const m of html.matchAll(/\}\('((?:[^'\\]|\\.)*)',\s*(\d+),\s*(\d+),\s*'((?:[^'\\]|\\.)*)'\.split\('\|'\)/g)) {
    const [, payload = '', radixText = '', , words = ''] = m
    const radix = Number(radixText)
    if (radix < 2 || radix > 62) continue
    const dict = words.split('|')
    out.push(
      payload.replace(/\\(['\\])/g, '$1').replace(/\b\w+\b/g, (token) => {
        let n = 0
        for (const ch of token) {
          const d = DIGITS.indexOf(ch)
          if (d < 0 || d >= radix) return token
          n = n * radix + d
        }
        return dict[n] || token
      }),
    )
  }
  return out
}
