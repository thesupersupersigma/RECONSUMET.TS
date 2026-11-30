# AnimePahe: recon notes (2026-11-30)

**In plain English:** AnimePahe encodes and hosts everything itself (small hardsubbed files with an "animepahe" logo, sub and often dub). Its website is behind a
Cloudflare challenge that neither of our tiers passes, **but its video host is not**: the `kwik.cx/e/…` players and the `uwucdn.top` / `owocdn.top` CDN answer plain
requests that carry the right Referer. All that is missing is the list "episode → kwik link", and another site (Animotvslash) publishes exactly that as plain JSON by
AniList id. With it we played every test show, sub and dub, without touching animepahe.pw. The weak point is depending on that other site.

Measured on tsss-server (Linux, home connection).

## Domains

| domain | state |
|---|---|
| `animepahe.pw` | alive; **403 Cloudflare challenge on plain and impersonate** for everything: `/`, `/api?m=airing`, image host `i.animepahe.pw` (3 tries over ~15 min) |
| `animepahe.com`, `.org` | redirect to `animepahe.pw` |
| `animepahe.ru` | **lost: redirects to `animepahe.su`, an obfuscated ad redirector. Never use.** |
| `animepahe.si` | broken TLS certificate, not AnimePahe any more (not followed) |
| `kwik.cx` | alive, plain 200. `kwik.si` serves an unrelated loading page: do not use |
| `pahe.win` | alive, plain 200 (download shortener → `kwik.cx/f/<id>`); **`kwik.cx/f/…` is 403 Cloudflare challenge** on both tiers. The `/f/` id differs from the `/e/` id, so download links are no way in |
| `animepahe.ng`, `animepahetv.to`, `animepahe.ws` | brand copies (per the index), not visited |

## Site API (behind the challenge, not verified; from v1)

`/api?m=search&q=`, `/api?m=release&id=<session>&sort=episode_asc&page=N`, `/play/<anime>/<episode>` with `button[data-src=kwik.cx/e/…][data-audio=jpn|eng][data-resolution][data-fansub]`.
Needs the solver. v1 also found the site HTTP/2-only with a cookie. Whether it shows AniList ids: not verified.

## AniList id → kwik links, without the site

`GET https://animotvslash.ru/api/stream/watch?anilistId=<id>&episode=<n>&lang=sub|dub` (plain tier)

- **Needs `Referer: https://animotvslash.ru/`.** No cookie. CORS `*`.
- **Corrected by the recheck: the API is gated.** Without that Referer it answers a Cloudflare **challenge** (`cf-mitigated: challenge`) on plain and impersonate, not a
  simple 403. A made-up Referer is what skips the challenge, on a site that is not AnimePahe's. Whether that is acceptable under our "no getting around challenges" rule
  is **the user's decision; decide it before building on this map**. (`/watch` page: 403 challenge on plain, 200 on impersonate, first pass only.)
- Reply: `{episode, lang, animeSession, episodeSession, streams:[{quality:"1080p", audio:"jpn"|"eng", fansub:"SubsPlease", label, kwikEmbed:"https://kwik.cx/e/…", kwikDownload, downloadSize}]}`.
- Errors: 404 `{"error":"No English dub on Kiwi for this episode","noDub":true}`, 404 `{"error":"Episode 99 not found"}`, 500 `{"error":"Anime not found on AnimePahe"}`, 500 `{"error":"No titles available"}` (unknown id).
- Speed: 3-6 s cold (looks like a live title search on AnimePahe; up to 14 s when it fails), 0.2-0.6 s when cached. Allow a 20 s timeout. About 50 calls at 1/s: no rate limit seen.
- It has no search and no episode list: show id = AniList id, episodes come from our catalog, and a sub/dub flag is only known by asking.
- `lang=raw` just answers like `sub`. `animeSession` / `episodeSession` look like AnimePahe's, but **`episodeSession` is not stable** (same episode, two values): compare `kwikEmbed` instead.

### Episode numbering trap (checked)

AnimePahe numbers sequels on from the previous cour. The API **first looks for a row with exactly the number asked, and only then falls back to "n-th row"**:

| ask (SPY x FAMILY Part 2, 142838: rows 13-25) | gets |
|---|---|
| 1 / 12 | 13 / 24 (fallback, right) |
| **13** | **13, i.e. Part 2 episode 1: WRONG**, should be 25 |
| 25 | 25 |

**Corrected by the recheck: "ask `base + n` first, on 404 ask `n`" (base = episodes of all prequels) is wrong** for a sequel whose numbering restarts and that is longer
than its prequels: Naruto Shippuuden (1735, base 220) episode 1 would ask 221 and get the real Shippuuden 221. The kwik page shows which row it is: its `<title>` is the file name,
`AnimePahe_<Show>[_Eng_Dub]_-_<number>_[BD_]1080p_<group>.mp4`. So for a sequel: ask 1 once, read the number in the title. `1` → numbering restarts, ask `n`;
`base + 1` → it continues, ask `base + n`; anything else → no match. Then check every reply's title number (and `Eng_Dub` for a dub) against what was expected. Seen live:

| asked | title number |
|---|---|
| Shippuuden 1735: 1 / 221 | 001 / 221 (restarts) |
| SPY Part 2 142838: 1 / 13 | 13 / 13 (continues) |
| Jujutsu Kaisen S2 145064: 1 / 25 | 25 / 25 (continues) |
| Blue Box S2 189123: 1 / 8 / 26 | 26 / 33 / 26 (continues) |

First pass: Kusuriya 3rd Season 49/55/56/57 = 1/7/8/9 (same kwik links), Frieren S2 29 = 1 (same session). Shows where the site merges two AniList entries into one row list: not verified.
With wrong numbers the danger is a plausible but wrong episode, never an error. A wrong title match is possible too (it searches by title): compare duration with AniList.

