# AnimeNoSub: recon notes (2026-11-30)

**In plain English:** AnimeNoSub is a WordPress site that is open to plain requests. It encodes simulcasts itself and
uploads them under its own accounts to file hosts, so its streams do not come from another anime site. Two of those
hosts (Vidmoly, Vidara; a third, Vtube, is almost all dead) work without any crypto, and browsers could even play them directly (CORS `*`, no Referer). Subtitles are burned
in. The library is small (about 1,300 shows), mostly 2022 onwards, and many older episodes only have dead hosts. Its
long-runners (One Piece sub and dub back catalog, Naruto Shippuden, Boruto) just embed MegaPlay.

Re-checked independently the same day with other shows (see "Re-check"): playback and kind confirmed, some details
corrected below.

Measured on tsss-server (Linux, home connection). Everything below was requested live unless it says "not verified".

## Domains

| domain | status |
|---|---|
| `animenosub.to` | the site. 200 on every try (5+ spread over about 20 min), Cloudflare in front, no challenge on pages we need |
| `animenosub.com` | **same operator, not a second site**: a static "Official Domains" page that links only to `animenosub.to`. No mirror content |

## Protection and tiers

Lowest tier: **plain** for the site and every usable video host. Impersonate gives the same answers. No login, no
CAPTCHA on the site. `/wp-json/wp/v2/anime` answers 404. No rate limit seen at about 1 request/s. Site pages are large
(One Piece episode pages 780 kB).

## Endpoints (all GET, no headers needed)

| what | request | parsing |
|---|---|---|
| search | `/?s=<q>`, next pages `/page/<n>/?s=<q>` | 10 per page (loose match); `article.bs > div.bsx > a` with `href=/anime/<slug>/` and `title`; `.typez` = TV/Movie/BD/Special/…; `.ans-sub .ans-num`, `.ans-dub .ans-num` = episode counts (text `SUB`/`DUB` for movies). the last `a.page-numbers` link = page count (`?s=the`: 55) |
| show | `/anime/<slug>/` | `.alter` = comma-joined alt titles (romaji, English, native); `.spe` = Status, Released, Season ("Fall 2023"), Type, Episodes |
| episode list | same page, `div.eplister ul li > a` | the **whole** list in one page (One Piece: 1187 rows in one 564 kB page). `.epl-num` is the number ("01", "28", "Movie"), `.epl-title`, `.epl-date`. Newest first |
| servers | the episode page, `select.mirror > option` | `value` = base64 of an `<iframe>`; take `src` (add `https:` if it starts with `//`). On old pages the tag is uppercase `<IFRAME SRC=…>` or wrapped in a `<div>`: match case-insensitively. Option text = `SUB - Omega`, `DUB - Moon`, `RAW - Nova`, or just `Omega` / `English Sub - StreamSB` on old pages |
| catalog | `/sitemap_index.xml` → `anime-sitemap1..7.xml` | all shows |

Rules for an implementer:

- **Identify a server by the iframe host, never by the label.** On Frieren S2 ep 1 the labels are swapped
  ("Omega" = Byse, "Moon" = Vidmoly), and on A Gentle Noble's Vacation Recommendation ep 9 too.
- Read SUB / DUB / RAW from the start of the label with a loose pattern: `SUB- Omega` (no space) exists. No prefix = sub,
  or dub when the show is a dub entry.
- Episode slugs are not derivable: `…-episode-1`, `…-episode-01`, `…-episode-13-bd`, `…-episode-14-uncensored`,
  `…-episode-24-english-dubbed`, `…-english-dub`, `kimi-no-na-wa-your-name`. The v1 regex `-episode-[0-9.]+$` loses
  several of these. Other live examples: `…-episode-01-sub`, `…-episode-9-uncensored`. Keep the full slug from the list as the episode id.
- One Piece has 1187 rows: 1180 whole episodes (none missing) plus 7 recaps/specials numbered `1088.5`, `1004.5 SP`, …
  Keep whole numbers only.
- **No AniList or MAL id** on pages. Title matching only. One entry per cour, like AniList ("Spy x Family Part 2" = 13 episodes).
- **Dubs are either a separate show** (`…-dub`, 57 of them by slug) **or a `DUB - …` option on the same page** (newer
  shows, e.g. Bleach TYBW: The Calamity ep 10 has SUB, DUB and RAW on three hosts each). Search both and join them.
