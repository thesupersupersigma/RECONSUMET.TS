# AnimeHeaven: recon notes (2026-11-30)

**In plain English:** AnimeHeaven is a small, old-school PHP site that encodes and hosts every video itself: one
720p MP4 per episode, English subtitles burned in, no dub. It is the easiest site in this batch: three plain GETs
(search, show, episode), no protection and no Referer check. The MP4s seek, aren't signed, and play without any special header.
Downsides: one quality, hardsub only, and the library (about 1,600 shows) has holes: old videos were deleted once and
are only partly restored (One Piece lacks episodes 131-1032).

## Domain and protection

`animeheaven.me`, Apache, no Cloudflare, no challenge. No mirror known. All requests answer on the **plain** tier;
impersonate changes nothing. 4/4 home-page loads over 25 minutes were fine. No rate limit seen at 1 request/s.
Ads: pop-under scripts on the web pages only; irrelevant to us.

## Endpoints

| what | request | notes |
|---|---|---|
| search | `GET /search.php?s=<q>` | `anime.php?<id>` (5 chars `[a-z0-9]`) + title; results sit in `.similarname` / `.similarimg` blocks. Matches English **and** romaji titles ("kimi no na wa" → "your name."), but the result only carries the display title. No pagination (a search for "no" returns 697). An unknown word returns 0 results |
| quick search | `GET /fastsearch.php?xhr=1&s=<q>` | same ids, short HTML fragment |
| show | `GET /anime.php?<id>` | `.infotitle` (English), `.infotitlejp` (romaji, missing on some shows), `.infodes`, `Episodes: <n>[+]`, `Year: 2022` / `2023-2024` / `2026-?`, all episodes on one page (newest first, One Piece too) |
| episode | `GET /gate.php` with header `Cookie: key=<32 hex>` | the key **is** the id. No other cookie or session needed |

Episode list parsing: `<a … id ="<32 hex>" … href= 'gate.php'` followed by `watch2 bc '  >NN</div>` (the number; One
Piece pads: `01`). Episode ids are 32-hex keys, stable between loads, and **can't be derived from the number**, so the
source's `episodeId(showId, n)` must defer the show lookup into `getStreams` (e.g. id `<showId>/<n>`, fetch
`anime.php` first).

No AniList/MAL ids. Match by title + year + episode count. Entries follow AniList/Crunchyroll cours:
"SPY x FAMILY: Part II" is its own 13-episode entry numbered 1-13.

| test show | id | episodes |
|---|---|---|
| One Piece | `1ht8d` | 278 of 1180 listed: 1-130 and 1033-1180 (**131-1032 missing**) |
| Frieren / S2 | `ak2gr` / `hgj3i` | 28 / 10 |
| your name. | `u6ufu` | 1 |
| SPY x FAMILY: Part II | `b3g0f` | 13 |
| airing: "…Reborn as a Goblin?" | `b61c3` | 9 (episode 9 up the same day it aired) |



**Library:** at least 1,574 shows (unique ids over the Comedy, Action, Drama, Romance, Slice Of Life, Fantasy, Shounen,
Seinen and Movie pages of `/tags.php?tag=…`, each a single page). Growth had flattened, so estimate about 1,600-1,700.

## Video

`gate.php` contains a `<video id='vid'>` with 4 `<source src='https://cX.animeheaven.me/video.mp4?<key>&<32 hex>'>`.

- **TRAP: the page has an earlier `<!-- <video><source …> -->` comment whose URL is a 3.7 s decoy clip (`gif.mp4`,
  609,238 bytes, 1280x720 h264, so it looks valid).** Strip HTML comments first, or only read inside `<video id='vid'>`.
- Hosts: first source = a per-show node (`ci`, `cc`, `cz`, `cx`, `cy`, `co`…), then `ct` (suffix `&error`) and `ck`
  (`&error2`) as fallbacks, then the first again. Each is a different IP; not every node holds every file (`cc` returned 400 for a
  file of another node), so keep the order from the page.
- The second query value isn't checked: any non-empty value gives 206, an empty one 404. The URL isn't signed, isn't
  IP-bound as far as one IP can tell (from another IP: not verified), no expiry seen.
- MP4, faststart (moov first), h264 1280x720 at about 0.9-1.8 Mbit/s + AAC, seekable (`Accept-Ranges: bytes`), `Cache-Control: max-age=604800`.
  Verified with ffprobe on the first 3 MB for One Piece 1 and 1180, Frieren S1 1, Frieren S2 1, SPY x FAMILY Part II 13, the
  airing show 9. Your Name (816 MB, 6395 s) has a moov larger than 3 MB; ffprobe on the URL is fine.
- **Hardsub English**, verified by extracting frames. `Content-Disposition` names the origin release, e.g.
  `[SubsPlease] Sousou no Frieren S2 - 01 (1080p) […].mkv.mp4`, so they re-encode SubsPlease/MTBB/… releases to 720p.
- One quality, no soft subs, no dub (the site calls itself "Subbed Anime"; searching "dub" returns nothing).
- No intro/outro data.

**Direct playback** (own Range-capable copy of the probe: the stock probe can't download a whole MP4):

| request | bare | ours | site's Referer | CORS |
|---|---|---|---|---|
| `ci` / `ct` / `ck`.animeheaven.me/video.mp4 | 206 | 206 | 206 | `https://animeheaven.me` (fixed) |

→ A plain `<video src>` **without** `crossorigin` can play it straight from our site (no Referer check, no CORS
needed for MP4 progressive playback). Anything that `fetch`es the bytes needs a relay. No headers to add either way.

## Kind: host (upstream id `animeheaven`)

Own numbered nodes under its own domain, own file ids, encodes of raw release files; nothing else on the page.

## Scores

library 4 · reliability 8 · subtitles 4 (hardsub only) · dub 0 · ease 10 · novelty 8 (its own encodes, shared with neither
Re:Anime nor AniZone). Overall 7.

**Recommendation: build-host.** Cheap independent fallback for recent and popular shows.
