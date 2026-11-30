# AnimeParadise: recon notes (2026-11-30)

**In plain English:** AnimeParadise has a clean open JSON API with AniList ids, but its videos are Anikoto's (MegaPlay's):
all seven segments we downloaded through its relay are byte-for-byte MegaPlay's. It has no dub,
a small library (1578 shows) and few films. Two things are worth something: its relay is completely open (no Referer, CORS `*`), and
for many 2021-2023 shows it adds **styled ASS subtitles** (English, Italian, Portuguese, Spanish) where MegaPlay only has VTT.

## Domains

| domain | role |
|---|---|
| `www.animeparadise.moe` (`animeparadise.moe` → 308) | Next.js site. Cloudflare, no challenge |
| `api.animeparadise.moe` | JSON API and ASS files |
| `stream.animeparadise.moe` | relay for playlists, segments, VTT |

## Endpoints (all `plain`, no headers; impersonate not needed)

| what | request | notes |
|---|---|---|
| search | `GET api…/search?q=<q>` | `data[]`: `_id`, `title` (romaji), `link` (slug), `episodes`, `episodeCount`, `animeSeason`, `alternativeTitle {english,native,romaji}`. **No id here**, but `posterImage.large` can be an AniList cover (`bx182255-…`) |
| catalogue | `GET api…/search?page=N` | 20 per page from page 1 (the reply says `page: N-1`), `pagination.totalItems`. `type=` is ignored |
| show | `GET api…/anime/<slug>` | `_id`, `type`, `mappings {anilist, myanimelist, anidb, kitsu, tmdb, tvdb}`, `alternativeTitle`. By `_id` it is 404: slug only |
| episodes | `GET api…/anime/<_id>/episode` | all at once (One Piece: 1180): `uid`, `number` (string), `title`. By `_id`, not slug |
| episode | `GET api…/ep/<uid>?origin=<_id>` | `episode.streamLink`, `episode.subData[]`, `episode.skipData {intro,outro}` (seconds); also the whole `episodeList` (`subData` per episode, no `streamLink`) and `animeData.mappings` |
| latest | `GET api…/ep/recently-added?page=N` | 30 per page, `origin` = the show |

Our ids: show = slug, episode = `<_id>/<uid>` (or `<slug>/<n>`). Entries follow AniList (SPY x FAMILY Part 2 = 1 to 13), offset 0.
A miss is HTTP 200 with an empty `data` (search) or 404 JSON.

Search finds English titles too ("demon slayer"), but is a poor matcher: "your name", "kimi no na wa", "toradora", "koe no katachi",
"suzume" = nothing (the shows are simply not there).

## Library

**1578 shows** (`totalItems`). `recently-added` claims 97,422 episodes, which does not fit 1578 shows (not explained; do not use it).

| test show | result |
|---|---|
| One Piece 21 | 1180 episodes, ep 1 and 1180 play |
| Frieren 154587 / S2 182255 | 28 / 10, play |
| SPY x FAMILY Part 2 142838 | 13, play |
| Your Name 21519 | **not there** (few films: "movie" finds 40 titles including specials) |
| airing: Kanata Kara 209463 | ep 9 of the current week, plays |

## Server: one

| name | host | upstream | how |
|---|---|---|---|
| (only one) | `stream.animeparadise.moe` | **megaplay** | `GET stream…/m3u8?url=<streamLink>` as is, no decryption |

Master → `/m3u8?url=…` variants → `/ts?url=…` segments (relative to the host, content-type `image/jpeg`, **0 bytes** prefix, plain MPEG-TS, no
`EXT-X-KEY`). Qualities are MegaPlay's: 1080p only on old files, 1080/720/360 on new ones.

**Verified (ffprobe: h264 + aac; SHA-256 against MegaPlay's own segment, fetched from MegaPlay the same hour):**

| show | bytes | equal to MegaPlay |
|---|---|---|
| Frieren 1 | 809,528 | yes |
| Frieren S2 1 | 752,376 | yes |
| One Piece 1 / 1180 | 1,161,464 / 3,047,480 | yes (both) |
| Kanata Kara 9 | 473,760 | yes |
| Steins;Gate 1 | 3,718,264 | yes |
| SPY x FAMILY Part 2 1 | 3,688,184 | yes |

**Dub: none** (Japanese only, one link per episode, no audio groups).

## Subtitles (soft)

`subData[]` = `{src, label, type}`:

- `type: "vtt"`: `src` is a full `stream.animeparadise.moe/captions?url=…` URL (MegaPlay's VTT, up to en/it/es; fewer languages than MegaPlay).
- `type: "ass"`: `src` is a file id → `GET api…/stream/file/<src>`. Frieren 1 English: 31,033 bytes, 14 styles, positioned signs with fades
  (Crunchyroll track, file title "[Erai-raws] English (US)"). Timing equals MegaPlay's VTT (first cues 0:20.24, 1:29.98, 1:39.74 in both), so the ASS fits
  MegaPlay's video. No font files are offered (the site plays them with jassub's default font).

How common the ASS is: 12 shows sampled over the catalogue (2 each on pages 5, 20, 35, 50, 65, 76): **4 have ASS on every episode, all four
from 2021 and 2023**; 2015 and older, and 2025-2026 shows: VTT only. Frieren (2023) and SPY P2 (2022) have ASS; MegaPlay itself has only VTT for Frieren 1.
(For 2026 shows MegaPlay has its own ASS.) A rough guess is a third of the library; not verified beyond the sample.

## CDN needs (probe, plain = impersonate)

| request | bare | our site | its Referer | CORS |
|---|---|---|---|---|
| master, variant, segment, VTT (`stream.`) | 200 | 200 | 200 | `*` |
| ASS (`api.…/stream/file/…`) | 200 | 200 | 200 | only `https://www.animeparadise.moe`, so a browser on another site needs our relay for it |

**Playable directly from any site.** Segment range request: 200 with the whole body (ranges ignored). Links still worked after ~20 minutes;
`streamLink` carries no visible expiry. IP lock: nothing suggests one (not tested from a second address).

## Ads, limits, stability

One A-ADS banner, self-hosted analytics, no redirects. No rate limit hit in ~120 requests at 1/s. 3 of 3 API tries 200 in 0.5-0.6 s; every
playback call in about 20 minutes of work was 200. One operator, one upstream: if Anikoto blocks its relay, everything stops.

## Kind: mirror

MegaPlay's files (hashes above) through a relay. Only the ASS files are its own storage.

## Scores

| library | reliability | subtitles | dub | ease | novelty |
|---|---|---|---|---|---|
| 4 | 7 | 8 | 0 | 10 | 3 |

**Recommendation: build-mirror, low priority.** Adds over `megaplay` (kotoplay.md): styled ASS in four languages for roughly 2021-2023 shows (also usable as extra subtitles on MegaPlay's own stream), and a
CORS-open relay of the same file (no relay traffic for us). About 4 plain requests, no crypto.
