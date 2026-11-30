# Miruro: recon notes (2026-11-30)

**In plain English:** Miruro has a clean JSON API that knows AniList IDs, and one call per episode returns every server
of every provider with playlist URLs, headers, subtitles and intro/outro times already resolved. No challenge, no
TLS impersonation. Its own server ("icarus", first in its list) is a storage it runs itself, with 1080p, soft subs and
multi-audio, but a large part of the files on it are copies from megaplay and other sites; next to it sit KickAssAnime (the whole "krussdomi" CDN), Anikoto/megaplay and AniWaves as resolved
mirrors. One source for us gives four upstreams (icarus and megaplay overlap: about half of the sampled shows). Best site of this batch for the effort.

## Domains

| domain | status |
|---|---|
| `www.miruro.cx` | main, Cloudflare, no challenge (apex works too) |
| `www.miruro.to`, `.bz`, `.tv` | same app and API (`/health` answers version 1.16.6 everywhere) |
| `www.miruro.com` | domain list page ("mirrors"), not the app |
| `www.miruro.online` | no answer |
| `miruro.su`, `miruro.ro` | NOT Miruro: clones of the megaplay.su family (per the index; not visited) |

## Protection

Cloudflare without a challenge. `/api/*` answers a hard Cloudflare block page (403) unless the request carries
**`Sec-Fetch-Site: same-origin`**. That one header is enough (Referer alone is not). `plain` passes; `impersonate`
changes nothing. Parameters are whitelisted: an unlisted `limit` gives 400 "Unsupported catalog request".
Four site domains answered with the same session-less requests; ~70 API calls at ~1/s gave no 429. 502 (HTML) for
obscure titles without any source: treat as "no streams", not as down.

## Response encoding

`content-type: application/octet-stream` bodies: XOR every byte with the repeating ASCII key `miruro/catalog`
(14 bytes, index from 0), then gunzip, then JSON. Errors are plain `application/problem+json`. The key is in the site's
shared chunk (`Button-*.js`, function next to `DecompressionStream`), so look there if decoding breaks.

## Endpoints (base `https://www.miruro.cx/api`)

| what | request | notes |
|---|---|---|
| AniList → id | `GET /v1/anime?anilist_id_in=21,154587&limit=100` | exact; up to 100 ids at once; `mal_id_in` too. `limit` must be 100 here |
| search | `GET /v1/anime?q=<q>&limit=15` | allowed limits seen: 5 (navbar), 12, 15. `cursor`/`next_cursor`/`has_more` pagination; `sort=-popularity` etc. |
| show | `GET /v1/anime/<id>` | id = 32 characters `[A-Za-z0-9_-]`; AniList numbers are not accepted as id (404) |
| episodes | `GET /v1/anime/<id>/episodes?limit=10000` | one request; `episode_number`, title, `skip_times` (op/ed). One entry per AniList id |
| streams | `GET /v1/anime/<id>/episodes/<n>/play` | everything, see below |
| new episodes | `GET /v1/schedule/newest` | |
| providers | `GET /config` (= `/api/config`, plain JSON) | labels, order, per-provider proxy rules |

A show carries `external_ids` (anilist, mal, anidb, kitsu, tmdb…), titles, format, season, and
`episode_counts {raw, sub, dub}`. Our ids: show = the 32-char id, episode = `<id>/<n>`.

`play` → `tracks[]` with `track` = `ssub` (soft sub) | `sub` (hard sub) | `dub`; each has `providers[]`:
`provider`, `servers[] {server, headers, streams[] {url, format, quality}, embed {url}}`,
`subtitles[] {language, label, file, format, default}`, `thumbnails`, `intro`/`outro` (seconds), `downloads[]`.
A server with an empty `streams` only has an embed URL (not resolved by Miruro).

## Library

20,989 catalog entries in `sitemaps/anime.xml` (that is AniList-wide, many without video). Sample of 12 random ones:
8 had streams, 4 answered 502 (no source: obscure old titles); icarus had 6 of the 12. Test shows, all found by AniList
id: One Piece (1180 sub / 1161 dub), Frieren, Frieren S2, Your Name, SPY x FAMILY Part 2 (13 + 13); airing show from
its "newest" list (MAGICAL GIRL RAISING PROJECT restart ep 9, same day): icarus hardsub + anikoto soft sub.

## Servers (first segment of a sub stream downloaded and ffprobed for each; dub for icarus)

| provider (UI label) | servers | upstream | playlist host → segment host | quality | subs | headers for everything |
|---|---|---|---|---|---|---|
| **icarus** ("sun") | 4 edges of the same files | `miruro` (own storage; content often megaplay, see below) | `<random>.<random>.top` ×2 (Cloudflare), `vault-6/7.keeply.top` (nginx, no Cloudflare) | 1080p + 480p, sometimes 1080p only | soft (ASS/VTT) up to 29 tracks, or hardsub | **`Origin: https://ultracloud.cc`** (403 without) |
| **kickassanime** ("hop") | Vid, Cat (Bird = embed only, DASH) | `kickassanime` | `hls.krussdomi.com`, `bl.krussdomi.com` → `st1.`/`bl1.` + `habibikun.xyz`, `narutokun.xyz`, `babybayw.xyz`, `advancedairesearchlab.xyz` (round-robin) | 1080/720/360 | VTT on `subst.krussdomi.com`, up to 14 | playlists: `Referer: https://krussdomi.com/`; segments: **`Origin` + `Referer: https://krussdomi.com/`, both** (403 otherwise) |
| **anikoto** ("bee") | Vidstream-1, HD-1, HD-2 (newer shows), VidPlay (Vidstream-2 = embed only) | `megaplay` (VidPlay `vidtube` is the same files) | `fetch.nexabloom.top` → `qrstl.shadowcdn.lol`; `ncdn.imgnex.top` → `bb.akirax.buzz`; `megap.shiora.top` → `p16/p19-ad-site-sign-sg.tiktokcdn.com`; `0arx3.crystaldrift.world` → `6rbhy.mistyhorizon.world` | 1080/720/360 | VTT, 2 to 26 languages | Referer `https://megaplay.buzz/` (VidPlay: `https://vidtube.site/`) |
| **aniwaves** ("knob") | Vidplay (BYFMS, DGHG = embeds of generic file hosts) | `aniwaves` (vidplay) | `ru-cdn1.dragonbyte.cc` (others: `winghoster.site`, `dpopdrop89.store`) | 720p seen | hardsub | none needed |
| animepahe ("kiwi"), animegg, allmanga | listed in `/config`, `kiwi` visible, none appeared in our samples | `kwik`, … | – | | | not verified |

