# Lunar (LunarX / Lunar Anime): recon notes (2026-11-30)

**In plain English:** Lunar has a good JSON API keyed by AniList ids, but the videos are other sites' servers: Re:Anime's FlixCloud, MegaPlay, AnimeX and
KickAssAnime, each handed over as a lightly scrambled URL. Its self-hosted section is empty for anime right now (the API answers zero titles), so the "self-hosted" flag in the index does not hold.
Useful only as one adapter that resolves four upstreams; all four are in other recon files or reachable directly. Skip, or mirror at the end of the list.

## Domains

| domain | status |
|---|---|
| `lunarx.lol` (everythingmoe #29) + `api.lunarx.lol` | 200, Cloudflare, no challenge |
| `lunaranime.ru` | 200, same site |
| `lunarx.to` | 403 Cloudflare challenge ("Just a moment…") |
| `vault.lunarx.to` | images; not tested |

Turnstile/hCaptcha code exists, but only for the manga/novel readers; no anime call asked for it. Accounts are optional. No ads seen.

## Endpoints (tier `plain`, no headers needed)

| what | request | notes |
|---|---|---|
| search | `GET https://lunarx.lol/api/anime/search?search=<q>` | AniList-shaped, `id` = **AniList id**, pageInfo 20 per page |
| catalog | `GET https://api.lunarx.lol/api/animes/vermillion/catalog?page=1&perPage=20` | AniList catalog |
| recent | `GET https://lunarx.lol/api/anime/latest-aired?limit=10` | slugs are Re:Anime's (`…-3de9fa`) |
| episodes | `GET https://api.lunarx.lol/api/animes/v2/episodes?id=<anilistId>` (fallback `/v2/vermillion/episodes`) | `data[]`: `number`, `title`, `hasSub/hasDub`, `subProviders[]`/`dubProviders[]` (`nero`, `yuki`, `sora`); `lunamapper.mappings` has AniList, MAL, AniDB, Kitsu, TVDB, IMDB ids. One answer, no paging |
| streams | `GET https://api.lunarx.lol/api/animes/vermillion/sources?id=<anilistId>&host=<provider>&epNum=<n>&type=<sub\|dub>` | `data.sources[].url` scrambled, `data.headers.Referer`, `subtitles[]`, `intro`/`outro` |
| zen | `GET https://api.lunarx.lol/api/3rdprovider?anilist=<id>&episode=<n>&m3u8=true&a=<0\|1>&audio=<sub\|dub>` | `stream_data.m3u8_url` scrambled, ASS/SRT subtitles, fonts, chapters |
| self-host | `GET /api/anime-v2`, `/api/anime-v2/recent`, `/api/anime-v2/resolve?anilist_id=`, `/api/hls?slug=&season=&episode=`, `/api/videos/get-anime/<id>/<ep>` | `{"anime":[],"count":0}`, `{"uploads":[]}`, `found:false` for all five test shows, 404 for the rest. An adult section exists behind a parameter; not opened |
| German library | `/api/stream?slug=…&language=ger-dub&library=true` | VOE / Vidmoly style hosts in the code; not tested |

Our ids would be show = `<anilistId>`, episode = `<anilistId>/<ep>`.

## Unscrambling the URLs

URLs are base64url, then XOR with a repeating key derived from two secrets embedded in the watch page (fresh page per key set). Reimplemented and verified:

1. Fetch `/anime/<id>/1/1`, join the RSC chunks (`self.__next_f.push([1,"…"])`). Find the module id in the JS that contains the tag (817263 today), its RSC reference (`5d:I[817263,…`), and **every** element `"$L5d",…,{props}` (5 today; some are decoys).
2. For each prop: reverse the string, base64-decode, XOR with the stream SHA256(`SALT|propName|0`) ‖ SHA256(`…|1`) ‖ …. A valid descriptor splits on `|` into 6 parts starting with the tag (`rhoj5ipq`): seed, a, b (hex), program (3 hex characters per step: opcode + byte), dot-separated prop names. SALT and tag are literals in that module.
3. Join the named props (hex). Byte i: `state = (state*a + b) & 255` (start = seed & 255), `v = byte ^ previousCipherByte`, then run the program backwards: 0 `v^=x`; 1 `v-=x`; 2 rotate right by `(x&7)||1`; 3 swap nibbles; 4 `v^=state`; 5 `v^=(i*(x|1)+x)`; 6 `~v`; 7 `v=x-v` (all & 255).
4. The plain bytes must start with 51,59,74; a set starting 233,77,145 is the decoy (used when the page thinks it is not in a browser). Then two u16 lengths, then secret A and secret B.
5. `key[r] = A[r%len] ^ B[r%len] ^ SHA256(A + "\x01" + B)[r%32] ^ ((83*r+29)&255)` for r < max(len A, len B). URL = base64url(url) XOR key (repeating).

Literals, module ids and marks are build-generated: expect them to change with each deploy (fragile).

## Servers

| server | upstream | host | needs | checked |
|---|---|---|---|---|
| zen | `reanime` | `fetch8.flixcloud.cc/_v8/…?token=` (JWT: 6 h, `client_ip` claim, `no_encrypt`, issued to Lunar's partner domain, so playlists are not XORed) | like Re:Anime | master 200; segment not downloaded (duplicate) |
| yuki | `megaplay` | `fetch.nexabloom.top` → `*.fluxnode.ink/…/seg-N-….jpg` | Referer megaplay.buzz | segment: TS from byte 0 (809,528 bytes) |
| nero | `animex` | `s-91.megavid.se/i/<uuid>/<uuid>/{s,d}/deeznuts.txt` → `1080p/nut-1.txt` → `.jpg` | Referer `https://animex.one/` | sub and dub segments: TS from byte 0, h264 1080p + aac |
| sora | `kaa` | `hls.krussdomi.com/manifest/<id>/master.m3u8` | Referer kaa.lt | master 200 (many audio tracks incl. Japanese, English, German, Hindi) |
| beep, kami, mizu, zone, doki, nuri, neko, ozzy | – | named in the player code | – | empty `sources` for Frieren 1 |

Segment paths in the nero playlist are absolute (`/i/…`). The HLS is 1080p only, AAC; nero sub lists no soft tracks (presumably hardsub, not verified by watching), dub lists some; zen, yuki and sora have soft subs.

Probe on nero (plain and impersonate alike): master and segment **403** bare, **403** ours, 200 with Referer/Origin `https://animex.one`; CORS `https://animex.one`. So it needs a relay. For the other hosts see their own files.

| test show | zen | nero | yuki | sora |
|---|---|---|---|---|
| One Piece 1 | sub, dub | sub, dub | sub, dub | sub |
| Frieren S2 1 | sub, dub | sub, dub | sub, dub | sub, dub |
| Your Name | sub, dub | sub, dub | sub, dub | sub, dub |
| SPY x FAMILY Part 2 1 | sub, dub | sub, dub | sub, dub | none |
| Overgeared 10 (airing) | sub, dub | none | sub, dub | sub |

("dub" for zen = the API answered; the audio group was not checked per show.) Frieren 1: all four.

## Kind: mirror

Segment hosts are FlixCloud, MegaPlay, AnimeX and KickAssAnime; no Lunar-owned video host appeared, and the self-host catalog is empty.

## Stability

~80 API calls at about 1/s over an hour, all 200. No rate limit seen.

## Scores

| library | reliability | subtitles | dub | ease of building | novelty | overall |
|---|---|---|---|---|---|---|
| 8 | 5 | 8 | 8 | 4 | 2 | **4** |

**Recommendation: skip** while Re:Anime, MegaPlay, AnimeX and KickAssAnime are built directly. If AnimeX (`animex.one`) itself turns out unreachable, a build-mirror for **nero only** would add it (plus a fallback for KAA), at the price of the fragile key derivation.
