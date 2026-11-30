# Pahenime: recon notes (2026-11-30)

**In plain English:** Pahenime encodes shows itself (hardsubbed, with a small "Pahenime" logo in the corner) and
streams them from its own servers. It has a clean JSON API that includes AniList and MAL IDs, sub and dub for about
half the library, and no protection beyond plain Cloudflare. Playlists are text behind a fake PNG header and segments are
MP4 behind a fake JPEG header, so a relay has to cut off 8 and 20 bytes. Library: about 2,900 shows.

## Domains

`pahenime.com` only ("currently the only active domain" says its banner). Cloudflare, no challenge. The pages carry a
Turnstile widget, but the JS uses it **only for comments and reports**, not for playback. Pages contain a hidden
`/cdn-cgi/content?id=…` link (Cloudflare bot trap): never follow links blindly. The JSON API is all we need.

## Endpoints (all `plain` tier)

| what | request | notes |
|---|---|---|
| search | `GET /api/search?q=<q>` | max 10 results (`limit` ignored), no paging: `[{id(uuid), name, english_title, cover_image, format, season_period, season_year, total_episodes}]`. Fuzzy. AniList id = the number in the cover file name `bx<id>-…` / `b<id>-…` |
| full list | `GET /list` | one 1.4 MB HTML page: 2880 `anime?id=<uuid>` links with both titles and BD/DUB badges |
| latest | `GET /api/anime?page=N` | 12 per page, 241 pages, 2882 items |
| show + episodes | `GET /api/anime/<uuid>` | `series` (`anilist_id`, `mal_id`, titles, `synonyms`, …) and all `episodes` in one response: `{id(64 hex), episode_number(string), is_dual_audio, is_bluray, release_group}` |
| episode | `GET /api/episode/<episodeId>` | `current.intro_start/intro_end/outro_start/outro_end` (seconds) + the playlist of episodes |
| tracks, servers | `GET /stream/metadata/<episodeId>` | `{resolutions:[{quality,size}], audioTracks:[{index,lang:"jpn"\|"eng"}], servers:[{name,url}]}`. `audioTracks` is `[]` for Japanese-only episodes |
| start stream | `POST /stream/start/<episodeId>` | JSON `{"quality":"1080p","audioIndex":0,"serverUrl":""}` with **`X-Requested-With: XMLHttpRequest`** (403 `Forbidden` without it) and `Content-Type: application/json`. Returns `{streamUrl}`. No cookie, Referer or Origin needed |

Our ids: show = uuid, episode = 64-hex id. Dub = `audioIndex` of the `eng` track.

### Catches

