# Gotaku: recon notes (2026-11-30)

**In plain English:** Gotaku is a genuine host with its own encoder, a big library (11,245 titles), clear AniList IDs,
no challenge and, unusually, a video CDN that needs no Referer and allows any origin. But the parts we need (episode list, embed
link, manifest, playlists and the start of every segment) are encrypted by the site, and the keys live in scripts
protected with a commercial anti-tamper obfuscator (Jscrambler style) that change with each site build. We can find shows but could
not turn an episode into a playable URL by reading the code. Skip for now.

## Domains

`gotaku.to` (main), `gotaku.ch`, `gotaku.li` (same app), `igotaku.to` (domain list). Player: `gotakuplay.nl`. All Cloudflare,
no challenge, `plain` tier works for everything listed (impersonate gives the same). Turnstile key in the page, not asked for
while browsing or watching.

## Open endpoints (`https://gotaku.to/api/v1`, plain JSON)

| what | request | notes |
|---|---|---|
| search | `GET /titles?q=<q>&limit=28` | `id`, `name`, `name_romaji`, `format`, `year`, `episodes {latest_sub, latest_dub, total}`; `meta.total` = result count. (`search=` is ignored) |
| list | `GET /titles?limit=28&sort=latest` | `meta.total` = **11,245** titles; `season=FALL&year=2026` etc. |
| show | `GET /titles/<id>` | `data.title.anilist_id` (One Piece: 21), `links.al`, `links.mal`; also seasons, relations |

Show = 6-character id (`gsrswx` One Piece, `vbhgad` Frieren, `zn70tz` Frieren S2).

## Encrypted endpoints (observed in a headless browser, replayed with plain curl)

| step | request | reply |
|---|---|---|
| episodes | `GET /titles/<id>/episodes?k=11` | `application/octet-stream`, 68 kB for One Piece; without `k`: HTTP 426 "A new version of the site is available" |
| episode | `GET /episodes/<epId>?k=11` | 115 bytes, encrypted |
| embed link | `GET /episodes/<epId>/embed?type=hard_sub&k=11` (other types not seen) | ~170 bytes, encrypted, yields `https://gotakuplay.nl/embed/<48 chars>` |
| embed page | `GET` that | `data-manifest-base` (`/embed/<n>/manifest`), `data-captions-base`, `data-manifest-stamp` (`<unix>.<sig>`), `data-download-url` |
| manifest | `GET <manifest-base>/<encrypted request token built with a random nonce>` | base64url text, ~1.1 kB, encrypted |
| master / variant | `GET https://<cdn>/p/1/<expiry>/<sig>/<token>` | `application/octet-stream`, encrypted m3u8 |
| segment | `GET https://<cdn>/s/1/<11 chars>.gif\|html\|css` | partly encrypted, see below |
| thumbnails | `GET https://<cdn>/s/1/<id>.gif` | plain WEBVTT |

`k` is the key/build number of the site bundle, so keys rotate with deployments. What the scripts show without running them:
API replies = 1 version byte + 12-byte IV + AES-GCM ciphertext (`subarray(1,13)`, `subarray(13)`), key by HKDF; playlists use a key derived from a
session `keySeed` plus a token taken from the playlist URL; the manifest request uses a random nonce and HKDF. Constants and
algorithm names are concealed strings (XOR key found, but the tables are filled with decoys, and index order depends on
runtime environment checks). The tables also hold text planted for AI tools (an off-topic harmful request); ignored.

## Segments (partly verified)

One Piece ep 1100 sub (a 2.7 MB `.gif`): **the first 8,272 bytes (44 × 188) are encrypted**, the rest is plain
MPEG-TS: 14,307 of 14,307 packets in sync. ffprobe on the plain rest: AAC audio and an unnamed video stream (its SPS/PPS are in the
encrypted head), 5.03 s. So a full decode is **not verified**. A one-off show loaded with `track=dub` opened the same player path (that show has no dub;
real dub not verified).

## CDN

`<word>-<nn>.<words><nn>.space` (`ivory-87.goldenoak24`, `glacier-92.clearmeadow26`, `slate-33.mildvalley74`, `nova-18.warmpath39`), Cloudflare fronted names not checked
further. Playback probe, plain and impersonate alike: master, variant and segment **200 with bare, ours and source headers, ACAO `*`**. Playlist
URLs carry an expiry about 10 minutes ahead; the page also works from a different client (browser → Node) on the same IP; IP lock not verified.

## Kind

host: own player domain, own CDN naming and segment format not seen elsewhere; everythingmoe says "own encode and server, watermark".
Hardsub (`type=hard_sub`), English only per the index; a captions endpoint exists (`data-captions-base`), soft subs not verified. No upstream of another
site appeared in the network log.

## Ads / stability

No ads seen. Every request OK on 3+ tries over 20 minutes. No 429.

## Scores

library 9, reliability 6 (keys rotate), subtitles 4, dub 7 (counts per title exposed; not verified), ease 1, novelty 8 → **overall 3**

**Recommendation: skip** (for now). Nothing to solve with a browser solver either: it is app-level encryption, not a challenge. Revisit if
someone publishes the key schedule or if a build ships unobfuscated.
