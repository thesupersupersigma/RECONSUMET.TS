# Mmani.com: recon notes (2026-11-30)

**In plain English:** Mmani (formerly Anime Defenders / AniBD, a Vietnamese-run site) re-encodes mostly Blu-ray releases
to 1080p/720p at 60 fps and keeps them on its own storage, with a soft English subtitle file per episode. Its whole
catalog is keyed by AniList id, so it needs no matching at all. Sub only, English only. The video segments and subtitles
can be loaded by a browser directly. Around 1.7% of the entries are adult and must be filtered.

Measured on tsss-server (Linux, home connection). Everything below was requested live unless it says "not verified".

## Adult content note

The site is **not mostly adult**: of the 1717 listed entries, 29 are tagged "Hentai" and 324 "ANI16+" (307 "Ecchi").
No adult title was opened. **The source must drop** entries whose `postanigenres` or `postseasontype` contains `Hentai`.
Since lookup is by AniList id, also refuse AniList media with `isAdult` (an entry can exist without being listed, see below).
Thumbnails are uncensored, so don't reuse the site's images.

## Domains

| domain | status |
|---|---|
| `mmani.com` | the site, 200 on all tries (6+ over about 25 min), Cloudflare, no challenge |
| `anibd.app`, `ani.lol`, `animedefenders.me` | redirect to `mmani.com` |
| `play.anien.top` | player and playlists |
| `jsdelivr1` … `jsdelivr6` `.23t3k20.top` | video segments and subtitles (number follows the `id=mmaniN` of the player URL; N = 1 to 6 seen, segments downloaded from all six) |
| `playeng.animeapps.top` | **old player, dead**: 502 on 5 tries (`/r2/…` and `/b2/…`, spread over a few minutes) |

## Protection and tier

**plain** everywhere, impersonate identical. Two header gates:

- `/ajax.php?…` answers 403 without `X-KF-Req: <24 hex>`. The value is in every page: the last argument of the inline script
  that wraps `window.fetch` (`…}})(window.fetch, "<24 hex>");`). It did not change in about 20 min; read it from the home page, cache it, refresh on 403.
- `play.anien.top` **redirects to `https://cloud.google.com/` (a 200 HTML page of 2 MB after following!)** when the Referer is
  missing or foreign. `https://mmani.com/` and `https://play.anien.top/` both work for playlists. The relay must treat a redirect off the
  host as "blocked".

## Endpoints

The page's fetch wrapper turns `/ajax.php?name` + `?a=b` into `/ajax.php?name&a=b`. All GET, with `X-KF-Req` (Referer sent too, need not verified).

| what | request | notes |
|---|---|---|
| search | `/ajax.php?search&keyword=<q>&page=1&limit=20` | `data[]`: `postid`, `postname`, **`anilist`**, `postyear`, `anitypes`, `postseasontype` (BD / TV-WEB / Airing / Hentai / …), `postanigenres`, `postnoti` ("9/13"); `pagination`. Matches romaji titles: "your name" and "kimi no na wa" do not find the movie |
| catalog | `/ajax.php?filter&page=<n>&limit=100` | the whole list, 18 pages, newest first; also has `romaji`, `english`, `native`, `anisynonyms`, `ani_episodes`, `ani_start_date` |
| show | `/ajax.php?single&postid=<id>` | same fields |
| **episodes** | `/ajax.php?episodes&epid=<AniList id>` | `[{ server_name: "S-sub", id: 10, server_data: [{ name: "01", slug: "01", link: "154587ebd1" }, …] }]`; `[]` = not on the site. Whole list in one answer (One Piece 1180 rows, 152 kB) |
| **servers** | `/ajax.php?eplink&data=<link>` | `[{ server: "R-HD", link: "https://play.anien.top/playsub.php?id=mmani2&sub=sub&url=<fileId>" }, { server: "SR", … }]` |

Our ids: show = AniList id, episode = `<anilistId>/<slug>`; take `link` from the list, do not build it (`…ebd1`, `…e1`, `21eop1web`,
`21eop1180`, `21519ebd` all exist). The episodes endpoint takes the AniList id directly, so **search is optional**: Your Name (21519) is in no
list or search result, but `episodes&epid=21519` returns a row (with dead servers: unlisted = not migrated yet). Numbering is per AniList entry, offset 0.

## Library

Filter listing: 1717 entries, **all 1717 with a unique AniList id**, about 20,000 episodes by AniList's counts (real number
lower for airing shows). 1378 are BD, 1278 TV, 219 movies. 59 tagged Airing. 2010s and 2020s dominate.

| test show | result |
|---|---|
| One Piece (21) | 1180 episodes, 720p early (ep 1), 1080p + 720p late (ep 1180) |
| Frieren (154587) | 28 (BD) |
| Frieren S2 (182255) | 10 (BD) |
| Your Name (21519) | an (unlisted) episode row exists, but both servers are the **dead old player** (502): not playable |
| SPY x FAMILY Part 2 (142838) | **absent** (`[]`); part 1 (140960, 12), S2, S3 and the movie are there |
| airing: Tokyo Revengers: Santen Sensou-hen (178083, home page) | 9/13, plays |

