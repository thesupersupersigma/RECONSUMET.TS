# AniLight: recon notes (2026-11-30)

**In plain English:** AniLight has a small, clean JSON API with AniList ids and two streams per episode: "kira", a direct MP4 with soft subtitles, and "misa", MegaPlay's
HLS. Both come out of its relay with open CORS and **no Referer, cookie or fingerprint check**, so a browser on our site could play the MP4, the HLS playlists and the
subtitles directly (API replies themselves must be fetched by our server). The videos are copies of other sites' files, mostly MegaPlay's on both servers, not its own encodes.

Measured on tsss-server (Linux, home connection). Everything is `plain` tier.

## Domains

`anilight.live` (site, TanStack Start), `api.anilight.live` (API), `media.satella.buzz` (video relay), `subtl.satella.buzz` (preconnected by the page, but the caption path
answers 404 there). Cloudflare, no challenge. Home page 4 tries over about 35 min: all 200. `satella.buzz` itself timed out once.

## Endpoints

| what | request | notes |
|---|---|---|
| search | `GET https://api.anilight.live/api/search?q=<q>&hideAdult=true` | array: `id` (internal), `slug`, **`anilistId`**, **`idMal`**, titles, `episodes`; max 8 seen |
| browse | `GET /api/filter?page=1&perPage=20&sort=POPULARITY_DESC` | `pageInfo.total` = **9,847** (library size) |
| home | `GET /api/homepage` | `recentlyAddedEpisodes`, `seasonal`, … |
| episodes | `GET /api/watch/<slug>` | `{id, subEpisodes, dubEpisodes, episodes:[{number,title,isFiller,sub,dub,embed_url:{sub,dub}}]}`; `embed_url` = `https://megaplay.buzz/stream/s-2/<n>/<sub\|dub>` (the same id everywhere else, so MegaPlay's episode id comes for free). All One Piece episodes (1180) in one reply |
| session | `POST /api/sources/session` (no body, **no content-type header**: with `application/json` and an empty body it is a 400) | `{sessionToken, expiresAt}` valid 24 h; plain, no challenge, no cookie |
| streams | `GET /api/sources?id=<internal id>&episode=<n>&language=sub\|dub[&backup=true]` with header `x-source-session: <token>` | without the header: 403 `Missing source session token`. Not available: 404 `Source not found or expired` |

The JS also has an older `/api/sources/verify` fallback (a Turnstile remnant); not used and not needed.

Stream reply: `{provider:"kira"|"misa", streamProxies:["https://media.satella.buzz"], sources:[{url,quality,type}], tracks:[{url,kind,lang,label,default}], chapters, expiresAt, refreshAfter}`.
`url` is an opaque token (or an array of alternatives) `<iv>.<data>`:

- video: `<streamProxies[0]>/e/<url>` (fallback in the JS: `https://api.anilight.live/api/lb/e/<url>`)
- subtitle: `https://api.anilight.live/api/proxy/captions?token=<url>` (WebVTT); tracks with `kind:"thumbnails"` are not subtitles.

`expiresAt` was about 6 h after `issuedAt`. Rate limit header: `x-ratelimit-limit: 100`, reset ~30-60 s.
Entries follow AniList 1:1 (Frieren S2, SPY x FAMILY Part 2 have their own entries), offset 0.

## Servers

| name | upstream | what | sub | dub | verified |
|---|---|---|---|---|---|
| kira (default) | **`megaplay` remuxed to MP4** on 5 of 5 rechecked finished shows; something else (`allanime`? not proven) on some newer ones | direct **MP4**, 1080p, on newer shows also 720/480/360 | soft VTT, 0-13 tracks; hardsub when 0 tracks | yes | sub + dub (ranged download, ffprobe of both: 1080p H.264 + AAC; frames for sub) |
| misa (`backup=true`) | `megaplay` | HLS master, segments on `p16/p19-ad-site-sign-sg.tiktokcdn.com` | soft VTT (hardsub on some shows) | yes | sub + dub segments, ffprobe |

Evidence for the upstream:
- misa Frieren 1 has exactly MegaPlay's playlist (340 segments, 4.56/10/2.44/1 s…, 1800112 bit/s, 25 fps). New show: same 1080/720/"480p" master as MegaPlay.
- kira Frieren 1: MP4 of 352.6 MB, 25 fps, 1560.0 s, 1.808 Mbit/s = MegaPlay's stream remuxed. But kira One Piece 1150 and Magical Girl Raising Project 1/8 are something else: 24000/1001 fps,
  encoded with `h264_nvenc` (Lavc60.31), with three renditions; One Piece also has a `SubtitleHandler` stub track, like the mp4upload file reached through AniSnatch, which AllAnime uploaded.
  The subtitle set `de en id may th vi zh` (Bilibili style) and the missing dub point the same way. Not proven.
- Recheck, finished shows: Mob Psycho 100 ep 5 kira = misa = MegaPlay (same first frame sizes in sub and dub, same x264 r2980 header, 1452.1 s); Dandadan ep 2 and Apothecary S2 ep 3 match
  MegaPlay's duration, 25 fps and x264 r2795; Vinland Saga ep 3 and Bocchi ep 5 carry the same encoder headers. AllAnime's episode API answers `AA_CRYPTO_MISSING`, so its file could not be compared.
- So kira is a relay/cache of several third-party MP4s; we could not see the real host (encrypted token). AniLight claims to host itself: not confirmed.

| show | kira sub | kira dub | misa |
|---|---|---|---|
| One Piece 1 | 1080p, soft (1) | 1080p, soft (1) | sub + dub |
| One Piece 1150 | 1080/720/360, 2 tracks (en) | 1080p, 13 tracks | sub + dub |
| One Piece total | 1180 sub | 1161 dub | |
| Frieren | 1080p, 9 languages | 1080p, en | sub + dub |
| Frieren S2 | 1080/720/360 | 1080/720/360 | sub + dub |
| Your Name | 1080p, 0 tracks: **hardsub** (seen in a frame) | 1080p | sub + dub |
| SPY x FAMILY Part 2 | 1080p, 13 tracks | 1080p, 1 track | sub + dub |
| Magical Girl Raising Project: restart (airing) | 1080/480/360 (ep 1), 1080/720/480 (ep 8), 8 languages | none | ep 1 yes, ep 8 missing, **ep 9 (today) 404 on both although `/watch` lists it** |

Quality note: some kira MP4s are huge (ep 8 1080p = 1.39 GB, 7.7 Mbit/s): pick 720p by default. The MP4 has its `moov` at the end (ftyp, free, mdat first), so a player must do range requests
(supported, 206).

## Video details

- misa segments: **252 bytes of PNG/filler precede the TS data** (70-byte 1x1 PNG + 182 bytes), no key. Playlists rewritten by the relay (`media.satella.buzz/e/…`); segment URLs are the
  original signed TikTok CDN links (long expiry).
- Frames checked: Magical Girl ep 8, Frieren 1, One Piece 1150 show no burned-in subtitles (only 4 frames each); Your Name does.

## Direct playback probe

| request | bare | ours | Referer `anilight.live` | CORS |
|---|---|---|---|---|
| MP4 (range) `media.satella.buzz/e/…` | 206 | 206 | 206 | `*` |
| HLS master | 200 | 200 | 200 | `*` |
| HLS segment (tiktokcdn) | 206 | 206 | 206 | `*` |
| captions `api.anilight.live/api/proxy/captions` | 200 | 200 | 200 | `*` |
| API itself (search, sources) | 200 | **403** | 200 | `https://anilight.live` (any other Origin is refused; send none or theirs) |

-> **Direct playback from any site works** (URLs resolved server-side) for MP4, and for HLS if our player cuts the 252-byte prefix (hls.js does not do it by itself: not verified, so count on a relay there). Links resolved by the server
played from the same IP; IP binding: not verified.

## Ads

No ad or redirect scripts in the page we fetched (theindex: "No Ads"). Sign-in (Clerk) is optional and not used.

## Kind

`mirror` (changed by the recheck from `mixed`): the relay is theirs, every file we could trace is MegaPlay's. Where kira's MP4s are stored is hidden in the token (not verified).

## Scores (0-10)

| library | reliability | subtitles | dub | ease | novelty | overall |
|---|---|---|---|---|---|---|
| 8 | 7 | 7 | 8 | 10 | 4 | **7** |

**Recommendation: build-mirror.** Easiest source of the batch (4 GET/POSTs, AniList ids), and it adds something no other source has: **soft-subbed direct MP4 with open CORS, no Referer**, i.e. real
direct playback (of MegaPlay's video: do not count it as a second independent upstream). Risk: it depends on one small relay operator, and the newest episode can be missing for hours.

## Independent recheck (2026-11-30)

Search -> session -> sources -> segment reproduced on **Mob Psycho 100 ep 5** (not used above): kira sub + dub (4 s cut, 1080p H.264 + AAC, no burned-in subs), misa sub + dub (252 prefix
bytes, then TS, 1080p). misa's first segment without the prefix is byte-identical (md5) to MegaPlay's, with the same 368 segment durations, intro/outro times and English VTT.
