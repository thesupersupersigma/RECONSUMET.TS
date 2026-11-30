# bettermelon: recon notes (2026-11-30)

**In plain English:** bettermelon is a language-learning player (Japanese + English transcripts). Its videos are links straight to other sites'
servers: Anikoto (MegaPlay) and KickAssAnime. The API is simple and keyed by AniList id, but it gives us less than asking those
sites ourselves, has no dub, and half of its KickAssAnime links are broken. Skip.

## Domains

`bettermelon.ru` (Next.js, Cloudflare, no challenge, `plain`), `api.bettermelon.ru/anime/gql` (GraphQL, answers POST 200; not needed),
`proxy.bettermelon.ru` (open proxy for subtitles), `status.` and `analytics.`.

## Endpoints (all `plain`)

| what | request | notes |
|---|---|---|
| search | `/search?query=<q>` page | results load through a Next server action (`searchAnime`) over AniList; not called. Ids are AniList's, so search is not needed |
| show | `/info/<anilistId>` | |
| watch | `/watch/<anilistId>/<ep>` | the page already contains the anikoto source JSON and the Japanese subtitle list (below) |
| streams | `GET /api/episode-source?animeId=<anilistId>&episodeNumber=<n>&provider=<anikoto\|kickassanime\|anizone>` | `data.source {type: SOFT\|HARD, source, tracks[], intro, outro, origin, referer}`; other providers: 400 "Invalid episode selection" |

Matching is exact (AniList id in the URL), offset 0. Library = AniList's catalogue limited by the upstreams; size not verified.

## Servers

| name | id | host | upstream | state |
|---|---|---|---|---|
| koto | `anikoto` | `fetch.nexabloom.top` | **megaplay** | works |
| kick | `kickassanime` | `bl.krussdomi.com/playlist/<id>/master.m3u8` | **kaa** | **broken for most**: it puts VidStreaming ids on the CatStream host. 404 "Video … not found" for Frieren, Frieren S2, Your Name, Kanata Kara; master 200 (3 variants, Japanese) only for One Piece 1, which is a real CatStream id |
| zone | `anizone` | falls back to another provider | - | never an AniZone URL in six shows (MegaPlay five times, KAA once): the AniZone adapter looks dead |

A provider that has nothing silently falls back to another one: read `data.provider` / the host, not what you asked for. (SPY P2 asked as `kickassanime`
answered with MegaPlay.) Your Name got only the broken KAA link from all three, so it does not play.

| test show | anikoto | kickassanime |
|---|---|---|
| One Piece 1 | MegaPlay, 1 VTT | CatStream, SRT en/th/vi/id |
| Frieren 1 | MegaPlay, 9 VTT | 404 |
| Frieren S2 1 | MegaPlay, 1 VTT | 404 |
| Your Name | 404 (KAA link) | 404 |
| SPY P2 1 | MegaPlay, 13 VTT | MegaPlay (fallback) |
| Kanata Kara 9 (airing) | MegaPlay, 10 VTT | 404 |

**Verified:** Frieren 1 sub via `anikoto` (Referer `https://megaplay.buzz/`): 809,528 bytes, 0 prefix, h264 1080p + aac, SHA-256 equal to MegaPlay's.
**Dub: none** (no parameter, no second source).

Subtitles: soft VTT of the upstream, wrapped in `proxy.bettermelon.ru/proxy?url=…&origin=…&referer=…`. For studying Japanese the watch page also lists
**Japanese** subtitle files from `jimaku.cc` (`subtitles[]` with `url`, `name`, SRT/ASS): that is jimaku's data, not the site's. Downloads not tested.

## CDN needs

MegaPlay and KAA rules apply unchanged (kotoplay.md, kaa.md): Referer needed, so our relay. `proxy.bettermelon.ru` VTT: bare 200, our site 200, its Referer 200
(an open proxy we must not lean on).

## Ads, limits, stability

No ads. 1.6-4 s uncached per call, 0.6 s cached. 3 of 3 tries 200, all 18 source calls 200. No rate limit hit.

## Kind: mirror

Scraper by its own provider names, confirmed by the segment hosts and hash.

## Scores

| library | reliability | subtitles | dub | ease | novelty |
|---|---|---|---|---|---|
| 6 | 4 | 5 | 0 | 9 | 0 |

**Recommendation: skip.** Use `megaplay` (kotoplay.md) and `kaa` (kaa.md) directly. Idea only: jimaku.cc as a source of Japanese subtitles (its API needs a key).
