# AniClipse: recon notes (2026-11-30)

**In plain English:** AniClipse (also anikoto.cx) is a slow front end. Its one working server, "Kaze", is **Zokoanime** passed through a
Cloudflare Worker that belongs to VidHawk: the first segment is byte-for-byte Zoko's. Nothing of its own turned up.

| what | finding |
|---|---|
| alive | yes, but **slow**: front page 10.4-11 s on all 5 loads (plain and impersonate alike), server list 12.8 s x3, search 20 s x2, title page one timeout at 40 s and one 60 s. Stream calls 0.3-0.8 s |
| tier | **plain**. Turnstile only on sign-up/login pages as far as the code shows |
| robots.txt | none (404 page) |
| ids | own ids (`sousou-no-frieren-xe13vre1`), AniList-shaped search results without the AniList id |
| search | `GET /api/anime/search?q=&page=1&perPage=6` → `data.Page.media[]` with `subDub {sub, dub}` |
| servers | `GET /api/watch/servers?mid=<full id>&episode=<n>` |
| stream | `GET /api/watch/episode?mid=&title=&episode=&server=kaze&type=sub\|dub` with `Referer: https://aniclipse.com/title/<short id>`; without the Referer 401 `WATCH_TICKET` |
| Frieren / One Piece | both: Frieren 28 sub / 28 dub, One Piece 1180 / 1161 (exactly MegaPlay's counts in kotoplay.md) |

| server | upstream | state |
|---|---|---|
| kaze | **zoko** via `vidhawk-hls-edge.useapolloapp.workers.dev` (`/hls.m3u8?t=`, `/seg.ts?t=`) | Frieren 1 sub + dub and One Piece 1 sub answer 200 |
| hoshi | unknown | listed everywhere, 500 "Failed to fetch episode" on 3 of 3 (Frieren sub, dub; One Piece sub) |
| megaplay, animo, vidhawk, anilink, vidbolt (iframes) | megaplay; `anixo.buzz`; `vidhawk.buzz`; `anilink.cc`; `vidbolt.pro` | in the code, switched off (`embedsEnabled: false`). vidhawk and anilink disallow ClaudeBot in robots.txt, vidbolt disallows everybody: not followed |

**Proof that kaze = zoko** (Frieren 1 sub): same master (360p 900000, 720p 3000000, 1080p 5300000), same 195 segments and durations (1559.92 s), first 360p segment
885,856 bytes with equal SHA-256 (`1bbddda1…`) downloaded from both. MegaPlay's file is a different one (340 segments). One Piece 1: first segment 1,161,464 bytes,
h264 1440x1080 + aac, 0 bytes of prefix: the size shonen.md recorded for Zoko and MegaPlay.

Subtitles: one soft English VTT. CDN: the Worker answers without any Referer (200, `video/mp2t`), but gave no `Access-Control-Allow-Origin` for a foreign origin.

**Side finding for the zoko source:** `zokoanime.video/stream/ani/154587/1/sub` is **404**, while `/stream/mal/52991/1/sub` works. Its AniList mapping has holes:
try the MAL id too before saying "not there".

**Adds:** only a Referer-free copy of Zoko on someone else's Worker. Useful when Zoko's own host is unreachable from a network, but the site's 10-20 s
answers and the per-page ticket make it a poor backup.

| library | reliability | subtitles | dub | ease | novelty |
|---|---|---|---|---|---|
| 7 | 3 | 4 | 6 | 6 | 1 |

**Recommendation: skip.** Use `zoko` directly.
