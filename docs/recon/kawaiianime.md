# Kawaii Anime: recon notes (2026-11-30)

**In plain English:** an Arabic site (with an English switch) that keeps its own copy of almost every anime as one
MP4 per episode on its own video server, named by AniList ID and episode number. One plain GET gives the video URL
plus English and Arabic subtitle files. No search, matching, crypto, token or browser needed. It is the easiest
source seen so far and has a very large library. Weak points: no English dub, no quality choice (single MP4, mostly
1080p), and the stored copies were ripped from other sites (some old ones are hardsubbed).

## Domains

| domain | status |
|---|---|
| `kawaiianime.cc` | main site, Next.js, Cloudflare, no challenge |
| `kawaii-anime.com` | same site (canonical URL in its metadata), 200 |
| `video.kawaii-anime.com` | video + subtitles, nginx edges (`x-edge: edge1-fsn1`, `edge2-hel1`, and one without the header), not Cloudflare |

## Endpoints (all `plain` tier, no headers needed)

| what | request | notes |
|---|---|---|
| search | not needed: show id = AniList id | `/search` and `/browse` in the site are AniList queries |
| episode list | `GET /api/cached-episodes?anilistId=<id>` | `{"eps":[1,2,…]}`, whole list in one request (One Piece: 1180 entries). Empty array = not there |
| stream | `GET /api/miruro?anilistId=<id>&ep=<n>&category=sub` | `{data:{sources:[{url,quality:"1080p",isM3U8:false,type:"mp4"}],subtitles:[{url,lang}],headers,intro,outro}}`; 502 (`error code: 502`) when there is no stream |
| stream (stored only) | `GET /api/video-cache?episodeId=<id>-ep<n>` | `{cached,url,subtitles:[{url,lang,file}],intro,outro}`. **Quirk:** answers `{"cached":false}` when the request carries `Referer: https://kawaiianime.cc/`, and the truth when there is no Referer (repeatable). Send no Referer |
| latest | `GET /api/latest-episodes` | `{items:[{anilistId,episode,airedAt,…}]}` |

Recommended: `cached-episodes` for the list, `video-cache` (no Referer) for streams. `/api/miruro` works with or without
Referer and falls back to a third-party stream when nothing is stored (e.g. AniList 1826: `fetch.nexabloom.top/…/master.m3u8?token=…`,
`Referer: https://megaplay.buzz/`, so upstream **megaplay**; 457 ep 12: `bl.krussdomi.com`, upstream **kaa**, whose subtitle
URL came back malformed, `https:///subbl…`). Drop anything that isn't on `video.kawaii-anime.com` if
only the host part is wanted.

Dead ends in its JS: `/api/hianime` and `/api/consumet` answer 410 "upstream gone", `/api/anime3rb` 503.
IDs: show = `<anilistId>`, episode = `<anilistId>-ep<n>`. Numbering is per AniList entry, offset 0.
Don't POST to `/api/video-cache`, `/api/playback-error` or `/api/report`: they change state on the site.

## Servers

| server | host | upstream | kind |
|---|---|---|---|
| stored MP4 | `video.kawaii-anime.com/video/<id>-ep<n>[?v=…]` | kawaiianime | own |
| fallback HLS (only via `/api/miruro`, only when not stored) | varies per episode: `fetch.nexabloom.top` (AniList 1826 ep 1) **or** `bl.krussdomi.com` (457 ep 12, `Referer: https://kaa.lt/`, 403 without it) | megaplay **or** kaa (CatStream); the host in `sources[0].url` tells which | mirror |

**Why "host":** the files sit on its own domain, named after its own key, served with byte ranges by its own nginx
boxes, and play without any third party. The site's JS shows a "video-cache" pipeline that stores streams fetched through
Miruro/HiAnime. Origin of the content: megaplay/HiAnime rips (one subtitle still pointed to `mgstatics.xyz`) and KickAssAnime rips
(Mushishi 457: the first subtitle line is "kaa.mx" in both languages; expect such watermark lines),
newer and popular shows (larger files, `jpn`-tagged audio, `?v=<time>` in the URL) look like WEB rips.

## Video checked (header downloaded with a range request and read by ffprobe)