### Coverage (sampled, 20 AniList ids)

Found: One Piece 1 and 1180, Frieren, Frieren S2 1-10, Your Name, SPY x FAMILY Part 2, Kusuriya 3rd Season 9, Black Clover S2 9, Overgeared 10 (sub + dub), Cowboy Bebop (sub + dub),
Monster 74, Legend of the Galactic Heroes 100, Akira, ids 339, 875, 2025, 161645, 171018, 176301. Not found: id 1065. (130003 only asked for dub.)
No dub: One Piece 1161, 130003. Dub present: Frieren, Your Name, SPY Part 2, Bebop, Overgeared. Library size: not verifiable behind the challenge; the sample (18 of 19 asked for sub) says large.

## Video: kwik (extractor)

1. `GET https://kwik.cx/e/<id>` with `Referer: https://animepahe.pw/` or `https://kwik.cx/` (both work; none → 403 Cloudflare block, another site's Referer → 403). Plain = 200, 14 kB. Dead id = 404.
2. The page has **two** `eval(function(p,a,c,k,e,d)…)` blocks (base 62). Unpack every one with the usual packer algorithm (as text, no eval): payload `p`, radix `a`, words `k.split('|')`;
   each `\b\w+\b` token in `p` is base-`a` number → `k[number]` (empty word = keep the token). The first is a cookie helper, the second starts with
   `const source='https://vault-NN.<uwucdn|owocdn>.top/stream/NN/xx/<64 hex>/uwu.m3u8'`.
3. `uwu.m3u8` is a **media** playlist (one quality per embed, no master): absolute URLs, `#EXT-X-KEY:METHOD=AES-128,URI=".../mon.key"` **without IV** (IV = media sequence number, starts at 1),
   segments `segment-N-v1-a1.jpg`, ~10 s.
4. **Segments:** no prefix bytes. The file is plain AES-128-CBC ciphertext (length multiple of 16, `image/jpeg` content type); decrypted it is MPEG-TS from **byte 0** (`47 40 00 10`).
   A proxy that checks the first bytes must not expect a JPEG header.

| server (our label) | host | upstream | kind |
|---|---|---|---|
| one per resolution, "1080p · SubsPlease" | `kwik.cx` → `vault-NN.uwucdn.top` (older), `vault-NN.owocdn.top` (newer) | `kwik` | host |

Qualities 1080p / 720p / 360p as separate embeds (720p only for some old shows; odd sizes such as 1012p, 816p for movies). To offer one stream with quality switching the library has to write
its own master from the 2-3 embeds. Episode sizes are small: 44 / 101 / 172 MB (Frieren 1).

**Verified with ffprobe (first segment, decrypted):** Frieren 1 sub and dub, SPY Part 2 ep 1 sub and dub, One Piece 1 and 1180, Frieren S2 1, Your Name (639 segments, 106 min), Kusuriya 3rd Season 9:
all H.264 1080p + AAC stereo (HE-AAC) + a `timed_id3` data track. In segment 40 of Frieren 1 a burnt-in English subtitle and the "animepahe" logo (top left) are visible in a frame.

**Recheck, other shows, same algorithm:** Mushishi 7 sub (segments 1 and 61; burnt-in English subs and "animepahe" logo seen in frames), Vinland Saga 5 sub and dub (`vault-01.uwucdn.top`),
"Hotaru no Yomeiri" 8 (airing, `vault-18.owocdn.top`): every segment decodes fully in ffmpeg. Audio is AAC-LC, HE-AAC or HE-AACv2 depending on the encode.

- **Subtitles: hardsub only**, no soft tracks. Language by ear of the dub: not verified (API says `eng`, the file name says `Eng_Dub`, files differ from the sub).
- Links carry no token or expiry: the same playlist URL still worked after ~10 min. IP lock: none visible in the URL (not tested from a second IP).
- Ads/redirects: none on the paths above.

## Direct playback

`tools/playback-check/probe.ts --referer https://kwik.cx/`, plain and impersonate identical:

| request | host | bare | ours | Referer `https://kwik.cx/` | CORS |
|---|---|---|---|---|---|
| playlist, key, segment | `vault-08.uwucdn.top`, playlist also `vault-16.owocdn.top`; all three on `vault-18.owocdn.top` (recheck) | 403 | 403 | 200 | `*` |
| kwik embed page | `kwik.cx` | 403 | 403 | 200 | `https://kwik.cx` |

The CDN accepts only exactly `Referer: https://kwik.cx/` (`https://kwik.cx` without the slash, animepahe.pw, kwik.si: 403). → A relay must add the Referer.

Video CDN challenged: **no**. Player host challenged: **no** for `/e/`, yes for `/f/`. Website: **yes**.

## Scores

| library | reliability | subtitles | dub | ease | novelty | overall |
|---|---|---|---|---|---|---|
| 8 | 6 | 4 | 7 | 7 | 9 | 8 |

Reliability is 6 because the map comes from Animotvslash, which could close it any day; the video side is solid. Recheck: there is **no search and no episode list** on the open side, so
without the solver this is a resolver keyed on AniList ids (`search()` / `getShow()` must come from our catalog), and it is only usable if the Referer question above is answered yes. Without the map: `solver`.

**Recommendation: build-host.** `kwik` extractor (30 lines) + the AniList map now, with the AnimePahe site itself as a solver-tier fallback for search and episode lists later. The other recon
files name more AnimePahe kwik maps (Miruro "kiwi", vidnest `animepahe/`): not verified here, possible backups. Keep kwik to ~1 request/s (v1 saw kwik rate-limit bursts; not seen here).