- RAW options are Japanese video with no subtitles. Never offer them as sub.
- Avoid live-action / LEGO / "Log" entries that search also returns.

## Library

1357 unique `/anime/` slugs in the 7 anime sitemaps, 57 of them dub duplicates, so **about 1,300 shows** (plus 88 post
sitemaps of roughly 200, so about 17,000 episode posts, estimated). Good from 2023, thin before (Steins;Gate and Naruto part 1 absent).

| test show | result |
|---|---|
| One Piece (21) | 1180 sub; 1161 dub entry. Ep 1 and 500 = MegaPlay only; **ep 1000 = RAW on dead hosts only (unplayable)**; ep 1150, 1180 = Vidmoly and others |
| Frieren (154587) | 28 sub (+ BD and dub entries). Vidmoly, Vtube work |
| Frieren S2 (182255) | 10 sub, 10 dub entry. Vidmoly works |
| Your Name (21519) | one entry, **all five mirrors dead or unusable** (StreamSB, Netu, Streamtape 404) |
| SPY x FAMILY Part 2 (142838) | 13 episodes, ep 1 only StreamSB (dead), Vtube (dead there), Netu (unusable): **not playable** |
| airing: Bleach TYBW The Calamity ep 10 | Vidmoly + Vidara, sub and dub, play |

Random sample of 12 shows (last episode of each): 9 of 12 have Vidmoly (listed, not all resolved), 3 of 12 have only
dead or captcha hosts as far as tested. Those 3 are old (2022 to early 2023).

## Servers

| label | host | upstream id | verdict |
|---|---|---|---|
| Omega | `vidmoly.net` (redirects to `vidmoly.biz`), `vidmoly.biz`, CDN `prx-*.vmpx.online`, `.vmget.online`, `.vmnow.online`, `box-*.vmcld.space` (rotating) | `vidmoly` | **works**, sub + dub verified, files from 2023 to now; some files are 404 (Dandadan ep 7 RAW) |
| Nova (new) | `vidaraa.cc`, CDN `*.s1q2105.com`, `*.97bf1.com` (rotating) | `vidara` | **works**, sub + dub verified, 1080p |
| Vtube | `vtbe.to` / `vtube.to`, CDN `strN.vtube.network` | `vtube` | **practically dead**: Frieren ep 1 plays, but 13 of 14 distinct files the re-check tried (2022 to 2024, incl. Frieren 12 and 20) answer a 687-byte stub that iframes one fixed dead embed |
| HD / Beta | `megaplay.buzz` (Beta = `/play.php?id=…&ep=…&lang=dub` that just iframes MegaPlay) | `megaplay` | **works**, soft English VTT, a mirror |
| Moon / FileMoon | `bysesayeveum.com` (Byse) | `byse` | **unusable**: `captcha_required: true` in `/api/videos/<code>/embed/settings`; playback needs PoW + image captcha + device fingerprint token. Not attempted |
| Nova (old) | `nova.upn.one/#<id>` | `upn` | **dead**: page is an empty shell that asks `/api/public/resolve?file1=<id>` (404 "not found" for a real id) and else says "under maintenance"; `/api/v1/video?id=` = 404 "Cannot GET" (twice). v1's Nova extractor is obsolete |
| StreamSB (`sblanh`, `sbface`, `sbfull`, `sblona`, `viewsb`, `embedsb`) | | `streamsb` | dead (bad TLS certificate on the two tried) |
| Netu | `waaw.to`, `hqq.to` | `netu` | obfuscated/captcha style player, not pursued |
| StreamWish | `wishfast.top` (parked), `streamwish.to` (522, later a 200 "Loading" shell with an obfuscated script; not pursued) | `streamwish` | not usable |
| Ani | `/play.php?id=<slug>` without `ep` | `megaplay` (not verified) | dead: "Not Found" (Witch Watch ep 8) |
| others seen | `streamtape.com` (404 on the one tried), `emturbovid.com` (timeout), `listeamed.net`, `streamsilk.com`, `streamhub.gg`, `videovard.sx` | | not verified beyond that |