Dub: none (only an `S-sub` server on every show checked, no title tagged dub).

## Video

1. `GET` the `link` with Referer `https://mmani.com/`. The page has `window.PLAYER_CONFIG = {"videoUrl":"/hls/<id>/<base64 of url>/index.m3u8","tracks":[{"label":"English","file":"https://jsdelivr2.23t3k20.top/<fileId>/sub.vtt","kind":"captions","default":true}],…};` (plain JSON, no crypto).
   The playlist path can also be built: `/hls/<id param>/<base64(url param), no padding changes>/index.m3u8`. Reading the page is safer (it lists the subtitles).
2. `GET https://play.anien.top<videoUrl>` (Referer as above): a plain media playlist (no master), about 280 to 313 segments of 4 to 6 s, absolute URLs
   `https://jsdelivrN.23t3k20.top/<fileId>/<fileId>-mmani-000.jpg`, no key, no tokens, no expiry.
3. Segments are called `.jpg` (`image/jpeg`) but are **plain MPEG-TS from byte 0: 0 prefix bytes**.

`R-HD` = 1080p, `SR` is **usually** 720p but not always (Kaze ga Tsuyoku Fuiteiru 1: only `SR`, and it is 1080p by ffprobe): take the quality from the `1080p`/`720p` in `fileId`, not from the server name. Some episodes have only one of them. `SB` = old player, dead. `fileId` = `<yyyymmddhhmmss><720p|1080p><digits>`.

| segment downloaded | ffprobe |
|---|---|
| Frieren 1 R-HD | h264 1920x1080 60 fps + aac jpn, 6.0 s, 1.4 MB |
| Frieren 1 SR | h264 1280x720 60 fps + aac jpn |
| One Piece 1 SR | h264 1280x720 60 fps + aac jpn, 3.5 MB for 6 s |
| One Piece 1180 R-HD | h264 1920x1080 60 fps + aac jpn, 4.8 MB for 6 s |
| Tokyo Revengers (airing) 1 R-HD | h264 1920x1080 60 fps + aac jpn, 1.0 MB |

All video is 60 fps (interpolated or duplicated frames) and the bitrate can be high (one segment of 5.9 MB / 6 s = 8 Mbit/s at 1080p, and 5.6 MB at 720p).

### Coverage check (24 random non-adult listed shows, first episode)

23 of 24 list a `play.anien.top` server; 1 only the dead `playeng.animeapps.top` (502). 21 of the 23 have files uploaded Oct to Nov 2026 (3 of these tried, all played,
on storages 4, 5, 6 here plus 1, 2, 4 above). 2 have files from Aug 2026 (`fileId` 202608…, label `SR`; the one tried: player page 200 but **playlist 502**).
So the site is being re-uploaded (the newest file is from today) and **about 10 to 15% of shows are currently dead**. Rules: skip `playeng.animeapps.top`, and
check the playlist before offering a server (drop it on 502). `videoUrl` can be absolute (`https://play.anien.top/hls/…`) or relative.

Subtitles: **soft**, one English WebVTT per episode (`sub.vtt`, `text/vtt`), converted from ASS: positions and styles are lost, `<b>` tags remain,
Frieren ep 1 has 270 cues. The index reports broken formatting on some shows (not verified). No chapters.

## Direct playback probe

| request | bare | ours | source Referer | CORS |
|---|---|---|---|---|
| playlist (`play.anien.top`) | 301 to Google | 301 to Google | 200 | none |
| segment (`jsdelivrN.23t3k20.top`) | 200 | 200 | 200 | `*` |
| subtitle | 200 | 200 | 200 | `*` |

Same on plain and impersonate. Playlists need the relay (Referer, no CORS); **segments and subtitles could load straight from the CDN**. Not IP-locked.
No video host is challenged.

## Ads, traps, rate limits

No ad scripts in the pages read; only analytics and ArtPlayer. The trap is the Google redirect above. No rate limit at about 1 request/s.

## Kind

**host.** Storage on domains only this site uses; object names carry `-mmani-` and an upload timestamp; `Last-Modified` of the Frieren segments is the same
minute as that timestamp; a uniform 60 fps encode. No other site's path layout. Upstream id `mmani`.

## Scores

| library | reliability | subtitles | dub | ease | novelty | overall |
|---|---|---|---|---|---|---|
| 6 | 7 (10 to 15% dead files) | 6 (soft VTT, English only) | 0 | 9 | 8 | 7 |

**Recommendation: build-host.** Easiest matching of all (AniList id in, episodes out), independent BD encodes, One Piece listed completely. Must filter adult entries and check that a playlist answers.
