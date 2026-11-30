# AniMixPlay.pw / .fun (ex Kayoanimetv): recon notes (2026-11-30)

**In plain English:** A brand clone of the old AniMixPlay. It answers plain requests and is easy to read, but it hosts nothing: every
episode we opened plays through MegaPlay (the servers behind KotoPlay/Anikoto), which we can reach directly and more completely. The newer
"MP" server links carry the Anikoto and MAL ids openly; the older "FHD" ones are dead HiAnime links from 2025 that now end at the same MegaPlay
embed. The "videos on 4shared" in the index is out of date: none found. **Skip: it adds nothing over MegaPlay.**

> **Warning, brand clone:** not the original AniMixPlay (`animixplay.to` now only shows "AniMixPlay - Goodbye."). Pop/banner ad networks
> (Adsterra, A-Ads, Monetag), an adblock nag and a `disable-devtool` script. Plain requests only; no script was run.

## Domains

| domain | result |
|---|---|
| `animixplay.pw` | 200, Cloudflare, no challenge, `plain` |
| `animixplay.fun` | redirects to `.pw` |
| `kayoanimetv.com` | no DNS |
| `animixplay.best` | parked redirect/ad page (401 or a JS redirect): avoid |
| `animixplay.to` | farewell page of the original, unrelated |

Stable: about 30 requests spread through the session all answered, except `/anime-sitemap.xml` (500, 1 try). No rate limit seen.

## Endpoints (all `plain`)

| what | request | notes |
|---|---|---|
| search | `POST /api/lsearch` form `qfast=<q>` | `{result: "<html>"}`: `<a href=".../anime/<slug>-f<id>" title="...">`, at most ~12 hits; the type label is wrong ("Movie" for everything). No CSRF token or cookie needed |
| full list | `/az-list?page=N` | 56 shows per page, 250 pages |
| show | `/anime/<slug>-f<id>` | type, status, aired; link to episode 1; `/ani/<n>` redirects here |
| episodes | `/ajax/item.js?item=<f id>&slug=<slug>&eid=<n or empty>&complete_status=<s>` (URL is in the show page) | text with the **latest** episodes only |
| episode | `/watch/<slug>-episode-<n>-e<subitem>` | iframe of the first server, and a signed `/ajax/stats.js?...&mal=<MAL id>...&signature=...` URL |
| servers + all episodes | that `stats.js` URL | text: full episode list (One Piece 1181 buttons) and the server buttons. Read as text, never run |

**IDs:** MAL id in the `stats.js` URL (Frieren 52991, S2 59978, One Piece 21, Your Name 32281, SPY P2 50602), also in base64 `data-source`.
No AniList ids. Seasons and split cours are separate (SPY x FAMILY Part 2: 13 episodes, 1-13).
**Library:** 250 pages x 56 = about 14,000 entries including spin-offs (page 1 and 250 counted; the rest not verified).

## Servers

A button has `data-name`, `data-play`, `data-serverid`, and `data-source` = base64 text saying where it was scraped from.

| button | `data-source` decoded | `data-play` | leads to | upstream | state |
|---|---|---|---|---|---|
| MP-Sub / MP-Dub (33) | `sv_anikoto@<anikoto id>@<mal>@<ep>@sub` | `s-2/<id>/sub` or `/dub` | `https://megaplay.buzz/stream/<data-play>` | megaplay | works |
| MP-Hsub (33, "clone2") | same | `s-2/<id>/hsub` | same | megaplay | `Error - MegaPlay` on 3 of 3 |
| FHD-1 / FHD-2 (22) | `sv_zoro@0@<slug>?ep=<id>` | base64 of a HiAnime-era `*.netmagcdn.com` link (expired July 2025), or `MA==` | `/zembed?...` -> `player.aniwave.asia/embed/megaplay/?id=<ep id>&type=sub` -> `megaplay.buzz/stream/s-2/<ep id>/sub` | megaplay | works through MegaPlay's copy |

Resolve a MegaPlay embed exactly as in `kotoplay.md` ("Resolving a MegaPlay embed"); re-run from here today, it still works.

Verified (first segment downloaded, ffprobe):

| id | show | result |
|---|---|---|
| 107257/sub | Frieren 1 (FHD button) | master 1080/360; TS at byte 0; h264 1920x1080 + aac; 9 soft VTT languages |
| 163517/sub, /dub | Frieren S2 1 | 1080/720/360; TS at byte 0; h264 1080p + aac; soft English VTT |
| 2142/dub | One Piece 1 | 1080/360; TS at byte 0; h264 1440x1080 + aac |
| 57910/sub | Your Name (FHD button only, no dub button) | 1080/360; TS at byte 0; no tracks (hardsub per `kotoplay.md`) |
| 94360/sub | SPY P2 1 (FHD buttons) | 1080/360; TS at byte 0; 13 soft languages |
| 452819/sub | Mahou Shoujo Ikusei Keikaku: Restart 1 (airing, from the home page) | 1080/720/360; TS at byte 0; no caption track |
| 452819/dub | same | **broken upstream**: the master answers 200 with a "404 Not Found" text |

Three `/random` shows (old OVAs) had only FHD buttons. No other host seen in 9 shows.

## CDN (probe, Frieren S2 1 sub; plain and impersonate give the same)

| request | host | bare | our site | Referer megaplay.buzz | CORS |
|---|---|---|---|---|---|
| master, variant | `fetch.nexabloom.top` | 403 | 403 | 200 | `*` |
| segment | `*.shadowcdn.lol` (rotating names) | 403 | 403 | 200 | `*` |
| subtitle | `*.distantdaydreams.org` | 403 | 403 | 200 | `*` |

No AES key, no challenge on the CDN, no signature in the URLs; IP locking not checked from a second address.

**Kind: mirror** (own button data names `anikoto` and `zoro`; own footer says it stores no videos).

## Scores

library 8, reliability 6, subtitles 7, dub 6, ease 7, novelty 0 (once MegaPlay is built). **Recommendation: skip.**

Not verified: the "download" links, whether the FHD dub buttons still work on older shows.
