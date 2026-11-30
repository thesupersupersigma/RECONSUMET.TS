# AniWaves (aniwaves.tv): recon notes (2026-11-30)

**Plain English:** AniWaves is a brand clone: it uses the AniWave/HiAnime names but is run by the 123animes people and has
nothing to do with the originals. It has a very large library (the old GogoAnime-style encodes plus new ones) on its own
video servers ("EchoVideo"). Everything that matters works with plain requests, the video needs no headers at all, and
links stay valid. Most subs are burnt into the picture; a few shows also get a soft English SRT. Never run the site's own
scripts (pop-under ads).

> **Brand clone warning.** Only plain requests were made, and its JS was only read as text. The page loads pop-under ad
> scripts from throwaway domains, a Turnstile widget (login/request forms only) and a share widget. Do not embed its player.

Measured on tsss-server, home connection, with the fetch layer. AniList/MAL IDs: **not exposed** (`data-mal` in the episode list
is only an episode number).

## Domains

| domain | status |
|---|---|
| `aniwaves.tv` | main, Cloudflare, no challenge, `plain` tier |
| `aniwaves.ru` | redirects to `aniwaves.tv` |
| `lite.aniwaves.tv`, `hianimes.ru`, `guts.to` | 200, sister front ends (same operator per everythingmoe; backend not verified) |
| `zorotv.cc`, `animecool.xyz` | no answer (1 try) |
| `123animehub.cc` | same video backend, different site: see `123animehub.md` |

## Endpoints (all `plain`, all GET, XHR header `X-Requested-With: XMLHttpRequest`)

| what | request | notes |
|---|---|---|
| search | `/ajax/anime/search?keyword=<q>` | JSON `{result:{html}}`, max 5 hits: href `/watch/<slug>-<id>`, title, `data-jp` romaji, type, dates |
| search, full | `/filter?keyword=<q>&page=N` | HTML; the last ~11 links on every page are sidebar items, not hits. Read only the main list |
| tooltip | `/ajax/anime/tooltip/<id>` | other names, aired dates, status, sub/dub/total counts |
| episodes | `/ajax/episode/list/<id>?style=&vrf=<vrf>` | one request even for One Piece (1182 rows). Per `<a>`: `data-ids="<id>&eps=<ep>"` (HTML-escaped `&amp;`: unescape it or the answer is empty), `data-num`, `data-sub`, `data-dub`, `data-filler`, title |
| servers | `/ajax/server/list?servers=<id>&eps=<ep>` | blocks `data-type="sub"/"ssub"/"dub"`; `<li data-sv-id data-link-id>` |
| source | `/ajax/sources?id=<data-link-id>&asi=0&autoPlay=0` | `{result:{url, skip_data}}` = embed URL (`skip_data` was always zero) |

`vrf = encodeURIComponent(base64(RC4("simple-hash", String(id))))` (plain RC4, latin1). It is **not enforced**: the re-check got the full list without `style` and `vrf`.

Split cours are separate entries (SPY x FAMILY Part 2 = 13 episodes numbered 1-13), so AniList numbering fits.

## Servers

| server (sv-id) | type | embed | upstream id | how |
|---|---|---|---|---|
| Vidplay (4) | sub, dub (hardsub) | `play.vhscdn.to/embed-1/<hex>` | `echovideo` | API below -> HLS |
| MyCloud (12) | ssub | `play.vhscdn.to/embed-0/<hex>` | `echovideo` | same API; raw video + `eng.srt` (re-check: 14 SRT languages on Black Clover 2nd Season) |
| MuL-AuD | sub | `play.vhscdn.to/embed-21/<hex>` | `echovideo` | same API, found in the re-check (Black Clover 2nd Season 2, not on Vinland Saga): 360-1080p clean video, **separate audio groups** (jpn, eng, 2x spa, fre, ita, pol, ...) and **soft VTT** in many languages on `ru-maud-subs-cdn3.winghoster.site`. Best server where present |
| DatSaV (14) | sub, dub | `play.vhscdn.to/embed-20/<hex>` | `savedly` | same API; `sources` = `{SD:[],HQ:[],HD:[]}` of MP4s on `cdn.savedly.net` |
| BYFMS (1) | sub, dub | `mfw09.org/e/<code>` | `byse` | Byse/Filemoon front end. Playback API is POST-only and `/embed/details` gives 403 on plain. Not pursued (its flow is an attestation check) |
| DGHG (2) | sub, dub | `playmogo.com/e/<code>` | `doodstream` | page is Cloudflare-challenged on plain, 200 on `impersonate`; works without its Turnstile, see below |

Vidplay/BYFMS/DGHG were on all episodes checked (re-check on Vinland Saga 2 too, sub and dub). DatSaV: One Piece 1 and 1180 and the airing show. MyCloud (soft): One Piece 1,
1100, 1180 and the airing show; **not** Frieren S1/S2, Your Name or SPY Part 2.

