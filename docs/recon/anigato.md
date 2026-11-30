# AniGato: recon notes (2026-11-30)

**In plain English:** AniGato has a tidy API keyed by AniList ids and answers with up to seven servers per episode, all re-served through its
own domain. But we could match nearly all of them to upstreams other sites give us directly: four of the servers are the same MegaPlay file (identical bytes), two are
Re:Anime's FlixCloud. It also works hard to keep non-browser clients out and its segments run through its own proxy. It adds little; skip.

## Domains

`anigato.lol` (everythingmoe #38), Cloudflare, no challenge. `jjba.lol` and `weebtube.cc` are separate React sites (both 200) that the index says use AniGato's streams: their bundles contain no
AniGato URL or stream endpoint we could find by reading (stream code not located; both ship Cloudflare Turnstile and an `id.` subdomain), so that claim is **not verified**. Not built either way.
Ads: one third-party ad script on every page, plus ad-block reporting. The page is full of "anti-inspect" code: it blanks itself for webdriver-style browsers and calls `/api/integrity`, whose server half may refuse relays; we
did not call it, and did not use a browser. Plain HTTP requests to the data API were not refused.

## Endpoints (tier `plain`)

| what | request | notes |
|---|---|---|
| search | `GET /api/catalog/search?q=<q>` | AniList-shaped `media[]`: `id` = **AniList id**, `idMal`, titles, format, episodes, season |
| lists | `GET /api/catalog/feed?kind=trending&page=1&perPage=20` | `total` 5000 (AniList's page cap, not a library size) |
| episodes | `GET /api/episodes/<anilistId>?title=` | all in one answer (One Piece: 1180) |
| streams | `GET /api/watch/<anilistId>/<sub\|dub>/<ep>?title=` | `streams[]`: `name`, `url`, `isM3U8`, `subType`, `subtitles[]`. `partial` / `mainPending` / `loadingMore` = ask again later for more servers. 429 + `Retry-After` handled in their client (never hit) |

Our ids would be show = `<anilistId>`, episode = `<anilistId>/<ep>`. Library: the catalog is AniList's, so availability is whatever the upstreams have.

## Servers

| name | what it is | upstream | evidence |
|---|---|---|---|
| Self | `/<id>/<ep>/<audio>/master.m3u8`, body encrypted | `megaplay` | first segment md5 equals MegaPlay's |
| Vault | `/<id>/<ep>/<audio>/vault/index.m3u8` | `megaplay` | same md5 |
| Self 2 | `/m3/<id>/<ep>/<audio>/master.m3u8`, encrypted, claims 720p (it is the 1080p file) | `megaplay` | same md5 |
| Main (Fastest) | `/api/stream/proxy?url=s1.…` | `megaplay` | TikTok ad-CDN images; after stripping **252 bytes** of PNG the TS has the same md5 (MegaPlay HD-1) |
| node, node 2 | `/m3/…/n1\|n2/index.m3u8` | `reanime` (FlixCloud) | same AES playlist shape, audio groups "Native"/"English", Re:Anime's subtitle tracks |
| bcdn | `/<id>/<ep>/<audio>/r…/index.m3u8`, 720p, marked hardsub | unknown (not verified) | x264 core 142 crf 28; listed once for Frieren 1, gone an hour later |
| Main 2 (Fast) | `/api/stream/main2.m3u8` → `megaplays.se/api/playlist.php?t=…` | `megaplays` (not verified) | seen on One Piece 1 only |

The server list changes between calls (Frieren 1: 7 servers, then 4).
MegaPlay check: MegaPlay's own master for Frieren 1 has the same odd line (`BANDWIDTH=1800112 … FRAME-RATE=25.000`) and its first segment (809,528 bytes) is identical to Self, Vault, Self 2 and Main. Subtitle labels are MegaPlay's too ("Portuguese (- Portuguese(Brazil))").

**Encrypted masters** (Self, Self 2; body starts `SELFP1.`): base64url-decode the rest; IV = first 12 bytes; key = HMAC-SHA256(key = the URL's `t` parameter, message = `"selfplay|" + URL pathname`);
AES-256-GCM decrypt (tag at the end) → normal master. Verified. Variant playlists are plain.

Segments on `anigato.lol/…/segN.png?w=…&t=…`: MPEG-TS from byte 0 despite `image/png` (0 bytes of prefix); node servers: AES-128 with `map1.bin` (16-byte key, IV in the tag).
Downloaded and ffprobed: Frieren 1 sub from Self, Vault, Self 2, Main, bcdn (720p) and node (after AES), dub from Vault: h264 + aac, 1080p unless noted.

Subtitles: `/api/sub.vtt?url=s1.…` (soft VTT, MegaPlay's languages, 1 to 9 real ones; more on movies/simulcasts) plus machine translations (`/api/sub-translate.vtt`, `machine: true`, ~13 languages). Node servers: ASS through `/api/stream/proxy`.
Dub: yes where MegaPlay/FlixCloud have it.

| test show | servers |
|---|---|
| One Piece 1 / 1180 / dub 1000 | 7 / 4 / 3 |
| Frieren 1 sub / dub | 7 (later 4) / 6 (later 3) |
| Frieren S2 1 sub / dub | 4 / 3 |
| Your Name | 7 |
| SPY x FAMILY Part 2 1 | 4 |
| Overgeared 10 (airing, trending list) | 4 |

## CDN needs (probe)

| request | bare | ours | `https://anigato.lol/` Referer + Origin | CORS |
|---|---|---|---|---|
| Vault / Self playlists, segments (plain tier) | 403 | 403 | 200 | `https://anigato.lol` |
| the same on the impersonate tier | 403 | 403 | **403** | none |
| Main playlist | 403 (plain) / 200 (impersonate) | 403 | 200 | `*` |
| TikTok segments | 200 | 200 | 200 | `*` |
| VTT | 200 | 200 | 200 | none |

A refused request answers `{"error":"A browser is required to play this stream."}`. Links carry `w` / `t` tokens (expiry and IP lock not verified). Everything would need our relay, on top of theirs.

## Kind: mirror

Whether Self/Vault are stored copies or a live proxy cannot be told from outside (the index says "reupload anikoto videos"; Anikoto's servers are MegaPlay's); either way the file is MegaPlay's.

## Stability

All API calls 200 over an hour, 0.5 to 6 s. Server list unstable. Site actively changes its defenses.

## Scores

| library | reliability | subtitles | dub | ease of building | novelty | overall |
|---|---|---|---|---|---|---|
| 8 | 5 | 7 | 7 | 5 | 1 | **3** |

**Recommendation: skip.** Build `megaplay` and Re:Anime directly instead. Only `bcdn` and `Main 2` could be new, and neither showed up reliably. The site also says plainly that it does not want non-browser clients.