- **Merged/odd entries.** SPY x FAMILY Part 2 is its own entry "SPY×FAMILY + Cour 2" whose `anilist_id` is the *first*
  season (140960) and which holds episodes 1-25 + NCOP + NCED; "SPY×FAMILY" (same id 140960) has 13 rows. So the AniList
  id on a show is a strong hint, not an exact key: for 142838 (no id match) use that entry with offset 12. Some shows have
  `anilist_id` null or a wrong cover (an entry "One Piece Season 15" carries Film Red's cover).
- `episode_number` is a string and can be `NCOP`, `NCED`, `Stampede`, `1989` (a movie's year). Keep only integer ones
  for series; for movies take the first row. Airing sequels may continue the numbering (Kusuriya 3rd Season: 57).
- **One Piece has gaps:** 686 numbered episodes of 1180 (6, 12, 144-195, … missing).
- Frieren S2: 10 of 10 episodes. Your Name: there, with dub.

## Servers

`servers` in the metadata: `black-box-{1,2,4}.iloveuwu.top` and `black-box-{1,2,4}.enhancedmode.top` (two domains for the same
boxes; the box decides who has the file). `GET <server>/health` → `OK`. With `serverUrl: ""` the site picks one. A
requested `serverUrl` is only a hint (asked for one, got another). Thumbnails come from `black-box-N.pahenime.com`.

| server | upstream | kind |
|---|---|---|
| all of them | pahenime | host |

**Why "host":** own encodes with its own burnt-in logo (seen in a frame of Frieren ep 1), source release groups named per
file (PMR, MTBB, SubsPlease, Kitsune…), streams made on demand from its own files by its own servers.

Playlist: `https://black-box-N.<domain>/streams/<episodeId>/<quality>_a<audioIndex>/index.png`.
`/stream/start` remuxes **on demand** and answers once the playlist exists (2-4 s for an episode, 18 s for a 106 min movie; cached
afterwards). Variants that haven't been started are 404 (`720p_a0`, `1080p_a1` before their start call), so make one
start call per quality/audio wanted. Allow a 30+ s timeout. How long a prepared stream is kept: not verified (still there after 12 min).

### Disguise (exact)

- `index.png`: **8 bytes** PNG signature (`89 50 4E 47 0D 0A 1A 0A`), then the plain media playlist (`#EXTM3U`, version 7, fMP4,
  no encryption, `#EXT-X-MAP:URI="init.jpg"`, segments `seg_1080p_a0_000.jpg`, relative).
- `init.jpg` and `seg_*.jpg`: **20 bytes** JPEG/JFIF header (`FF D8 FF E0 00 10 4A 46 49 46 00 01 01 00 00 01 00 01 00 00`), then
  `ftyp…` / `styp…moof…mdat`. Content-Type `image/jpeg`.
- There is no master playlist: one media playlist per quality/audio, with audio muxed in.

The relay must strip 8 bytes from the playlist and 20 from the init and every segment. A stock player can't play it unstripped.

## Verified segments (stripped, init + segment, ffprobe)

| show | audio | result |
|---|---|---|
| Frieren 154587 ep 1 | jpn | h264 High 1080p + aac `jpn` |
| Frieren 154587 ep 1 | **eng** | h264 1080p + aac `eng` |
| Frieren S2 182255 ep 1 | jpn | h264 1080p + **opus** `jpn` |
| Your Name 21519 | **eng** | h264 1080p + aac `eng` |
| SPY x FAMILY + Cour 2 | jpn | h264 1080p + aac `jpn` |
| One Piece ep 1 | jpn | h264 1080p + opus `jpn` |
| airing: Toaru Anbu no Item (186742), ep 7 | jpn | h264 1080p + opus `jpn` |

- **Opus in fMP4** for part of the library: fine in Chromium/Firefox, recent Safari only.
- The player ships an AV1 software fallback, so some episodes may be AV1 (none of the 7 checked were).
- **Subtitles:** hardsub only (English incl. typesetting and karaoke); no tracks in any API. The dub stream
  uses the same picture as the sub one: **full English dialogue subtitles are burnt into the dub too** (Vinland Saga S2 ep 5).
- **Qualities:** 1080p, 720p, sometimes 480p, with byte sizes.

## What the CDN needs (probe: playlist and segment)

| request | bare | ours | site's Referer | CORS |
|---|---|---|---|---|
| `index.png` | 200 | 200 | 200 | `*` |
| `seg_*.jpg` | 200 | 200 | 200 | `*` |

Same on plain and impersonate. No cookies, no token, no IP lock seen, `cache-control: public, max-age=86400, immutable`. Cloudflare
in front, no challenge. Direct playback is possible only with a player that strips the prefixes (custom hls.js loader).

## Library, ads, stability

- 2882 items in `/api/anime`, 2880 in `/list`; 2189 marked BD, **1293 marked DUB**, 31 DVD.
- Ads on pages (bauval.org, abscloud.org, pop-unders); the API is clean. The download button needs a login; not used.
- About 60 requests over 20 minutes, no failure or limit. Every start call costs the site a remux: call it only when someone
  really watches, never in health checks (`/api/search` is enough).

## Scores

| library | reliability | subtitles | dub | ease | novelty | overall |
|---|---|---|---|---|---|---|
| 6 | 8 | 5 (hard) | 8 | 8 | 9 | 8 |

**Recommendation: build-host.**

## Recheck (second agent, same day, independent)

Reproduced on Vinland Saga S2 (AniList 136430) ep 5: search, show, metadata, `/stream/start` for both audios, then init (20 bytes cut) +
segment decode without errors as h264 1080p + aac `jpn` / `eng`. The playlist prefix is 8 bytes. 403 without `X-Requested-With` confirmed.
The playlist's `Last-Modified` is the moment of the start call (on-demand remux). "Pahenime" logo in every frame looked at (four
segments). A variant that wasn't started is 404, and so is the same path on a box that doesn't hold the file (box 1), but both domains of
the same box answer 200. Kind: **host** confirmed.

More catches: a listing can hold fewer episodes than `total_episodes` ("Mushi shi Zoku Shou", 10 episodes, has one row, number `0`), and specials can
be numbered `18.5`. First-season Mushishi was not in the search results. The site API gave one 502 in about 20 calls (fine on retry).
