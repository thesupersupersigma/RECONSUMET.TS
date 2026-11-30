// Subtitle labels ("English (CC)", "Portuguese - Brazilian", "pt-BR") → ISO 639 codes.
const names = new Intl.DisplayNames(['en'], { type: 'language' })
const BY_NAME = new Map(
  'ar bg bn ca cs da de el en es et fa fi fil fr he hi hr hu id it ja ko lt lv ml mr ms nl no pl pt ro ru sk sl sr sv ta te th tr uk vi zh'
    .split(' ')
    .map((c) => [names.of(c)?.toLowerCase(), c]),
)
// three-letter codes as CDNs name files: both the bibliographic and the terminology forms that show up
const ALPHA3: Record<string, string> = {
  eng: 'en', jpn: 'ja', spa: 'es', por: 'pt', fre: 'fr', fra: 'fr', ger: 'de', deu: 'de', ita: 'it', rus: 'ru',
  ara: 'ar', ind: 'id', may: 'ms', msa: 'ms', tha: 'th', vie: 'vi', chi: 'zh', zho: 'zh', kor: 'ko', pol: 'pl',
  tur: 'tr', hin: 'hi', dut: 'nl', nld: 'nl', ukr: 'uk', swe: 'sv', dan: 'da', fin: 'fi', heb: 'he', rum: 'ro', ron: 'ro',
} // biome-ignore format: a table

/** ISO 639-1 code of a label or code, "und" when it isn't one we know. Region suffixes are dropped. */
export function langCode(label: string): string {
  const word =
    label
      .trim()
      .toLowerCase()
      .split(/[\s(,[_-]/)[0] ?? ''
  return BY_NAME.get(word) ?? ALPHA3[word] ?? (/^[a-z]{2}$/.test(word) ? word : 'und')
}
