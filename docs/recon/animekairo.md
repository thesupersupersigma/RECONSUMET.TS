# animekai.ro / MegaVid: recon notes (2026-11-30)

**In plain English:** animekai.ro is a **brand clone** of AnimeKai (unrelated people, ad scripts; plain requests only, never run its
scripts). It is an Anikoto-style front end with two kinds of server: MegaPlay, and the owner's own embed service **MegaVid**
(`megavid.buzz`). MegaVid keeps its **own 480p/720p re-encodes, the sub ones with English subtitles burnt in** (at least partly MegaPlay's video with
MegaPlay's own English text), found by MAL or AniList id with one plain request, and needs no token or decryption. Some copies are
damaged (see below). Its value is as a hard-sub fallback that a browser can play without a relay; quality
and subtitles are worse than MegaPlay's.

## Domains

| domain | status (2026-11-30) |
|---|---|
| `animekai.ro` | 200, Cloudflare, no challenge. `/` is a landing page, `/home` the real one |
| `animepahe.ng` | same group per the index, 200 (brand clone too; not visited further) |
| `megavid.buzz` | embed service, also called "Anime Player" (also does Asian drama via KissKH) |
| `cp.megavid.buzz`, `cdn.megavid.buzz` | its stored copies: playlists / segments (Cloudflare) |
| `s-90.megavid.se` | **does not resolve** here; AnimeX's CDN name (`s-91` resolves) |

## Endpoints (all `plain`)

| what | request | notes |
|---|---|---|
| **stream** | `GET https://megavid.buzz/mal/<malId>/<ep>/<sub\|dub>/source?noax=1` (or `/ani/<anilistId>/…`) | JSON, no headers. `mega:true` = its own copy; `mega:false` = a proxied MegaPlay stream (skip, or fallback); `{"status":"missing","code":404}` = none |
| search | `GET animekai.ro/filter?keyword=<q>` or `/ajax/anime/search?keyword=<q>` (JSON with HTML) | links `/anime/<slug>` |
| show/watch | `GET /watch/<slug>/ep-<n>` | HTML; all episodes inline (`data-num`, `data-sub`, `data-dub`, `data-ids`; One Piece 1180 in one page) plus the servers of that episode (`data-link-id`) |
| servers | `GET /ajax/server/list?servers=<data-ids>` | JSON with HTML |
| embed URL | `GET /ajax/server?get=<data-link-id>` (`X-Requested-With: XMLHttpRequest`) | `result.url` |

No AniList/MAL id in the HTML, but the MegaVid embed URL of any episode contains the **MAL id** (`megavid.buzz/mal/60636/10/sub`). The site is not needed
when the MAL/AniList id is known. Entries follow MAL, episodes from 1, offset 0.

## Servers

| site name | embed | upstream | notes |
|---|---|---|---|
| Ani-HD | `megavid.buzz/mal/<mal>/<ep>/<type>` | **megavid** (own copy) / animex / megaplay | see below |
| HD | `megaplay.buzz/stream/s-2/<id>/<type>` | megaplay | see kotoplay.md |
| HD-1 / Vidstream-1 | `megaplay.buzz/videojs/stream/s-2/…` | megaplay | same id |

`/source` picks one of three backends:
1. default → `animex:true`, `providers` yuki/zuna/sora/nero, URL on `s-90.megavid.se/uwu/v1.…` (upstream `animex`; host does not resolve here, **not verified**).
2. `?noax=1` → its own copy when it has one (`cp.megavid.buzz/hls/<uuid>/playlist.m3u8`, `type:"hls"`), else 3.
   With `noax=1` and no own copy you get 3, with `mega:false`. `axsv=sora` (Odd Taxi 1) also fell through to 3.
3. `?provider=1` → `megavid.buzz/vid/<opaque>` = MegaPlay through its proxy. Confirmed: Odd Taxi 1 sub and dub first segments have the same MD5 as
   MegaPlay's. Needs Referer `https://megavid.buzz/` on playlists and segments (bare plain = 403).

Because 1 is the default and its host does not resolve (NXDOMAIN at two public resolvers too; the same path on `s-91` is 404), **always send `noax=1`**:
without it Ani-HD does not play.

### Own copy

`cp.megavid.buzz/hls/<uuid>/playlist.m3u8` (480p + 720p) → `…/720p/video.m3u8` → `cdn.megavid.buzz/<uuid>/720p/videoN.ts`, 4 s segments. Unsigned,
no expiry or IP binding seen, no key, **plain MPEG-TS, 0 bytes prefix**. Same path layout as Bunny Stream behind its own domain.
ffprobe: Frieren 1 sub 480p and 720p, Frieren 1 dub 720p: h264 + aac. One Piece 1 is 4:3 (640x480/960x720).

| | Frieren 1 | Frieren S2 1 | Your Name | SPY P2 1 | One Piece 1 | OP 1180 | Bleach TYBW 10 |
|---|---|---|---|---|---|---|---|
| sub | own | own | own | own | own | proxy | own |
| dub | own | not checked | own | own | own | OP 1161 dub: proxy | not checked |

**Subtitles: burnt in.** Looked at frames: Frieren 1 ("We'll have to look for work once we're back."), Frieren S2, Your Name and Bleach all have English text in
the picture. Dub copies are **not** hard-subbed (Vinland Saga 5 dub, checked during dialogue). The soft tracks returned next to it (MegaPlay's VTT, up to 9 languages) would show **twice**: ignore them for `mega:true` sub streams.
MegaPlay's Frieren at the same second has no burnt-in text, and Your Name's burnt-in line is different from MegaPlay's, so these are not MegaPlay's
files remuxed. But the re-check found MegaPlay **re-encoded**: Vinland Saga 5 (sub 1484.05 s, dub 1466.55 s; MegaPlay 1484.05 / 1466.49) and Bocchi 3
have the lines of MegaPlay's English VTT burnt in, word for word in every frame sampled. Toradora 3 and Dandadan 2 have the same length as MegaPlay's copy on Zoko (to 0.2 s).
So the storage and encode are MegaVid's, the content is largely `megaplay`; not verified for every show.

**Copies can be incomplete.** Bocchi 3 sub (MAL 47917) is 1331 s instead of 1420 s: in sync at 600 s, about 30 s of material gone by 1240 s, 85-89 s by the
ending, with no gap in the playlist. Compare the `EXTINF` sum with the expected length and drop the copy if it is much shorter. Any soft
track or intro/outro times from elsewhere would not fit such a file. Vinland Saga 5, Toradora 3 and Dandadan 2 are complete.

Re-check, other shows than the table above: Vinland Saga 5 own sub + own dub, Toradora 3 / Bocchi 3 / Dandadan 2 own sub; Toradora 3 and
Dandadan 2 dub and Odd Taxi 1 (both) only the proxy; Bocchi 3 dub missing. First segments ffprobe as h264 854x480 + aac, TS at byte 0.

### Direct playback (probe)

| request | bare | ours | own Referer | CORS |
|---|---|---|---|---|
| `/source` JSON | 200 | 200 | 200 | only `https://megavid.buzz` (call it server-side) |
| master, variant (`cp.`) | 200 | **403** | 200 | `*` |
| segment (`cdn.`) | 200 | 200 | 200 | `*` |
| VTT (`megavid.buzz/sub/…`) | **403** | **403** | 200 | only `megavid.buzz` |

The `cp.` 403 is about the **Referer**: a foreign `Origin` without a Referer got 200. So a player with `referrerPolicy: no-referrer` should play it directly (not tested in a
browser); otherwise relay only the playlists.

## Library

animekai.ro: "8,612 anime" in its own filter page (359 pages). MegaVid own copies: 12 of 21 assorted MAL ids (episode 1, sub): popular shows yes, older/rarer ones (Legend of the
Galactic Heroes, Kaiba, Ping Pong, Aria, Akira, Precure, Cardcaptor Sakura) only the MegaPlay proxy. Newest One Piece episodes: proxy.

## Ads, limits, stability

Ad scripts (`*.bepearlmoujiks.com`), Histats, forms for login (unused). The embed refuses to run outside an iframe (the JSON does not care). No rate limit hit. 3 of 3 for
site (0.55-0.8 s) and for `/source` + `cp.` (0.3-1.0 s).

## Kind

animekai.ro: mirror (MegaPlay) plus its owner's own host. MegaVid's `mega:true` copies: **host** (own re-encode, own storage,
though at least partly made from MegaPlay's files); its other answers are mirrors.

## Scores

| library | reliability | subtitles | dub | ease | novelty |
|---|---|---|---|---|---|
| 6 | 4 | 2 | 4 | 9 | 3 |

**Dropped in the build (2026-11-30):** nothing on megavid.buzz says which episodes exist, its docs want the calling site to be an allowed origin, and its robots.txt disallows ClaudeBot. First recommendation: **build-host, low priority**, as `megavid` (call `megavid.buzz/mal/…/source?noax=1`, accept only `mega:true`, hard-sub, 720p max). Never go
through animekai.ro. It adds an independent, browser-playable copy; skip it if hard subs are unwanted.

Not verified: AnimeX backend streams; how many episodes are stored; whether airing episodes are stored quickly (Bleach 10 was).
