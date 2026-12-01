# 0neko: recon notes (2026-11-30)

> **Dropped in the build (2026-12-01).** It plays from the start, but on the airing shows only the first segment carries the H.264 parameter sets
> (SPS/PPS): later segments don't decode on their own, so resuming mid-episode can't start (checked on 5 episodes; only Frieren is fine). Its
> library is about 30 shows, with no long-running show, movie or dub.

**In plain English:** 0neko is a small ad-free site built on AniList pages. Its default server, "Neko", is its own: the site uploads raw
fansub-group releases (video plus up to 10 languages of styled ASS subtitles with fonts) as attachments in Discord and serves the playlists
from its own API, keyed by AniList ID. It is the easiest host to read we could wish for, no key, no crypto, no headers. The catch is the
size: only the currently airing season and a handful of other shows (19 of 74 checked), sub only, mostly 720p. The site's other servers are scrapers of KickAssAnime,
AniKoto and Anixo (itself a MegaPlay relay) and add nothing.

Measured on tsss-server (Linux, home connection).

## Domains

| domain | status |
|---|---|
| `beta.0neko.cc` | the site (React SPA, Cloudflare, no challenge, plain tier), 200 on every try |
| `0neko.cc` | 302 → `beta.0neko.cc` |
| `sh.0neko.cc` | the Neko API (own host), plain tier, about 60 calls over 25 min all answered |
| `s3.0neko.cfd` (main), `s8.0neko.cc` (backup) | "Anivexa API 2.2.1", an open scraper API run by the site |
| `p2.0neko.cfd`, `p67.0neko.cc`, `p5.0neko.cc` | its stream proxies; p2 = 429 (Cloudflare 1027, worker quota used up), p67 = 521, p5 answers `{"status":"ok"}` on `/` (re-check; proxying not tried) |

`GET https://beta.0neko.cc/backend.json` lists these hosts (`backends.main/backup`, `proxies`, `neko`). Read `neko` from there, default `https://sh.0neko.cc`.

## Neko endpoints (plain tier, no headers, no cookies)

Search and metadata come from AniList in the browser. There is no search on the site and no list of what Neko has (`/`, `/series`, `/library` = 404).

| what | request | reply |
|---|---|---|
| show | `GET https://sh.0neko.cc/series/<anilistId>` | `{anilistId, title, titleEnglish, totalEpisodes\|null, episodesUploaded, qualities[], episodes:[{episode, qualities[], duration (s), subs, master, subsUrl}]}`; 404 `{"error":"series not found"}`. Can be 200 with an empty `episodes` (191656): treat as "no match" |
| master | `GET https://sh.0neko.cc/watch/<anilistId>.<ep>.m3u8` | HLS master; variants are relative `<anilistId>.<quality>.<ep>.m3u8` |
| variant | `GET https://sh.0neko.cc/watch/<anilistId>.<720p>.<ep>.m3u8` | media playlist, absolute segment URLs `https://cdn.discordapp.com/attachments/<chan>/<id>/chunk_000.ts?ex=…&is=…&hm=…` |
| subtitles | `GET https://sh.0neko.cc/subs/<anilistId>.<ep>.json` | `{subtitles:[{lang (ISO 639-2), title, default, url}], fonts:[{name, url}]}`: ASS on `cdn.discordapp.com` (signed, 24 h), **fonts on `https://sh.0neko.cc/fonts/<sha256>`** (corrected in the re-check) |

Our ids: show = AniList id, episode = `<anilistId>/<ep>`. Match exact, offset 0, **no search needed** (a search can be answered by the caller's
AniList id). Entries follow AniList. No MAL ids.

## Library

Checked the 40 trending and the 40 most popular AniList shows (74 distinct ids, 2026-11-30): **19 listed, 18 with video**. 16 are airing this
season or last (e.g. 195516 ep 1-8, 212888 ep 1-9, 180136 21 of 26, 185874, 178083, 206814), plus Slime S4 (24/24), Mushoku Tensei III (14/14); none of the popular back catalog.
Separately: Frieren 154587 (28/28) is there.
Estimate: 30-60 shows, growing weekly with the season (not more precise: no list endpoint).

| show | Neko |
|---|---|
| One Piece 21, Frieren S2 182255, Your Name 21519, SPY x FAMILY Part 2 142838 | 404 |
| Frieren 154587 | 28/28, 720p, ASS in 9 languages, 19 fonts |
| airing: The Apothecary Diaries S3 195516 | 8/12, 720p, ASS in 10 languages, 17 fonts |
| 207329 (airing) | 7/12, 1080p + 720p + 480p |

