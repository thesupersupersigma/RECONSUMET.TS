# hianimes.se / Zokoanime: recon notes (2026-11-30)

> **Not built (2026-12-01), the project owner decides.** zokoanime.video has no robots rules and no terms, but no episode list either. The only
> list is its JSON backend (`animehot.cc` / `anitv.cfd`), whose robots.txt allows `*` and disallows `ClaudeBot`, `anthropic-ai` and `Claude-Web`
> under "Training crawlers".

**In plain English:** hianimes.se is a **brand clone** of HiAnime (unrelated people, ad scripts, an APK download: never run its
scripts, never install the app). The site itself is not worth reading, but every episode on it is an embed of the owner's own video
service, **Zokoanime** (`zokoanime.video`), a public embed API addressed by MAL or AniList id. It answers plain requests, needs no key,
and has sub and dub for nearly everything we tried. Catch: it is mostly a **second copy of MegaPlay/Anikoto's files**
(some byte for byte identical) on its own storage; only part of the newer episodes are its own encodes. So it is a good backup with its own CDN,
not a new library.

## Domains

| domain | status (2026-11-30) |
|---|---|
| `hianimes.se` | 200, Cloudflare, no challenge. Next.js; `/anime`, `/search` and others are the home page. `/home`, `/details/<slug>`, `/watch/<slug>` exist |
| `hianime.at` | 301 → `hianime.fm/home` (same group per the index, not visited) |
| `animehot.cc/api`, `anitv.cfd/api` | the site's JSON backends (interchangeable, open, plain) |
| `zokoanime.video` | **the embed service** (`/docs` = API reference) |
| `hls.dramahot.top`, `hls1.drama1.cfd` | its playlists/subtitles and its segments (Cloudflare in front) |

## Endpoints (all `plain`, no challenge; impersonation changes nothing)

| what | request | notes |
|---|---|---|
| **stream** | `GET https://zokoanime.video/stream/mal/<malId>/<ep>/<sub\|dub>` (or `/stream/ani/<anilistId>/…`) | no header needed. Miss = HTTP **200**, ~1 kB, "Not found.", no `__P`. `hsub` exists but gave the same file as `sub` (SPY P2) |
| search | `POST https://animehot.cc/api/search` JSON `{"title":"frieren"}` | array with **`mal_id`**, `title`, `Japanese`, `English`, `Type`, `totalSubbed`, `totalDubbed`, 50 random `slugs` |
| list | `GET animehot.cc/api/animelist?status=Finished%20Airing&limit=1` | `meta.total` |
| episodes | `GET animehot.cc/api/episodes/<showObjectId>?start=1&end=100` | `episodes[]`: `episodeNumber`, `link.sub[]/dub[]` = zoko URLs |
| one episode | `GET animehot.cc/api/episode/<episode slug>` | same `link` |
| latest | `GET animehot.cc/api/latest/episode?limit=2` | |

Neither site API is needed: **prefer MAL ids.** The AniList route has holes: 154587 (Frieren) and 21519 (Your Name) miss on `/ani/` but hit on
`/mal/52991`, `/mal/32281`. 21, 182255, 142838, 20, 1535, 16498, 101922 hit on `/ani/`. So: MAL id first, AniList id second.
Numbering is per MAL entry, from 1 (split cours separate: SPY P2 = 50602), offset 0.

`/kiwi/mal/…` ("Kiwi-Stream", external player) answered Not found both times tried.

### Decoding the embed

The HTML has `window.__P="<base64>"`. Base64-decode, XOR every byte with the repeating ASCII key `otaku-embed-v1`, parse JSON:
`src` (master), `backup_src` (empty), `edges.hosts[].base` (interchangeable segment hosts), `subtitles[]` (`lang`, `label`, `default`, `src`),
`skip.intro/outro.start/end` (seconds), `video_id`.

## Server: Zoko