**EchoVideo algorithm (shared extractor with 123animehub).** For an embed `https://<host>/embed-<n>/<id>`:
`GET https://<host>/embed-<n>/getSources?id=<id>` (Referer = embed, `Accept: application/json`) ->
`{ sources: "<master>", tracks: [{file,label,kind}], intro:{start,end}, outro:{start,end} }`. No encryption. `kind:"captions"` =
subtitle, `kind:"thumbnails"` = sprite VTT (ignore). `intro`/`outro` are sometimes missing. `sources` is a string for HLS and an object
for DatSaV. The embed id is per request but the resulting master URL stays valid and identical (re-fetched ~30 min later: 200).

DoodStream: `GET /e/<code>` (impersonate) -> regex `/pass_md5/<hash>/<token>` -> GET it with the embed as Referer -> body is a URL prefix;
append 10 random letters and `?token=<token>&expiry=<ms>`. Gave a 720p h264 MP4 of 1560 s (ffprobe). Needs Referer `https://playmogo.com/`
(without: 302). The hash is per-visitor, so treat it as IP-bound and short-lived (not verified).

## Video hosts (first segment downloaded + ffprobe)

| host | seen for | result |
|---|---|---|
| `ru-cdn1/ru-cdn2/ru-ri-cdn3.dragonbyte.cc/cdns/...` | Vidplay sub + dub | Frieren 1 sub: h264 720p + aac `jpn`; dub: 720p + aac `eng` |
| `st3/st4/px/edu.dpopdrop89.store/cdn(s)/...` | Vidplay, MyCloud | Your Name sub, SPY Part 2 ep 13 sub, Frieren S2 dub (audio tag `und`): 720p; MyCloud airing show: 1080p |
| `hlsxst3.dragonbyte.cc/cdn/...` | Vidplay | Your Name dub: 720p, `eng` |
| `hlsxsb4.dragonbyte.cc/<slug>/<ep>/subtitles/eng.srt` | MyCloud | SRT, 300 cues, `<font>` and `{\an8}` tags to strip |
| `cdn.savedly.net/<id>` | DatSaV | MP4 720p h264+aac, 1420 s |

Hosts rotate per request: allow `*.dragonbyte.cc`, `*.dpopdrop89.store`, `*.roburnt10.store` and `*.winghoster.site` (the last two seen in the re-check), and expect new domains (everythingmoe knew others).
Segments are **plain MPEG-TS, 0 prefix bytes**, on path-only hex URLs with no extension; content type is `video/mp2t` or a fake `image/jpeg`.
No AES key. Hardsub confirmed by looking at decoded frames (dialogue and signs burnt in).

Qualities: usually **720p only**; newer or One Piece episodes have 360/480/720/1080. The Frieren 720p is ~670 kbit/s (soft). 123animehub served
the same episode in 1080p.

**Independent re-check (Vinland Saga 73577 ep 2):** search -> list -> servers -> sources -> getSources -> segment worked for Vidplay sub and dub (720p h264 + aac, TS at byte 0), MyCloud and MuL-AuD
(Black Clover 2nd Season 2, 360p rung) and DatSaV (MP4, 720p, `bytes=` range 206). BYFMS is the Byse front end (`mfw09.org`), DGHG is Cloudflare-challenged on plain. Not tried again: `impersonate` on DGHG.

Playback probe: master, variant and segment give **200 with no headers** on plain and impersonate, for bare, ours and source headers. CORS: `access-control-allow-origin`
is echoed only for the player's own origin, so a browser on our site cannot read it directly -> relay. SRT: 200, CORS `*`. Not IP-checked
in an obvious way (no token/expiry in the URL; a second IP was not tested).

## Library, limits, stability

- Library: `/filter` has 406 pages x about 30 -> **about 12,000 shows**. Sub and dub on one entry (Frieren 28/28 dub, One Piece dub 1163).
- Test shows: One Piece (1180 sub), Frieren, Frieren S2, Your Name, SPY Part 2, "Tensei Goblin ..." (airing, ep 9): all resolved.
- `/ajax/*` is CDN-cached ~120 s. No rate limit hit at ~1 request/s. 3 rounds spread over ~40 min, all 200.
- Library has an "Erotica" genre; not mostly adult.

## Kind: host

Segment hosts and player (`vhscdn.to`/`echovideo`) serve their own per-slug files and only this family's sites were seen using them. Correction: the sprite/subtitle slugs (`vinland-saga`, `vinland-saga-dub`) are
**123animehub's** slugs, not AniWaves' numeric ids, so the library is organised by the 123anime side of the family and AniWaves is a second front end on it (common operator: from everythingmoe and this shared backend, no written proof on the pages). BYFMS/DGHG are file-host uploads, whose account ownership is not verified.

## Scores

library 9, reliability 8, subtitles 4 (mostly hardsub), dub 8, ease 9, novelty 8. **Recommendation: build-host**: big dub + old-show library, no headers needed.
Write EchoVideo as `extractors/echovideo.ts`, skip Byse, DoodStream optional.