## Video: verified

- First segment downloaded and checked with ffprobe for 154587, 195516, 207329 (1080p) and 182205: plain MPEG-TS from byte 0 (**0 bytes** prefix), h264
  + aac (`jpn`), 8 to 12 s, 3.3 to 6.7 MB. Re-check, other show (185756 ep 4): same, decodes. Muxed, unencrypted (no key), no alternate audio. Content type is the odd `text/vnd.trolltech.linguist`.
- 720p is most shows' only quality (1 of 18 has 1080p/480p). Bitrate is high (BANDWIDTH 4.4 to 6.7 Mbit/s for 720p, 13.7 for 1080p).
- **Soft subtitles**, real ASS: header says `[Erai-raws] English (US)` / titles `CR_English`; eng (default), por, spa x2, ara, fre, ger, ita, rus, sometimes pol.
- **No dub**: the site skips Neko when dub is selected.
- Discord links are signed for 24 h (`ex - is` = 86400 s); `sh.0neko.cc` reuses them (6.8 to 23.9 h left in 20+ samples; corrected in the build). Not IP-locked by parameter. Fetch
  playlists at play time, never cache over a few hours.

Playback probe (`--referer https://beta.0neko.cc/`), same on plain and impersonate:

| request | host | bare | ours | site's Referer | CORS |
|---|---|---|---|---|---|
| master, variant, subs JSON | `sh.0neko.cc` | 200 | 200 | 200 | only `https://beta.0neko.cc` (none for ours) |
| font | `sh.0neko.cc/fonts/…` | 200 | 200 | 200 | only `https://beta.0neko.cc` (none for ours) |
| segment, ASS | `cdn.discordapp.com` | 200 | 200 | 200 | echoes the caller's origin |

→ Segments and ASS can be played **directly** by a browser; the two playlists, the subs JSON and the **fonts** need the relay (no headers to add). Good for
small-upload servers. Segment throughput 14 MB/s.

## Other servers (mirrors)

`GET https://s3.0neko.cfd/episodes/<provider>/<anilistId>?map=false`, `/watch/<provider>/<anilistId>/<sub|dub>/<provider>-<ep>`; the root lists the providers it scrapes
(mkissa, reanime, anikoto, animegg, anineko, anidbapp, 2dhive, animenosub, anizone, aniwaves, anibd, senshi, kaa, animedunya, animeonsen, anixo).
The site itself uses two. Other providers were not tried.

| name on site | upstream | state |
|---|---|---|
| Yagi | `kaa` (`hls.krussdomi.com` master, `subst.krussdomi.com` VTT, Referer `krussdomi.com`) | API works (One Piece 1198 episodes, Frieren, Frieren S2; sub and dub). Re-check: 185756 ep 4 master → 1080p TS segment (0 prefix bytes) decoded; `dub` has no own file, the master has Japanese + English audio. See [kaa.md](kaa.md) |
| Inu | `anikoto` | broken: "No results found on Anikoto" for all 5 shows tried (2 more in the re-check) |
| Anixo | **`megaplay`** (corrected in the re-check; `anixo.buzz/embed/ani/<id>/<ep>` is only a relay) | 403 to a bare request, 200 with Referer `https://beta.0neko.cc/`. The page's own JSON says it is a "scraper relay for megaplay.buzz and anikototv", and its stream tokens (XOR-ed text) start with `https://megap…`. 185756 ep 4: 1080p TS segment via `anixo.buzz/api/stream/m3u8?t=…` (image-CDN segments behind it) decoded. Page carries ads and bot checks: use MegaPlay itself |

## Protections, ads, stability

Cloudflare without a challenge. No ads except inside the Anixo embed. Login (Discord) only for lists. Rate limits not hit at 1 request/s.
Risk: the files live in someone's Discord channels, a takedown of the server kills the whole library at once. Site is labelled BETA.

Kind: **host**. Evidence: the Neko API returns only Discord attachments in the site's own channels, the player calls it "Our self-hosted source", and
none of the sources we know has this layout.

## Scores (0-10)

library 2, reliability 6, subtitles 10, dub 0, ease 10, novelty 7. Overall 6.

**Recommendation: build-host** (Neko server only; ignore the Anivexa API). Half a day of work at most, adds an independent direct-playable ASS source for the current season.
