# Kawaii Anime (`kawaiianime`)

An Arabic site (with an English switch) that stores almost every anime as one MP4 per episode on its own video server,
named by AniList ID and episode number. Two plain GETs, no token, no crypto. English and Arabic subtitles.
No English dub and no quality choice. Full notes: `docs/recon/kawaiianime.md` (2026-11-30).

## Requests (`kawaiianime.cc`, plain tier)

| what | request | answer |
|---|---|---|
| lookup, episode list | `GET /api/cached-episodes?anilistId=<id>` | `{"eps":[1,2,…]}`: stored episodes only, gaps included; empty = not there |
| stream | `GET /api/video-cache?episodeId=<id>-ep<n>` | `{cached, url, subtitles:[{url,lang}], intro, outro}`; `{"cached":false}` = not stored |

Our ids: show = `<anilistId>`, episode = `<anilistId>/<episode>`. Numbers are per AniList entry, so the match is exact and
the offset 0. The site has no search of its own (it asks AniList), so `search` returns `[]` and shows are named
`AniList <id>`.

## Watch out

- **Never send the site's Referer to `/api/video-cache`**: it then answers `{"cached":false}` for everything.
- **Never send a foreign Referer to `video.kawaii-anime.com`**: some of its edges answer 403. The streams need no header.
- `/api/miruro` isn't used: for episodes the site doesn't store it answers another site's stream (MegaPlay, KickAssAnime).
  Any video URL that isn't on `video.kawaii-anime.com` is refused.
- `category=dub` there returns the Japanese file, so a dub request throws.
- A few entries (19291 ep 3) name a subtitle on `mgstatics.xyz`, MegaPlay's server, which redirects a bare request away.
  It is left out.
- The site says `1080p` even for 720p files, so `quality` is `auto`.
- Some old OVAs (2042, 20752) have no subtitle files; 2042 is hardsubbed in English. Some rips carry a watermark line ("kaa.mx").
- Files are whole MP4s of 0.2-2 GB (2-5 Mbit/s); some have their index at the end (16870), so players need Range.
- The list has gaps (8 of 120 popular finished shows) and sometimes stray numbers past the AniList count (3 of 120: 99147
  lists 14-17 and 21 of 12, 104578 15-18 of 10, 161645 26 of 24). What the strays show wasn't identified. The site doesn't
  say the real count, so they are listed as they are.
- Some `isom` remuxes (21 ep 1000, 100784 ep 1) have a broken first video sample: one decoder warning, then fine.
- No expiry, no IP lock, no rate limit noticed at 1 request/s.