The URLs rotate; take `headers` from the response.

### icarus

- Evidence that it is Miruro's own storage: the edges `vault-6/7.keeply.top` share the domain of Miruro's own proxy
  (`env2.js`: `s1/s2.keeply.top`), player brand `ultracloud.cc` is only a noindex landing page, and the layout
  (`/m/<encrypted token>.m3u8`, `/a/<65 hex>.jpg`) matches no other provider here. **Content** is mixed: Frieren S2 =
  its own rip (8 audio languages, 29 subtitle tracks, 240 segments of 6 s, separate audio renditions; different from
  Re:Anime's 2 audio/17 subs), but One Piece ep 1100 dub is a re-hosted megaplay file (same muxing, `timed_id3`, 25 fps label).
- **Re-check, other shows**: the re-hosting is common, not an exception. Same segment list as megaplay (`anikoto`) in the same
  `play` answer: Vinland Saga ep 5 ssub (first segment **md5-identical** on all 4 edges, megaplay Vidstream-1, VidPlay and
  HD-1 after its 252 bytes, and ani.pm), Bocchi ep 3 ssub, Dandadan ep 3 and 4 ssub + dub, Gintama ep 20 dub, Yomi no Tsugai ep 1
  hardsub. Own or other rips: Death Note ep 10 (5 audio tracks, 480/1080), Koe no Katachi (7 audio), Solo Leveling ep 6
  (soft sub up to **2160p**), Yomi no Tsugai soft sub, Gintama soft sub. They are stored copies, not a live proxy: the megaplay file
  on `vault-6` has a static nginx `ETag`/`Last-Modified` from 2026-09-18 and `X-Cache-Status: HIT`. Do not count
  icarus and megaplay as two independent copies.
- Master: `EXT-X-MEDIA` AUDIO group (`LANGUAGE="ja"`, `"en"`…) for multi-audio; older/rehosted ones are muxed. The `dub`
  track returns the same master with English as default, so set `audioLang`.
- Segments are `image/jpeg` by name only: **0 bytes of prefix**, plain MPEG-TS (H.264 1080p; AAC audio). Soft-sub and dub
  playlists had no `EXT-X-KEY`, but **the hardsub (`sub`) track can be AES-128** (Bocchi ep 3: master without `RESOLUTION`,
  `#EXT-X-KEY:METHOD=AES-128,URI=".../a/<hash>.jpeg"`, no IV attribute, so IV = media sequence number, starting at 1). The 16-byte
  key needs the same `Origin` (403 without); decrypted and ffprobed: H.264 1080p + AAC. Dandadan ep 3 and 4 and Solo Leveling ep 6 hardsub have the same
  shape (no `RESOLUTION`, 145-146 segments; key line not checked there). The layout looks like kwik/animepahe (not verified).
- Subtitles: `/a/<hash>.jpeg`, `format` always says `vtt` but the **body can be ASS** (Frieren S2 English starts with
  `[Script Info]`). Sniff the first bytes. `language` is sloppy (`sp`, `po`, `ge`, `ch`: first two letters of the label),
  so map from the label.
- Tokens change on every `play` call; an old URL still worked after 15 minutes (real expiry and IP lock not verified).

### megaplay HD-1 (TikTok ad CDN)

Segments are PNG-disguised: **252 bytes** before the first TS packet. All other anikoto servers: 0 bytes.
`/config` shows Miruro rewriting anikoto segments to an own proxy with a query parameter; direct segments worked for
us without it.

## Direct playback / CORS

| request | bare | ours | source headers | ACAO |
|---|---|---|---|---|
| icarus master, segment, subtitle | 403 | 403 | 200 | `https://ultracloud.cc` |
| krussdomi playlists | 403 | 403 | 200 | `*` |
| krussdomi segments | 403 | 403 | 200 | – |
| megaplay: nexabloom / imgnex / crystaldrift segments | 403 | 403 | 200 | `*` |
| megaplay HD-1 TikTok segments | 206 | 206 | 200 | `*` |
| aniwaves dragonbyte segments | 206 | 206 | 200 | none |

All on the `plain` tier. A relay is needed for everything except (after stripping 252 bytes) HD-1.

Miruro's own proxy: `https://s1.keeply.top/<b64url(xor(url, hex key from env2.js))>~<b64url(xor(referer))>/pl.m3u8`. Not needed and
not to be used (their bandwidth).

## Ads / traps

Pop-under script on the site ("monkey"), none in the API. Stability: home, search, play and health OK on every try over 20 minutes.

## Scores

library 9, reliability 8, subtitles 9, dub 9, ease 9, novelty 9 → **overall 9**

**Recommendation: build-host** (icarus as `miruro`), and expose the resolved KickAssAnime, megaplay and AniWaves
servers as mirrors from the same call. If separate megaplay/KickAssAnime sources are built, mark those servers with their
upstream id so they are not counted twice.
