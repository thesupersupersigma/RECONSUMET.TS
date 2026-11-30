# AniHosts: recon notes (2026-11-30)

**In plain English:** AniHosts (a YouTube-looking site) is a front end of **animeTVplus** (`animetvplus.xyz`, a separate
row in the index): same player files, same subtitle store, same "Edge" video store. Its Edge server is the simplest
thing we have seen: the playlist URL is built from the MAL id and the episode number, no API call, no token, no Referer,
plain HTTPS, and CORS is `*` on playlists, segments **and** subtitles, so a player on our site can play it
directly, without our relay. Every test show was there in sub, and in dub except One Piece's newest episode. Catch: the videos are re-uploads, not own encodes. Every Edge stream we
compared is a copy of Re:Anime's FlixCloud (6 of 6 "master" episodes) or of MegaPlay (4 of 4 "muxed" ones), so it is a second copy, not a second
release. On the muxed ones the site's own subtitles are **out of sync** (measured -1.1 to +19 s), see "Subtitles".
Build it once for AniHosts + animeTVplus.

## Domains

`anihosts.xyz` (everythingmoe #32), plain HTTP 200, no challenge, no ads seen on the watch page. First home-page load in the
index took 11 s; 2 s here. Related hosts: `edge.anihosts.xyz` (video), `cdn.anihosts.xyz` (subtitles),
`catalog.animetvplus.site`, `cdn.animetvplus.site`. `player/dx.js` lists equivalent Edge hosts:
`edge.animetvplus.{xyz,com,site}`, `cdn.animetvplus.site`, `boxN.animetvplus.xyz` (same paths). `edge.animetvplus.xyz` answered our one
request with **429** (Cloudflare's "This website has been temporarily rate limited" page, error 1027 = Worker daily quota used up) while `edge.anihosts.xyz` was fine the whole time, so prefer the latter and handle 429.

## Endpoints (all `plain`, no headers needed)

| what | request | notes |
|---|---|---|
| **AniList → show** | `GET https://anihosts.xyz/p/home/embed/anilist/<anilistId>/<ep>` (or `/mal/<malId>/<ep>`) | HTML with one `<script id="state-data">` JSON: `mal`, `anilist`, `title`, `episodes[]` (all numbers, also for One Piece: 1..1180), `total`, `status` (`ready` / `unknown_title` / `no_episode`), `source` + `src` = the "Kaze" embed. One request gives id mapping + episode list. Verified for 21, 182255, 21519, 142838 |
| search | `GET /api/feed?type=category&page=1&perPage=24&search=<q>` | `items[]`: `id` (= **MAL id**), `slug` (`<title>-<malId>`), `title`, `japaneseTitle`, `type`, `status`, `totalEpisodes`, `subCount`; `pageInfo.hasNextPage`. Max 60 per page. **Seasons are merged under season 1** (searching "frieren" returns only 52991) |
| season list | `GET /api/season?slug=<slug>&season=<n>` | `episodes[]`: `number`, `title`, `thumbnail`, `ids` = `"<mal>:<ep>:<season>"`, so it gives each season's own MAL id (SPY x FAMILY season 2 → `50602:1:1`, 13 episodes) |
| watch page | `GET /watch/<slug>/<ep>?season=<n>&audio=sub&server=edge\|kaze\|mega` | RSC payload, only carries the player iframe URL |

Our ids: show = `<malId>` (one per AniList entry, numbering from 1, offset 0), episode = `<malId>/<ep>`. AniList id ↔ MAL id comes from
the state JSON, so matching is exact and no title search is needed.

## Servers

### Edge (the one to build)

`https://edge.anihosts.xyz/v/<malId>/<ep>/{master,sub,dub}.m3u8`. 404 "not found" = no such episode/audio.
Two layouts, told apart by the body:

1. **Master** (most shows): `#EXT-X-MEDIA TYPE=AUDIO` groups `audio_sub.m3u8` (`jpn`) and `audio_dub.m3u8` (`eng`), video
   `video.m3u8` (1080p), sometimes also `video_720.m3u8` and `video_480.m3u8` (One Piece 1180). `master.m3u8` has
   both audio groups; `sub.m3u8` / `dub.m3u8` are the same master with one group.
2. **Muxed media playlist** (SPY x FAMILY 50265 ep 1, 50602 ep 13; on the recheck 40834 ep 3, 37521 ep 1, 32182 ep 2, 40748 ep 5):
   `sub.m3u8` / `dub.m3u8` are media playlists directly (no `#EXT-X-STREAM-INF`). The four rechecked are MegaPlay's files (see "Kind"; the two SPY ones
   were not compared). So always use `sub.m3u8` / `dub.m3u8`, never
   assume `master.m3u8`.

Segments `video/seg-av1-<n>.png`, `sub/seg-av1-<n>.png` ("av1" is only a name): content-type `image/png` but the body is **plain MPEG-TS from byte 0 (0 bytes
of prefix)**. No AES key. ffprobe (first segments, downloaded): Frieren ep 1 h264 1920x1080 + separate aac for sub and dub; One Piece
1180 h264 1080p and 854x480; SPY x FAMILY ep 1 sub and dub h264 1080p + aac. Audio segment length varies by show: ~120 s / ~4.8 MB in those samples, 4 to 6 s on
Mushishi, Cowboy Bebop and SPY x FAMILY Part 2. RESOLUTION in the master is not always true (Cowboy Bebop ep 5 says 1920x1080, is 1448x1080; Naruto ep 5 says the same, is 704x480).

**Where the bytes are:** `GET https://anihosts.xyz/dx/<mal>/<ep>/<track>.txt` is the same playlist with the raw storage: images uploaded to
TikTok's ad CDN (`p16/p19-ad-site-sign-sg.tiktokcdn.com/ad-site-i18n-sg/<date+hash>~…image`), `EXT-X-BYTERANGE:<len>@2963`.
Each file = **2963 bytes of a real PNG, then the TS XORed with 0xFF** (verified: XOR of the raw bytes with Edge's output is 0xFF throughout the sample).
Upload dates in the names are 2026-11-14 for Frieren. Edge undoes both; we do not need `/dx/` (fallback only; the links carry
`x-expires`).

### Kaze (second choice)

`src` from the state JSON: usually `https://uqload.vc/embed-<code>.html` (Frieren, Frieren S2, One Piece, Your Name, SPY x FAMILY), sometimes
`https://flixcloud.cc/e/<id>?v=2` (SPY x FAMILY Part 2, Cowboy Bebop = upstream `reanime`, drop it). On the recheck: 25 of 27 episodes
with a ready Kaze were uqload, 2 flixcloud. `total`/`episodes` can be short (Renegade Immortal: 5 of 180).
Uqload is a shared XFileSharing host. The embed state calls these the site's own uploads ("No episodes have been uploaded for this title yet"), so
the account is presumably theirs (not verified).
Playlist: fetch the embed page, unpack the standard Dean-Edwards `eval(function(p,a,c,k,e,d)…)` block, take
`sources:[{file:"https://strm12.uqload.vc/hls2/…_,l,n,h,.urlset/master.m3u8?t=…&e=14400…"}]` (4 h expiry) and
`tracks[]` (soft VTT `…_eng.vtt`; ignore `kind:"thumbnails"` and `/srt/empty.srt`). Master: 360/720/1080p, Japanese + English (+ more) audio groups.
First 360p segment: MPEG-TS from byte 0, h264 640x360 + aac.

### Megaplay

`https://megaplay.buzz/stream/mal/<mal>/<ep>/<sub|dub>`: plain embed of `megaplay`. Use that source's extractor; drop here.

## Subtitles (soft, styled)

`GET https://cdn.anihosts.xyz/<mal>/<ep>` → `tracks[]` (`label`, `group`, `language`, `role` full/signs, `format` ass/srt, `default`, `sync_shift_s`, `url`,
`files.{ass,srt,vtt}`), `fonts[]` (`families`, `url`), `chapters.{intro,outro}` (seconds). Filters `?tracks=eng&role=full&format=ass` exist.
URLs point at `cdn.animetvplus.site`; the same path works on `cdn.anihosts.xyz`.
`"source": "reanime"`: the track list is Re:Anime's, mirrored. 1 to 19 tracks, up to 15 languages, ASS or SRT plus a converted VTT.
**The first call per episode takes ~9.4 s** (cold lookup on every show tried), then ~0.5 s: request it in parallel and give it a 15 s timeout.
**Out of sync on the muxed layout (measured).** Those videos are MegaPlay's cut while the subtitles and `chapters` are timed for Re:Anime's cut, and
`sync_shift_s` was 0 on every track, so it does not correct it. Same lines compared with MegaPlay's own VTT, which is timed for that video
(seconds to add to the cdn subtitles, constant through the episode): Ranking of Kings 3 **+11.0**, Vinland Saga 1 **+19.1**, Jujutsu Kaisen 5 **-1.1**; Mob Psycho 2 not comparable.
So on a muxed `sub.m3u8` do not offer the cdn subtitles/chapters unshifted: take MegaPlay's VTT + intro/outro, measure the shift against it, or skip the
server for sub. Master-layout videos are Re:Anime's own cut, so the subtitles fit those (inferred from identical duration + frames).

## CDN needs

Probe (`tools/playback-check/probe.ts`), same on `plain` and `impersonate`:

| request | host | bare | ours | source Referer | CORS |
|---|---|---|---|---|---|
| master, variant | `edge.anihosts.xyz` | 200 | 200 | 200 | `*` |
| segment | `edge.anihosts.xyz` | 200 | 200 | 200 | `*` |
| subtitle .ass | `cdn.anihosts.xyz` | 200 | 200 | 200 | `*` |
| raw segment | `*.tiktokcdn.com` | 200 | 200 | 200 | `*` |
| uqload master / segment | `strm12.uqload.vc` | 200 | **105-byte decoy, status 200** | 200 | `*` |

No key, no cookies, no IP lock, no expiry on Edge URLs (playlists cached 30 to 60 s, segments immutable). **Edge plays directly from
a browser.** Uqload needs no Referer but rejects a foreign Origin/Referer with a fake 200, so it needs the relay.

## Library

Sitemap: 408 show pages (seasons merged). Edge holds more than the site lists: of 25 titles sampled evenly from the sitemap
24 had a sub and 12 a dub on episode 1; 10 of 12 further shows tried by MAL id (Death Note, Trigun, Gintama, Pokemon, …; Rurouni Kenshin 1996 was one of the two missing) were there.
Estimate: 400+ listed shows; Edge total unknown but larger (not counted). Long runners complete at the ends checked (One Piece 1, 500, 1179, 1180; Naruto 220; Shippuden 500; Bleach 366;
Conan 1). Airing show from its lists: Overgeared (MAL 64340) ep 10 sub + dub present.

| test show | MAL | Edge sub | Edge dub |
|---|---|---|---|
| One Piece 1 / 1000 / 1180 | 21 | yes / yes / yes | yes / yes / no |
| Frieren 1, 28 | 52991 | yes | yes |
| Frieren S2 1 | 59978 | yes | yes |
| Your Name | 32281 | yes | yes |
| SPY x FAMILY Part 2 1, 13 | 50602 | yes | yes |
| Overgeared 10 (airing) | 64340 | yes | yes |

Episode past the end (52991/29, 21/1181, 50602/25) → 404, so a wrong mapping cannot return another show's video.

## Kind: host (a re-uploader)

Files are stored in storage the operator fills (TikTok ad CDN uploads scrambled with its own scheme, its uqload account), so it keeps working when the origin is
down. But the content is copied (rechecked 2026-11-30 on other shows, first video segment, decoded frames compared with ffmpeg `framemd5`):

| Edge layout | episodes (MAL/ep) | identical to | how |
|---|---|---|---|
| master | 457/1, 1/5, 21/1100, 11061/100, 38000/4, 50602/1 (+ Frieren 1) | FlixCloud (`reanime`) | same total duration to the ms, same frames; 457/1 and Frieren 1 byte-identical after AES |
| muxed | 40834/3, 37521/1, 32182/2 | MegaPlay (`megaplay`) | same segment count, durations, frames; 32182/2 byte-identical |
| muxed | 40748/5 | MegaPlay (`megaplay`) | same segment count and duration only |

No Edge stream compared was of its own origin (not checked: whether any exist). `/dx/` was checked for 40834/3 and 457/1: TikTok ad image, 2963-byte PNG prefix, XOR 0xFF = exactly
Edge's bytes, so these are stored uploads, not a live proxy. Upstream id: storage `animetvplus` for Edge, but the encode behind it is `reanime` (master) or `megaplay` (muxed);
`uqload` (sometimes `reanime`) for Kaze; `megaplay` for Megaplay.

## Stability, ads, limits

~150 requests over an hour at about 1/s: no 429, no failure on Edge. Three spaced health tries all 200. Segments 1 to 8 MB in 0.9 to 2.7 s.
Risk: if `edge.anihosts.xyz` is a Worker with a quota too, it can go 429 late in the day (seen on the sister host only): treat 429 as "server down", fall back to Kaze. TikTok can purge the ad images at any time, and the raw links expire (Edge re-signs; not verified).

## Scores

| library | reliability | subtitles | dub | ease of building | novelty | overall |
|---|---|---|---|---|---|---|
| 8 | 8 | 7 (muxed layout out of sync) | 8 | 10 | 3 (copies of Re:Anime / MegaPlay) | **7** |

**Recommendation: build-host** (as one source with animeTVplus). Worth it for direct playback and for having a copy when FlixCloud is down.