| show | result | size |
|---|---|---|
| Frieren 154587 ep 1 | h264 1920x1080 + aac stereo, 1560 s | 353 MB |
| Frieren S2 182255 ep 1 | h264 1080p + aac, 1440 s | 403 MB |
| Your Name 21519 | h264 1080p + aac (jpn), 6386 s | 2.0 GB |
| SPY x FAMILY Part 2 142838 ep 1 | h264 1080p + aac (jpn), 1452 s | 711 MB |
| One Piece 21 ep 1 / ep 900 / ep 1180 | 1440x1080 / 1080p / 1080p | 223 / 443 / 831 MB |
| airing: 209219 ep 9 (aired hours before) | h264 1080p + aac (jpn) | 918 MB |
| 160803 ep 8 (airing) | listed, English subtitles; bytes not checked | |
| 19291 ep 3 | 1280x720 | 167 MB |
| 2042 (1990s OVA) | 1080p, **hardsubbed English**, no subtitle files | 572 MB |
| 16870 (The Last: Naruto) | decodes (a frame was taken at 600 s); the `moov` atom is at the **end** of the file, so players need range seeking; no subtitle files, no hardsub visible in that frame | 1.3 GB |

Frames decoded at 300-600 s from four files (ffmpeg over HTTP with ranges). Not disguised, not encrypted.

- **Subtitles:** soft VTT on the same host (`/subtitle/<id>-ep<n>-English-<k>.vtt`), English + Arabic (Arabic is often
  machine-translated by the site). Occasionally the URL points at another host. VTT only, no ASS styling.
  Always take URLs from the API: the file names can't be guessed.
- **Dub:** none in English. `category=dub` returns the *same* Japanese file, so it must not be offered as dub. The
  `/dubbed/<slug>` section is the site's Arabic-dub part (not verified).
- **Qualities:** one MP4 per episode.
- **Intro/outro** seconds often included; `{start:0,end:0}` or null = unknown.

## What the CDN needs

| request | bare | foreign Referer/Origin | `kawaiianime.cc` Referer | CORS |
|---|---|---|---|---|
| `/video/…` (GET, Range) | 206 | 206 on the two `x-edge` boxes, **403** on some requests | 206 | `*` |
| `/subtitle/…` | 200 | 200 mostly, 403 on some requests | 200 | `*` |

The 403 depends on which edge answers (seen with `https://example.com/` and `http://localhost:3000/`), not on the
fetch tier (plain and impersonate behave the same). **Send no Referer, or the site's own.** No cookies, tokens, expiry
or IP lock. A browser could play it directly with `referrerpolicy="no-referrer"`; a relay without Referer is the safe way.
Files are big (2-5 Mbit/s), and the URLs support Range and HEAD.

## Library

`/api/cached-episodes` was asked for 48 AniList ids spread over AniList's popularity pages 1-100 (ranks 1 to 5000):
**46 of 48** had episodes, almost all complete. The sitemap lists 2344 shows but is not complete. Of 16 episodes asked of
`video-cache`, 14 were stored (1826 and 138379 were not). Recheck: `cached-episodes` lists **stored episodes only** (457 skips ep 12 and
1826 is `[4,6,9,10,11,14,15,16,19,26]`; the skipped ones are exactly the uncached ones in `video-cache`), so use it as the
episode list, gaps included.
Estimate: 4000+ shows stored.

## Ads, limits, stability

Ads are on the pages only (a-ads, acscdn). No rate limit noticed at 1 request/s over about 150 requests in 20 minutes;
no failures apart from the Referer quirk and one burst of empty answers to curl with the bare UA string `Mozilla/5.0`
(cause not verified; the fetch layer's UA was fine). Not verified: long-term stability, limits on parallel downloads.

## Scores

| library | reliability | subtitles | dub | ease | novelty | overall |
|---|---|---|---|---|---|---|
| 9 | 7 | 7 | 0 | 10 | 8 | 8 |

**Recommendation: build-host.**

## Recheck (second agent, same day, independent)

Playback reproduced on other shows: Mushishi 457 ep 2 (h264 1080p + aac, 1418 s), Vinland Saga 101348 ep 3 (1080p, 1484 s), Naruto 20
ep 3 (1056x800): 4 s decoded at 400-600 s into each file over HTTP ranges. The `isom` remux of 101348 ep 3 has a broken first video
sample (one decoder warning at the start, fine afterwards). `category=dub` returned the same file in all 6 stored cases tried. Referer
quirk and the edge-dependent 403 confirmed; some `20752`-style OVAs have no subtitle files. Kind: **host** confirmed (its own copies).
