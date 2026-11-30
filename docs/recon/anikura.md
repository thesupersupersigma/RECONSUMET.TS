# Anikura (anikura.club): recon notes (2026-11-30)

**Plain English:** A polished Next.js aggregator. For popular and current shows it streams **its own 1080p copies** ("Anikura", one file with Japanese and English
audio plus an English VTT); for everything else it relays MegaPlay, KickAssAnime and XAnime. The API needs no login, but all video is tunnelled through anikura.club itself and only accepts requests that look like
they come from its own page (our `impersonate` tier with its Referer does it), so every segment has to be relayed. Worth having as a small extra host, not as a main source.

## Domains

`anikura.club` (Cloudflare). `anikura.tv` is a landing/status site on Vercel. Home, `/anime/...`, `/library`, the streams API: `plain`. The `/watch/...` page is Cloudflare-challenged on `plain`, 200 on
`impersonate`; it isn't needed. (Re-check: `plain` with Referer + `sec-fetch-site: same-origin` also got 200.)

## Endpoints

| what | request | tier | notes |
|---|---|---|---|
| search (API) | `GET /api/search?q=<q>` | plain + `Referer` + `sec-fetch-site: same-origin` (403 without) | JSON `{results:[{title,native,alternative,type,year,episodes,href:"/anime/<id>/<slug>"}]}` (found in the re-check) |
| search (HTML) | `GET /library?q=<q>` | plain | HTML, links `/anime/<id>/<slug>-<suffix>` (`/browse?q=` redirects here) |
| show | `GET /anime/<id>/<slug>` | plain | HTML/RSC. **AniList id from the cover URL** `.../bx<anilistId>-...`; episode list is in the page data (not parsed) |
| show (API) | `GET /api/catalog/series/<id>` | same headers | JSON with **`mal_id` and `ani_id`**, `is_sub`, `is_dub`, titles, year (found in the re-check; better than the cover URL) |
| hosted? | `GET /api/hosted-episodes?id=<id>&ep=<n>` | same headers | `{flags:{sub,dub,complete}}` |
| catalog | `/sitemap/1.xml` ... `/sitemap/5.xml` | plain | 9,267 anime ids |
| **streams** | `GET /api/watch/streams?id=<id>&ep=<n>&lang=sub\|dub` with header `x-anikura-player: 1` | plain | `{streams:[{id,label,language,kind:"hls",url,tracks:[{label,language,url,format:"vtt"}],audioLang}], hosted:{sub,dub,exclusive}, audioRelease}`. `nohosted=1` (tried) lists the relayed servers for a hosted episode; a hosted episode otherwise returns only the two ak-core entries. `hosted_enrich=1` not tried. The client handles 401 (login/trial) but none came |

Seasons and split cours are separate ids (SPY Part 2 = 7165, episode 13 OK), numbering per entry.

## Servers

| server id | upstream | how |
|---|---|---|
| `ak-core-sub`, `ak-core-dub` | `anikura` | HLS master at `/api/stream/v/<hex>` (dub = same file, `?audio=en`), two audio groups `ja`/`en`, one 1080p video. fMP4 (`EXT-X-MAP`), no key |
| `megaplay-native-sub-<n>` ("AniKoto") | `megaplay` (the relayed URL is `megap.shiora.top`) | through `anikura-stream-edge...workers.dev` relay; downloaded in the re-check (Your Name): **252 bytes of PNG before the TS**, 1080p h264 + aac |
| `xanime-native-sub` | `xanime` (`xanivsrc*.org`) | through `/api/stream/proxy?url=...` |
| `kaa-native-sub` | `kaa` (`hls.krussdomi.com`) | same, up to 15 VTT languages |

The ak-core servers and megaplay-native were downloaded; xanime and kaa are listed (upstream hostname read from the relay URL), not downloaded.

## Checked

| show (id) | hosted? | result |
|---|---|---|
| Frieren 6351 ep 1 | sub + dub | 1080p h264 (segment + init, ffprobe), English audio segment `aac eng`, VTT |
| One Piece 1642 ep 1 and 1180 | sub + dub / sub | ep 1: 1440x1080 h264, aac `jpn`, VTT 200 |
| Frieren S2 8384 ep 10 | sub + dub | listed |
| SPY Part 2 7165 ep 13 | sub + dub | listed |
| Apothecary Diaries S3 8838 ep 9 (airing) | sub | listed |
| Vinland Saga 1558 ep 3 (re-check) | sub + dub | 1080p h264 segment + init, aac `jpn` and aac `eng` segments, en VTT listed. Same scenes as Re:Anime's and animeTVplus' copy but another encode (about 2 Mbit/s against 4) |
| Your Name 61 | **no** | megaplay + xanime + kaa only |

Segments are fMP4 (`moof` at byte 0, no prefix bytes), content type `video/mp4`.

## CDN needs

Playlists, segments and VTT at `anikura.club/api/stream/v/...`: probe on master, segment and VTT gives 403 on `plain` (all header sets) and 403 on `impersonate` with bare/ours headers; **200 only on `impersonate` with Referer/Origin
`https://anikura.club`** (`sec-fetch-site: same-origin`). With curl and a browser User-Agent the deciding header was `sec-fetch-site: same-origin`; Referer alone was not enough. CORS on playlists is `https://anikura.club`
only (segments `*`). So: relay only, on the impersonate tier, at 1080p through their server. No cookie needed (it sets one, `ak_fresh2`). IP lock and URL expiry: not verified.

## Library, limits, stability

- 9,267 anime in the sitemaps; the **hosted share is small**: 0 of 14 random entries, 4 of 7 home page entries, 5 of 6 test shows. Guess: a few hundred popular/current shows.
- No rate limit hit in ~60 calls at 1 per second (the client expects 429/503 with back-off). Home page and API OK in 3 rounds.
- robots.txt carries Cloudflare's "content signals" notice. Has accounts, premium and Discord/Telegram logins; none used.

## Kind: mixed

`hosted` + `ak-core-*` ids, own proxy, unified dual-audio fMP4: own copies. Everything else is relayed from megaplay/kaa/xanime.

## Scores

library 5 (hosted part), reliability 6, subtitles 5 (English VTT only), dub 6, ease 6, novelty 5. **Recommendation: build-mirror, low priority**: adds an independent copy of popular shows; the non-hosted servers should come from their own sources.
