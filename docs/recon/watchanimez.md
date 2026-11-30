# WatchAnimeX: recon notes (2026-11-30)

**In plain English:** WatchAnimeX frames or re-resolves players we already have (Re:Anime, MegaPlay, animeTVplus, AnimePapa), plus one library of its own:
a small API, keyed by AniList id, that lists its uploads on VOE, Uqload, Vidmoly and Byse. VOE works and one file carries Japanese, English and Hindi audio.
But the uploads mostly have no English subtitles, many episodes are missing, some are the wrong show, the API only answers the site itself, and the terms
forbid scraping. Skip, unless Hindi dubs become a goal.

Measured on tsss-server (Linux, home connection), curl, `plain` only. Site: Vite app on nginx, no challenge. `robots.txt` allows all but account pages
and `/search`; no AI rule. Headless browser not used: the provider list was read as text from the JS bundle (`watchPrefetch-*.js`).

## Servers (11 providers in the bundle)

| name on site | where | upstream | state |
|---|---|---|---|
| MAMA | `proxy.skillmds.tech/s6/servers/<anilist>/<ep>` | `reanime` (flixcloud) | 403 `forbidden` without Referer, not pursued |
| Server 15 | `megaplay.buzz/stream/ani/<anilist>/<ep>/<type>` | `megaplay` | same as ours |
| Server 15.1 | `s15-cdn.watchanimez.me/resolve/ani/…` (copy of MegaPlay through their proxy) | `megaplay` | 404 for Frieren 1 without Referer, not pursued |
| Papa | `animepapa.cyou` | `animepapa` = `megaplay` files, see [hinatatv.md](hinatatv.md) | not tested again |
| Selfhost, Selfhost 2 | `edge1-frankfut.animetvplus.site`, `animetvplus-dub.b-cdn.net`, `embed.animetvplus.site` | `animetvplus` | not tested again (**not** its own files) |
| Server 22 | `voe.sx/e/<code>` | `voe` | **works**, own uploads |
| Server 21 | `uqload.vc/embed-<code>.html` | `uqload` | 522 (host down) on 3 tries, 2 files |
| Server 13 | `vidmoly.org/embed-<code>.html` | `vidmoly` | 404 on 4 of 4 files (three asked on `.org`, two on `.biz`) |
| Server 14 | Byse/Filemoon codes | `byse` | not attempted (captcha/attestation, see [anigum.md](anigum.md)) |
| Server 20 | `blakiteapi.xyz` (listing) → Rumble CDN | `blakite` (Hindi) | read in the code only. Third-party API, its `/robots.txt` answers a web page. Not tested |

## Its own API ("watchembed")

| what | request | notes |
|---|---|---|
| show + episodes + links | `GET https://watchanimexembed.anshwatch.workers.dev/api/anime/<anilistId>` with `Referer: https://watchanimez.me/` | 403 `{"error":"forbidden_origin"}` without it; the Referer alone is enough. `episodes[]`: `episode`, `variant` (`legacy`, `dual`, `multi`), `voe_url`, `uqload_url`, `vmoly_url`, `byse_url`, `source_season`, `source_episode`. Unknown show: 404 `not_found` |
| one episode | `GET /api/episode/<anilistId>/<ep>?variant=` | read in the code, not called |

No search is needed (AniList ids). Its `robots.txt` is Cloudflare's content-signal text with no rules in it. The fields (`crawl_status`, `resolved_slug`, `source_season`)
show a program that copies from other places into its own file-host accounts. Evidence of own accounts: the titles follow one scheme
(`<Show>_ep<n>.mp4`, or `…-ToonsHub.mp4` release names).

| show | episodes listed |
|---|---|
| One Piece 21 | **192 of ~1180** (1-61, then gaps between 892 and 1155). Its one `multi` episode 1 is really "One Piece Heroines" (wrong show, by file title) |
| Frieren 154587 | 28 of 28, `legacy` |
| Frieren S2 182255 | 7 of 10 |
| Your Name 21519, SPY x FAMILY Part 2 142838 | 1 of 1, 13 of 13 |
| Re:ZERO 21355 | 64 under the 25-episode entry: later seasons are numbered on from it, so numbering needs care |
| Mob Psycho 100 21507 | 12 + two stray episodes from season 2 |
| AniList 1, 208025, 100784 | not found |

Sample of 30 AniList ids: airing 7/10 found, most popular pre-2011 shows 1/10 found (Dragon Ball, 57 of 153), popular 7/10 (Naruto Shippuden 355 of 500,
Black Clover 51 of 170). The library size is not published.

## VOE, verified

Extractor as in [anihq.md](anihq.md). 14 links opened, 13 resolved (one, Overgeared 1 `dual`, gave no redirect page). One rendition, 720p, TS from
byte 0, no encryption, CORS `*`.

| file | audio tracks in the master | captions |
|---|---|---|
| Frieren 1, Frieren S2 1, Your Name, SPY P2 1, One Piece 1, Mob Psycho 1, Heavy Knight 1 and 4 (`legacy`) | hi, ja, en | none |
| Mob Psycho 1 and Heavy Knight 1 (`multi`) | hi, en, ja | none |
| Heavy Knight 1 (`dual`) | ja, en | 14 languages, SRT at `/vtt/<code>_en.srt` on the VOE mirror domain (fetched, English closed captions with sound descriptions) |
| Overgeared 1 (`multi`) | ja, en, ar, fr, de, hi, it, pl, pt, es, th | 12 languages |

ffprobe/ffmpeg: Frieren 1 video h264 1280x720 + aac, and the three audio tracks decode to different sound (languages by label, not by ear). Heavy Knight `dual`
and Your Name: 4 s of video + audio decoded. **Subtitles of `legacy`:** no captions, and no burned-in text in 8 frames of Frieren 1, so a
Japanese-audio viewer most likely gets none. Master with no, foreign and VOE Referer: 200 (one foreign try gave a single 400, then 200).
The link is made for the resolver's network (see anihq): relay.

## Limits, stability, terms

Show API 3 of 3 (200, same size) over the session, about 50 calls to it in all. The player address comes from a free `workers.dev` name. Pop-up ads on the site only.
Terms page: "You agree not to abuse, **scrape**, overload…". Account optional.

Kind: **mixed** (mostly mirror, a small own library).

## Scores

| library | reliability | subtitles | dub | ease | novelty | overall |
|---|---|---|---|---|---|---|
| 3 | 4 | 2 | 7 | 7 | 4 | 4 |

**Recommendation: skip.** The one thing we lack is Hindi (and some other-language) audio; English dubs on VOE already come from AniHQ with a much fuller library.
If multi-language dubs are wanted later, it would be a small mirror source over the existing `voe` extractor, after weighing the terms and the origin check.
