# KotoTV: recon notes (2026-11-30)

**In plain English:** KotoTV looks like Anikoto but is run by someone else. It serves Anikoto's (MegaPlay's) video files
through its own server: the segment we downloaded is byte-for-byte the same file. What it adds is convenience: its
playlists, segments and subtitles need no Referer and allow every origin, so a browser on any site could play them
directly, and the player data is only XOR-ed with a fixed word.

## Domains

`kototv.to` (site), `player.kototv.to` (player, playlists, segments, subtitles). Cloudflare, no challenge, plain tier.
everythingmoe names `hls.hiasian.to` as another host: not seen in the streams we resolved, not visited.

## Endpoints (all `plain`)

| what | request | notes |
|---|---|---|
| search | `GET /api/ajax/search?q=<q>` | JSON `results[]`: `id`, `title` (English only), `slug`, `episodes`, `format` (= airing status), `score`. Slow: 1-3 s. No year, no ids |
| browse | `GET /anime?q=<q>`, `?page=N`, `?letter=A`, `?status=releasing` | HTML |
| show | `GET /anime/<slug>` | HTML, no external ids |
| episodes + player | `GET /anime/<slug>/watch/<n>[/dub]` | every episode as `data-num` with `data-sub` / `data-dub` 0/1 (One Piece: 1180, 1161 dubbed), `window.__WATCH_CFG__` with `baseEmbedUrl` = `https://player.kototv.to/embed/<id>` |
| player | `GET player.kototv.to/embed/<id>/<sub\|dub>` | `window.__P = "<blob>"` |

**MAL id:** only after decoding the player: `download_url` = `/api/mapper/<malId>/<ep>/<sub|dub>` (missing on some
episodes). AniList ids are not shown. Matching has to go by title, with the MAL id as confirmation.

**Decode `__P`:** base64 → bytes XOR the repeating ASCII key `otaku-embed-v1` → UTF-8 JSON: `src` (master),
`subtitles[]` (`lang`, `label`, `default`, `src`), `skip.intro/outro` (`start`, `end`), `download_url`, `video_id`.
The same player software and key are used by `zokoanime.video` (see anichan.md).

## Library

9133 titles (shown on `/anime`, 381 pages). Posters come from Anikoto's image CDN. Found: One Piece 1180 sub / 1161 dub,
Frieren, Frieren S2, Your Name, SPY x FAMILY Part 2, airing "I'm Dating a Dark Summoner" ep 9. Separate entries per cour,
numbered from 1.

## Servers

| name | host | upstream | how |
|---|---|---|---|
| Server 1 | `player.kototv.to/stream/<32 hex>/master.m3u8` | **megaplay** | `__P.src` |
| Server 2 (`?server=2`) | the same `src` in the episode compared (One Piece 1 sub) | megaplay | same |

Master → `/stream/<id>/variant/index-f1-v1-a1.m3u8` → `/stream/<id>/segment/seg-N-….jpg`, all on `player.kototv.to`.

**Verified:** One Piece 1 sub: 1,161,464 bytes, `video/mp2t`, 0 bytes prefix, h264 1440x1080 + aac (ffprobe), SHA-256
equal to MegaPlay's segment. One Piece 1 dub: 1,155,448 bytes (= MegaPlay's size), ffprobe ok. Your Name sub: 3,835,576
bytes (= MegaPlay's). No key, single quality per file where MegaPlay has a single one. Re-checked independently with
Toradora! 4: sub and dub segments 1 are byte-identical to MegaPlay's (`s_id` 4954), 0 bytes prefix, 1080p; `?server=2`
returned the same `src` there too.

Subtitles: soft VTT, the same tracks and languages as MegaPlay (SPY P2: 13 languages). **`lang` cannot be trusted**:
Toradora! 4 marks its Portuguese and Spanish tracks `en`, so take the language from `label`. Only VTT seen; no ASS. Your Name
lists an English track that is an **empty** `WEBVTT` file, and MegaPlay's file is hard-subbed: check that a VTT has cues.

## CDN needs (probe, plain)

| request | bare | our site | its Referer | CORS |
|---|---|---|---|---|
| master, variant, segment, vtt | 200 | 200 | 200 | `*` |

Ranges work (206). No Referer, no cookie, no expiry in the URL, not IP-locked as far as seen (no second address tried).
**Playable directly from any site**, no relay.

## Ads, limits, stability

No ad script was seen in the player page. No limit hit at 1 request/s. Site 0.9 s per page, player 0.6-0.7 s, 3 of 3 tries
fine. Segments are cached by Cloudflare (`cf-cache-status`) in front of a LiteSpeed server, `last-modified` = the moment
of the request: it fetches from upstream on demand. If it stops paying for that bandwidth it is gone.

## Kind: mirror

Same file bytes, same segment names, same gaps in the numbering, same subtitle file names as MegaPlay; new site, no own
encodes found.

## Scores

| library | reliability | subtitles | dub | ease | novelty |
|---|---|---|---|---|---|
| 9 | 5 | 6 | 9 | 8 | 3 |

**Recommendation: build-mirror**, low priority and after kotoplay. It adds nothing to the library, only a Referer-free,
CORS-open copy of MegaPlay that a browser can play without a relay. Skip it if direct playback is not wanted.