- Master `hls.dramahot.top/p/<a>/<b>/<c>/<d>/master.m3u8?v=…` → `360|720|1080/index.m3u8`; many shows have **only 1080** (the
  ladder is MegaPlay's). `RESOLUTION` can be wrong: Made in Abyss's "640x360" is really 854x480. Not IP-bound, no expiry seen (the `v` is a version).
- **Dual audio:** some shows have an audio group (`AUDIO="aud"`: Cowboy Bebop, Made in Abyss `ja` default / `en` / `es`). There the `sub`
  and `dub` embeds give the **same `video_id` and master**, so set `audioLang` from the `EXT-X-MEDIA` `LANGUAGE`: never trust the default.
- **A dub can be a copy of the sub:** Odd Taxi 1 (MAL 46102) `dub` has its own `video_id` but the same playlist durations, VTT and segments (3 of 3 compared byte-identical); its audio
  packets are MegaPlay's *sub* (416 of 416 equal, dub 58). Episode 7 is fine, as were Toradora 3, Steins;Gate 2, Vinland Saga 5,
  Dandadan 2, Frieren 4 and 48316 ep 6 (sub and dub differ). Guard: without an audio group, drop the dub if its playlist equals the sub's in
  segment count and every `EXTINF`.
- Segments `hls1.drama1.cfd/s/…/seg_00000.ts.jpg`: content-type `video/mp2t` or `image/jpeg`, body is **plain MPEG-TS, 0 bytes prefix**. No key.
- ffprobe on downloaded segments: Frieren 1 sub 1080p, Frieren 1 dub 720p, One Piece 1180 720p, One Piece 1161 dub 720p, Bleach TYBW
  Calamity 10 720p, Your Name 720p: all h264 + aac. Re-check: Odd Taxi 1, Made in Abyss 4 (video 1080p and the English audio playlist),
  Bocchi 3, Bleach TYBW Calamity 9 also decode.
- Subtitles: **soft VTT**. Often English only; up to 18 languages on files cut from MKVs (One Piece 1161 dub, Bleach 6 languages). Dubs carry English/forced/SDH
  tracks. No ASS. **Your Name is hard-subbed, no track** (the same typeset release MegaPlay has).

### Direct playback (probe)

| request | bare | ours | zoko Referer | CORS |
|---|---|---|---|---|
| embed page | 200 | - | 200 | - |
| master, variant (`hls.dramahot.top`) | **403** | **403** | 200 | `*` |
| segment nobody fetched yet (`seg_00080`; bare worked only on segments already fetched with the Referer, probably the Cloudflare cache) | **403** | not tried | 200 | `*` |
| segment (`hls1.drama1.cfd`) | 200 | **403** | 200 | `*` |
| VTT | 200 | **403** | 200 | `*` |

A foreign `Origin` alone already gives 403 on segments and VTT: needs a relay sending `Referer: https://zokoanime.video/`. The video CDN is not challenged.

## Whose video is it? (kind: mixed)

Compared with MegaPlay's files, resolved the same minute:

| episode | result |
|---|---|
| One Piece 1180 (1080p) | first segment **same MD5** (3,047,480 bytes); both carry the "anikoto" watermark |
| Cowboy Bebop 1 (1080p) | segments cut differently, but **96 of 96 video packets identical** |
| Frieren 1 | packet sizes differ by 1 byte each: not identical bytes, looks like a repackaged copy; same VTT text as MegaPlay's English |
| One Piece 1161 dub | same duration as MegaPlay's dub to 10 ms (packets not compared) |
| Your Name | same hard-subbed release |
| Bleach TYBW Calamity 10 (airing) | **own encode**: watermark "h!anime.at", 0 shared packets; MegaPlay's has none |
| *re-check:* Odd Taxi 1 | segments cut differently, each video packet 1 byte shorter, audio packets identical (416/416): repackaged MegaPlay |
| *re-check:* Made in Abyss 4 | same total duration, 356 segments, ladder and ja/en/es audio groups as MegaPlay |
| *re-check:* Vinland Saga 5 | sub 1484.05 s / 344 segments, dub 1466.49 s / 338: same as MegaPlay |
| *re-check:* Bleach TYBW Calamity 9 | own encode again: "h!anime.at" watermark, different packets |

So: files stored on its own servers, content mostly `megaplay`, plus its own encodes of some airing shows.

## Library

animehot list: 291 airing + 2,798 finished + 95 upcoming ≈ 3,200 shows (its own `meta.total`). Zoko holds more than that: of 21 assorted MAL ids
(episode 1), 20 had sub and 18 dub; the only complete miss was Doraemon (1979). One Piece 1180 sub, 1161 dub (1180 dub missing, as expected).
Missing: Bocchi 3 dub (`mal/47917`, MegaVid has none either); I'm Dating a Dark Summoner 9 (`ani/208025`; the MAL route was not tried).
Test shows: One Piece yes, Frieren yes (MAL), Frieren S2 yes, Your Name sub + dub yes (MAL), SPY P2 sub + dub yes, airing Bleach TYBW Calamity 10 (MAL 60636) sub + dub yes.

## Ads, limits, stability

Ad scripts on the site (`*.coppedfirm.com`) and on the embed page (`*.butchestusker.com`); we never run them. No rate limit met (~60 requests at 1/s). Embed 200 in 0.46 s, 3 of 3 (and 40+ in
total); site 3 of 3.

## Scores

| library | reliability | subtitles | dub | ease | novelty |
|---|---|---|---|---|---|
| 8 | 7 | 7 | 7 | 9 | 4 (vs Re:Anime/AniZone 6; vs MegaPlay 2) |

**Recommendation: build-mirror**, as `zoko` (`zokoanime.video` directly, never hianimes.se). It adds an independent CDN holding MegaPlay's
library with exact ids, plus own encodes of some airing shows. Second priority after `megaplay`.

Not verified: how many episodes are own encodes; Bleach-style watermark frequency; total size of Zoko's library.
