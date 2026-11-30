# animeTVplus / AniHosts: recon notes (2026-11-30)

**In plain English:** animeTVplus (`animetvplus.xyz`) and AniHosts (`anihosts.xyz`) are two front ends of the same video store, "Edge". The address of
every file follows from the MyAnimeList id and the episode number, with no token, header, expiry or IP lock. **The files are re-uploads of other sites'
encodes**: Re:Anime's (FlixCloud) and MegaPlay's. So this is a second copy that keeps playing when those hosts are down, not another release.
MegaPlay's files are another cut than the one the site's subtitles are timed for, so we play those as dubs only. The hosts are free Cloudflare Workers
with a daily request cap; we go from one to the next.

Full recon: `docs/recon/animetvplus.md`, `docs/recon/anihosts.md`.

## Endpoints (all `plain` tier, no headers)

| what | request | notes |
|---|---|---|
| id → show | `GET embed.animetvplus.site/home/embed/{mal,anilist}/<id>/1` | `<script id="state-data">`: `mal`, `anilist`, `title`, `episodes` (of another server, can be short); no `mal` = unknown title. nginx, not capped: health uses it |
| episode count | `GET catalog.animetvplus.site/api/episodes/<mal>?v=v2-cache-guard` | only `num_episodes`: the rows can be numbered like the parent show (SPY x FAMILY Part 2: 14-25). Cached for long, so it can lag; we take the larger of the two counts |
| video | `GET <edge host>/v/<mal>/<ep>/{sub,dub}.m3u8` | 404 = no such episode or audio |
| subtitles, chapters | `GET cdn.anihosts.xyz/<mal>/<ep>` (or `cdn.animetvplus.site`) | first call per episode about 9 s, then 0.4 s; 404 = none stored |

Show id = MAL id, episode id = `<malId>/<n>`, numbering from 1 per MAL entry, offset 0. `search` returns nothing: `lookup` is exact, and a title the site
knows isn't always stored. `lookup` returns null when the site has another AniList id for that MAL id or when episode 1 is missing on Edge
(so also for Renegade Immortal, whose episode 1 is missing while 100 is there).

## Hosts and the daily cap

`edge.anihosts.xyz`, `edge.animetvplus.{com,site,xyz}`: same paths, same files, in that order. Over its cap a Worker answers 429 "error code: 1027" until
00:00 UTC (`edge.animetvplus.xyz` did on 2026-11-30 at 23:06 UTC). What is in its cache is still served then: typically the master and recent
segments, while the variant playlists are refused. So a host only counts if a `HEAD` of the first variant (muxed: the last segment) works
too. After a 429 we leave a host alone for an hour or until 00:00 UTC, without retries.
Not used for video: `cdn.animetvplus.site` (`.txt` names; capped exactly like that when tested, unplayable) and `cdn.anihosts.xyz` (its `.txt` playlists point back at
`edge.anihosts.xyz`, or at the raw `/dx/` images).
`getStreams` returns the first two hosts that work, for the player to switch to when a cap hits in mid-episode. One 404 isn't believed, two are.

## Two layouts

| | master | muxed |
|---|---|---|
| `sub.m3u8` / `dub.m3u8` | master: one audio group (`LANGUAGE` jpn / eng) + 1080p (some 720/480 too) | a media playlist, 1080p |
| origin | Re:Anime's FlixCloud | MegaPlay |
| the site's subtitles | fit: 0.0 ± 0.3 s on 14 of 14 measured (below) | **off by -1 to +19 s**, `sync_shift_s` says 0 |
| we offer | sub (if a dialogue track exists) and dub | **dub only**, without subtitles and intro/outro |

- Muxed pictures are clean: no burnt-in subtitles in the frames of 8 of 8 (40834/3, 37521/1, 50265/1, 50602/13, 48508/1, 40748/5, 33352/5, 32182/2). With no subtitles that
  fit, they are useless as sub, so `getStreams` refuses. `embed.animetvplus.site/tracks` is the same list, not a replacement.
- One show can mix both (SPY x FAMILY Part 2: episode 1 master, 13 muxed). Of 30 well-known shows' episode 1, 19 were master and 11 muxed.
- Master pictures are clean too: no subtitles stored = no sub (e.g. MAL 25907).
- Sync measured by correlating the cues with the voice band of the audio: 52991/1, 21/1180, 21/1000, 32281/1, 50602/1, 64340/10, 61039/1, 59978/1, 11061/100, 457/1, 1/5, 38000/4,
  20/220, 269/366. (21/1000 and 1/5 are weak peaks.) The same method gives +10.1 and +18.3 s on the muxed 40834/3 and 37521/1.
- Segments are called `.png` but are plain MPEG-TS from byte 0. Audio segments of the master layout are about 120 s (5 MB).

## Subtitles

The list is Re:Anime's, mirrored (`"source":"reanime"`): ASS, SRT or VTT, up to 19 tracks. We drop tracks with 0 cues, with a `sync_shift_s`, and lists
from any other source. For sub we also drop the AI "dubtitle" tracks (they follow the English dub); for dub the English signs track is the default.
Track URLs are rewritten to the host that gave the list. Fonts aren't passed on.
Chapters: the site looks for "op"/"ed" anywhere in a chapter title ("Itomori Town that Disappear**ed**" became the outro of Your Name, 4.5 minutes of film), so
we only believe titles that are an opening or ending by name.

## Left out

`/dx/` (raw links into TikTok's image CDN, where the operator stores the files as PNGs; they can be purged any time), Kaze (`uqload.vc` answered HTTP 522 all evening;
some entries are Re:Anime's FlixCloud), Megaplay (has its own source), Miko (down).

## Playback

Playlists, segments and subtitles answer 200 with CORS `*` whatever the Origin/Referer: direct browser playback works, no Referer needed.
