# shonen.to: recon notes (2026-11-30)

**In plain English:** Shonen is an AniList-based front end with three embedded players. Its own "Shonen" player passes through **Zoko** (a
separate host with its own encodes) and **MegaPlay** (through AniGato's proxy); the other two are ani.pm and VidNest. The About page says "playback depends on
third-party video services". It works well today, but everything in it is available directly from places we already know. Skip.

## Domains

`shonen.to` only. Cloudflare, no challenge page, `plain` tier. (Pages load Cloudflare's passive `jsd` script; never needed.)
The player's JS also names `cdn.shonen.to` ("Self-hosted" archive with signed `/media/` links) and `vidcloud.sbs`: **neither appeared in
any of the 17 answers we got** (popular, old, airing), so a self-hosted library is not verified.

## Endpoints (all `plain`)

| what | request | notes |
|---|---|---|
| search | `GET /suggest?q=<q>` | JSON `[{id (= **AniList id**), title, img, meta: "TV / 2023"}]`; needs 2+ letters |
| show | `GET /anime/<anilistId>` | HTML, episodes as `/watch/<id>/<n>` |
| watch | `GET /watch/<id>/<n>?lang=sub\|dub&server=shonen\|anipm\|vidnest` | HTML with the iframe |
| streams | `GET /sources/shonen?id=<anilistId>&episode=<n>&language=sub\|dub` | JSON `data.sources[] {file, type: hls, label, tracks[], intro, outro}`, `data.expiresAt`. Header `X-Shonen-Fast: 1` = first source only, quicker |

`/browse`, `/airing`, `/movies`, `/schedule` are HTML. Library: the AniList catalogue ("a broadcast date or episode count is not confirmation of a working
stream"), so the size is Zoko's / MegaPlay's; not counted. Entries = AniList entries, offset 0.

## Servers

| name | host | upstream | how |
|---|---|---|---|
| Shonen, source 1 | `/api/v1/zoko-media?u=…&e=…&k=media\|vtt&s=…` on shonen.to | **zoko** (`hls.dramahot.top`, segments `hls1.drama1.cfd`) | `u` = base64url of the real URL; `e` = expiry, `s` = signature |
| Shonen, source 2 | `anigato.lol/api/stream/proxy?url=s1.…` | **megaplay** (TikTok-CDN variant, as in anigato.md) | signed AniGato URLs |
| Golf (`anipm`) | iframe `ani.pm/embed/ani/<id>/<n>/<sub\|dub>` | **anipm** | see anipm.md |
| Bravo (`vidnest`) | iframe `vidnest.fun/anime/<id>/<n>/<sub\|dub>` | `vidnest` | page 200 (Next.js); its streams were not resolved (not verified) |

The Zoko link is the same file `zokoanime.video/stream/ani/<id>/<n>/<audio>` gives (see anichan.md).

**Verified segments (ffprobe h264 + aac):**

| episode | source | bytes | prefix | note |
|---|---|---|---|---|
| One Piece 1 sub | zoko, 1080p | 1,161,464 | 0 | **SHA-256 equal to MegaPlay's**: for this show Zoko only re-hosts MegaPlay's file |
| Frieren S2 1 sub | zoko, 1080p | 1,707,792 | 0 | a different encode from MegaPlay (180 segments vs 344; 360/720/1080) |
| Frieren S2 1 dub | zoko, 1080p | 2,923,964 | 0 | same |
| One Piece 1 sub | anigato | 1,161,716 | **252** (PNG) | MegaPlay (tcdn) |
| Frieren S2 1 sub / dub (360p variant) | anigato | 211,188 / 217,204 | **252** | MegaPlay (tcdn) |

No `EXT-X-KEY` in either. Both sources were offered for every test show: One Piece 1 and 1180, Frieren, Frieren S2 (sub, dub), Your Name, SPY P2 (sub, dub), Kanata Kara 9
(airing), Steins;Gate, and six popular older shows.

Subtitles: soft VTT. Zoko: English (13 languages on Kanata Kara; none on Your Name, where the file is hard-subbed per anichan.md). AniGato: MegaPlay's tracks plus machine translations
(about 21). No ASS.

## CDN needs (probe)

| request | bare | our site | `https://shonen.to/` | CORS |
|---|---|---|---|---|
| zoko-media (master, variant, segment, vtt) | 200 | 403 | 403 | none |
| anigato master | 403 plain / 200 impersonate | 403 | 200 | `https://shonen.to` / `*` |
| anigato variant | 403 plain / 200 impersonate | 403 | 200 | `*` |
| TikTok-CDN segment | 200 | 200 | 200 | `*` |
| anigato vtt | 200 | 200 | 200 | `https://shonen.to` |

zoko-media refuses every cross-site-looking request that carries an `Origin` (also its own: the probe sends Referer + Origin together; Referer alone was 200 in all downloads).
The links are signed and expire (`expiresAt`). IP lock: the JS speaks of "expired/IP-bound tokens"; not tested.

## Ads, limits, stability

No ad script seen on the pages; Telegram/Discord links. Optional accounts with CAPTCHA (not used). Source lookup 1-3 s. 3 of 3 tries 200 (0.8-1.9 s for `/suggest`), all 17
source lookups 200. No rate limit hit.

## Kind: mirror

Every stream names its upstream in its URL; the About page says so too.

## Scores

| library | reliability | subtitles | dub | ease | novelty |
|---|---|---|---|---|---|
| 8 | 6 | 6 | 8 | 8 | 1 |

**Recommendation: skip.** Build `zoko` directly (it accepts AniList ids, see anichan.md) and `megaplay`, `anipm` directly. New knowledge for a `zoko` source: it
re-hosts MegaPlay's file for some shows (One Piece 1) and its own encode for others (Frieren S2).