### Vidmoly

`GET https://vidmoly.biz/embed-<code>.html` (no Referer needed; 200 bare and with a foreign one). The master is
**plain text** in the page: `sources: [{ file: 'https://prx-….vmpx.online/hls2/…/master.m3u8?t=…&s=…&e=43200&…' }]`.
Match `sources:\s*\[\{\s*file:\s*'([^']+)'`, not the first `file:` (that one is a thumbnail track). A packed `eval`
block exists but is not needed (ads). Master: 1920x1080 and 852x480 on new uploads (Ao Ashi S2 ep 9,
Nov 2026), 1600x900 and 852x480 or 1600x900 alone on others, 1280x720 on one old RAW: read it from the master, never
from the "1080p" in the title. Absolute variant
and segment URLs, real `.ts` (`video/MP2T`), 0 prefix bytes, unencrypted. Link life 43200 s by its `e=` parameter. The URL carries the
resolver's network number (`asn=`); whether it is enforced was not tested from another network, so treat as "maybe
ipLocked". The
code in the page can differ from the one embedded, so always read the page.

### Vidara

`POST https://vidaraa.cc/api/stream`, JSON body `{"filecode":"<id from /e/<id>>","device":"web","codecs":[]}`, no token
or cookie → `{ streaming_url, subtitles, default_sub_lang, thumbnail, vast_ads … }`. `streaming_url` is the HLS master.
`subtitles` was `null` on all 3 files (`[{language, file_path, type: 0}]` when present, per the page's JS). One rendition
1920x1080. Segments have names/MIME types of fonts and scripts (`seg_1920x1080_099.woff2`, `application/javascript`),
but they are **plain MPEG-TS, 0 bytes in front**. **Only the first segment carries the H.264
SPS/PPS** (checked on 3 files: segment 0 decodes, any later one alone does not, segment 0 + a later one does), although
the playlist says `EXT-X-INDEPENDENT-SEGMENTS`. Starting or resuming mid-episode in a player that has not loaded segment 0
may fail: test resume, and prefer Vidmoly as the default server. Relative segment URLs. The token in the URL holds the resolver's IP and an expiry about
8 h ahead. The IP is not enforced by what we saw: token issued for our IPv6, played over our IPv4 (200/206). A truly
different network was not tested, so treat as "maybe ipLocked". Never log or hand out the URL (leaks the server's IP).

### Vtube

`GET https://vtbe.to/embed-<code>.html`: `sources: [{file:"https://strN.vtube.network/hls/,<opaque>,.urlset/master.m3u8"}]`
in plain text. 1920x1080, real `.ts`. No `.m3u8` in the body = dead file.

### MegaPlay (upstream `megaplay`, shared by many sites)

1. `GET https://megaplay.buzz/stream/s-2/<episode>/<sub|dub>`: read `data-id="<n>"`.
2. `GET https://megaplay.buzz/stream/getSources?id=<n>` with `X-Requested-With: XMLHttpRequest` and the embed as Referer
   → `{ tracks, intro, outro, server, enc }`. **Changed since v1:** `sources.file` is gone, replaced by `enc`.
3. `enc` = base64url. Decrypt with **AES-256-CBC, PKCS#7**: key = the UTF-8 bytes of `SOURCE_ENC_KEY` zero-padded to 32,
   IV = `SOURCE_ENC_IV` cut/zero-padded to 16. Both constants are literals in `/lib/e1-player.min.js`
   (`const SOURCE_ENC_KEY="…",SOURCE_ENC_IV="…"`), so **read them from that file at run time** (today: key
   `i?LMTAx0Q6,:}50U`, IV `W0;27ToaUpl_P%'c`). Result JSON: `{ "file": "https://fetch.nexabloom.top/anime/<32hex>/<32hex>/master.m3u8" }`.
4. The player also appends `t=sub|dub` and an HMAC `token`. Neither was needed: master, variant, segment and VTT answer
   200 with only `Referer: https://megaplay.buzz/`.

Tracks: English `.vtt` (`…/subtitles/eng-2.vtt`, valid WEBVTT, soft). intro/outro in seconds. One Piece ep 1: 1440x1080
only; Boruto ep 5: 1080/720/480 and 7+ VTT languages. Segments are `seg-N-f1-v1-a1.jpg` (`image/jpeg`) or `.txt`
(`text/plain`) on rotating hosts: **plain MPEG-TS, 0 prefix bytes**.

## Segments actually downloaded (ffprobe)

| stream | result |
|---|---|
| Vidmoly, One Piece 1180 sub | h264 1600x900 + aac, 3.7 MB |
| Vidmoly, One Piece 1161 dub | h264 1600x900 + aac, 3.7 MB |
| Vidmoly, Frieren 1 sub; Bleach ep 10 sub | h264 1600x900 + aac |
| Vidara, One Piece 1180 sub; Bleach ep 10 sub; Bleach ep 10 dub | h264 1920x1080 + aac |
| Vtube, Frieren 1 sub | h264 1920x1080 + aac |
| MegaPlay, One Piece 1 sub and dub | h264 1440x1080 + aac |

The audio language was not checked by ear. **Hardsub confirmed** by looking at frames: burned-in English lines on Vidmoly
Frieren ep 1. On Vidara too (Ao Ashi S2 ep 9, re-check).

## Direct playback probe

| request | bare | ours | source Referer | CORS |
|---|---|---|---|---|
| Vidmoly master, variant, segment | 200 | 200 | 200 | `*` |
| Vidara master, variant, segment | 200 | 200 | 200 | `*` |
| Vtube master, variant, segment | 200 | 200 | 200 | `*` |
| MegaPlay master, variant, segment, VTT | **403** | **403** | 200 | `*` |

Same on plain and impersonate. No video CDN is challenged. MegaPlay blocks any Referer but its own with a Cloudflare
block page (also tried with `animenosub.to`: blocked). No `EXT-X-KEY` on any of them.

## Ads and traps

Site and hosts run pop-ups and VAST (Byse, Vidara, Vtube, Vidmoly) in their players. None is in the HLS. Nothing needs
them. Catalog also carries "uncensored" ecchi shows; it is not mostly adult.

## Re-check (second agent, other shows)

Search → show → episode list → servers → segment decoded with ffprobe, plain tier only: Vidmoly Ao Ashi S2 ep 9 sub
(1920x1080), Dandadan S2 ep 5 dub (1600x900), Under Ninja ep 7 sub (1600x900, 2023) and RAW (1280x720), Okitsura ep 2 sub
(1600x900); Vidara Ao Ashi S2 ep 9 sub, Choujun ep 5 sub and Bleach ep 10 dub (1920x1080); MegaPlay Boruto ep 5 sub and
One Piece ep 757 dub via Beta. All h264 + aac. Vidmoly: 13 of 13 sampled sub files (2023 to 2026 posts) have a
live master; 1 of 3 RAW files was 404. Sampled 2022 pages (Bocchi ep 3, Chainsaw Man ep 6, Shokei Shoujo ep 2) have dead or unusable hosts only.
MegaPlay-only: Boruto ep 5, Naruto Shippuden ep 250, One Piece 721, One Piece dub 142 and 757.
File titles on Vidmoly carry the uploader's tag on some uploads (`[AnimeNoSub] …`, `[Animenosub] …`), which supports "own accounts".

## Kind

**Mixed, mainly host.** The same file titles in one naming scheme ("One Piece - 1180 SUB [1080p]") appear on Vidmoly,
Byse and Vidara, with a RAW twin; Byse's upload time of One Piece 1180 is the same day as the episode post (about 80
minutes apart): a file-host account the site controls.
The Vtube embed sets the site as affiliate/referrer. The MegaPlay embeds (One Piece, Naruto Shippuden, Boruto: about 3,000 of the 17,000 posts, estimated) are a mirror.

## Scores

| library | reliability | subtitles | dub | ease | novelty | overall |
|---|---|---|---|---|---|---|
| 4 | 6 | 2 (hard; soft only via MegaPlay) | 5 | 8 | 5 | 5 |

**Recommendation: build-host.** Cheap (two simple extractors, Vidmoly and Vidara; Vtube is not worth one) and it gives an
independent set of 900p/1080p files, sub and dub, that a browser can play directly. Skip the MegaPlay part if another
source already covers MegaPlay. Skip Byse, Nova (old), Netu, StreamSB.
