# 123anime (123animehub.cc): recon notes (2026-11-30)

**Plain English:** An old 9anime-style front end from the same people as AniWaves, playing from the same EchoVideo servers. Its one
advantage: it sometimes serves the 1080p ladder where AniWaves serves only 720p, and its video hosts allow any site (CORS `*`), so a browser could
play it directly. It has one server per episode, always hardsub, and no AniList/MAL IDs.

## Domains

`123animehub.cc` (Cloudflare, no challenge, `plain`); `123animes.ru` and `w1.123animes.ru` redirect to it. `123anime.la`, `animixplay.la`: no answer (1 try).
Uses pop-under ad scripts; plain requests only, JS read as text.

## Endpoints (all `plain` GET; send `X-Requested-With: XMLHttpRequest` to `/ajax/`)

| what | request | notes |
|---|---|---|
| quick search | `/ajax/film/search?keyword=<q>` | `{html}`: `/anime/<slug>`, title, English title in `data-jtitle`, last ep, year, status |
| search | `/search?keyword=<q>` | HTML; ~33 of the links are sidebar, filter on the main list. Pagination not verified |
| info | `/ajax/film/tooltip/<slug>/<ep>`, `/anime/<slug>` | type, genres, year |
| episodes | `/ajax/film/sv?id=<slug>` | `{html}`; all episodes in one answer (One Piece 1182 rows): `<a data-id="<slug>/<ep>" data-base="<ep>">` |
| embed | `/ajax/episode/info?epr=<slug>/<ep>/vidstreaming.io&ts=001` | `{target: "https://play2.echovideo.ru/embed-3/<hex>", type:"iframe"}` |

Sub and dub are **separate slugs** (`<slug>` and `<slug>-dub`). Seasons and split cours are separate (`spy-x-family-part-2`: 13 episodes, 1-13).
The tabs "F5 - HQ" and "No Ads 4" both resolve to the same embed type; the server name in `epr` made no visible difference (re-check: `epr=<slug>/<ep>/0` and `/10` return the same master and a byte-identical first segment; `ts` is not needed).

## Server (one)

| server | host | upstream | how |
|---|---|---|---|
| EchoVideo | `play2.echovideo.ru/embed-3/<id>` | `echovideo` | `GET /embed-3/getSources?id=<id>` -> `{sources:"<master>"}`; no tracks, intro or outro. Same extractor as `aniwaves.md` |

Masters on `eu-cdn1.dragonbyte.cc/cdn/<hex>?t.m3u8` (content type `image/jpeg`, it is text). Variants and segments are relative `/cdn/<hex>` paths.

| checked | result |
|---|---|
| Frieren 1 sub | 360/480/720/**1080p**; first segment ffprobe: TS at byte 0, h264 1920x1080 + aac `jpn` |
| Frieren 1 dub, Your Name, SPY Part 2 ep 13, One Piece dub 1, "Tensei Goblin" 9 (airing) | master 200, 720p only (segment not downloaded here) |
| Frieren S2 1, One Piece 1180, "Kanata kara" 9 (airing) | master 200, 360-1080p |

Dub segment: downloaded in the re-check (`vinland-saga-dub` ep 2): TS at byte 0, 720p h264 + aac. Sub of the same episode: 720p only (no 1080p rung). Hardsub confirmed on a decoded frame.

Playback probe: master and segment 200 in all six combinations, **CORS `*`** -> direct play possible. No key, no token, no expiry visible;
the master was still 200 about 35 min later. IP-lock: none visible (not tested from a second IP).

## Library, limits, stability

Claims 10,000+; not counted (`/az-all-anime/<letter>`). Sitemap is empty. No limit hit at ~1 request/s; 3 rounds OK, home page 150 KB.

## Kind: host (same host as AniWaves)

Same operator network and same `dragonbyte.cc` paths: for Frieren 1 the two sites returned **the identical master token**, on different edge hosts.
Re-check on Vinland Saga 2: same path tokens on both sites, but different cuts (336 segments on `eu-cdn1.dragonbyte.cc/cdn/`, 148 on `px.roburnt10.store/cdns/`); the decoded pictures are identical (SSIM 1.0), so it is the same encode.
The slugs in the CDN's sprite and subtitle paths are this site's own.
As a separate source it adds no new upstream.

## Scores

library 8, reliability 7, subtitles 2, dub 7, ease 9, novelty 3 (once AniWaves exists). **Recommendation: build-mirror, low priority**: adds only the 1080p ladder and
CORS-open hosts for some episodes of the `echovideo` upstream. Simplest as a second resolver inside the AniWaves source.
