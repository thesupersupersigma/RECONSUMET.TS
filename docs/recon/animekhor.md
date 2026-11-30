# AnimeKhor: recon notes (2026-11-30)

**In plain English:** AnimeKhor shows Chinese animation (donghua) only. No Frieren, no One Piece. It uploads to public video hosts; KotoPlay/MegaPlay already has most of the
same shows with exact AniList ids. The only extra is later episodes of a few very long shows. Skip.

| question | answer |
|---|---|
| alive / tier | `animekhor.org`, 4/4 loads 200, **plain**, Cloudflare without a challenge. robots.txt allows us (only a `blackhole` trap path is off limits) |
| site | WordPress anime theme: search `/?s=<q>`, show `/anime/<slug>/`, episode list in `.epl-num`, servers in `<option value="<base64 iframe HTML>">`. No AniList or MAL id on the show page tested |
| Frieren 154587, One Piece 21 | search: 0 results for both |
| servers (Renegade Immortal 169) | ok.ru (English, plus a backup), Dailymotion (multi sub), Rumble (English), D.Tube, `filesunny-play.com`, StreamRuby (`nuvorel.top`), `vidara.to`, `bysekoze.com` (Byse: asks a captcha elsewhere), `abyssplayer.com` |
| already have | `vidara`, `abyss` |
| not ours yet | `okru`, `dailymotion`, `rumble`, `dtube`, `streamruby`, `filesunny`: all generic public hosts, no stream resolved |
| audio / subs | Chinese audio, English and Indonesian subs (labels on the page). "Dubbed" in its title: not seen |

**What it adds over KotoPlay** (KotoPlay `/data/suggest`, 10 titles from this site or well known): 9 of 10 found with an AniList id. Same count for Renegade Immortal (169 = 169) and
A Good Day to Ascend (22 = 22); one behind for Tales of Herding Gods (110 / 111) and Beyond Time's Gaze S2 (23 / 24). Bigger gaps: Against the Sky Supreme (360 / 570),
Becoming Immortal (not found / 73). Episode numbers were compared, the videos were not.

**Scores:** library 2 (donghua only), reliability 6, dub 0, ease 5, novelty 3; overall 2.5.

**Recommendation: skip.** Only reconsider if donghua becomes a goal; then `okru` is the server to start with.

Not checked: any stream, segment or CDN header; library size (the A-Z list has at least 8 pages).
