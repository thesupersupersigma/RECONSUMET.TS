# HinataTV: recon notes (2026-11-30)

**In plain English:** HinataTV is a nice AniList-based front end with two embedded players, neither on its own domain. The main one,
AnimePapa, stores copies of Anikoto's (MegaPlay's) files: after removing its disguise the segment is byte-for-byte
MegaPlay's. The other one (VUMETO) only frames AniEmbed, which is a front for AnimeX. Nothing here is new, and AnimePapa
only hands out streams to its own player and forbids extraction in its terms.

## Domains

`hinatatv.site` (Next.js, Cloudflare, no challenge, plain), `animepapa.cyou` (player 1, media host `cf-stage.animepapa.cyou`),
`vumeto.xyz` (player 2) → `aniembed.se`. No login needed.

## Endpoints (all `plain`)

| what | request | notes |
|---|---|---|
| search | `GET /api/search?q=<q>` | `results[]`: `id` = **AniList id**, `title`, `romaji`, `format`, `year`, `episodes` |
| availability | `GET /api/watch/availability?anime=<anilistId>` | `{episodes:[1,2,…]}`; 21, 21519, 142838, 154587, 182255 all answer with episodes |
| watch page | `/watch/<anilistId>?ep=<n>` | builds the iframe URL itself (below) |

Sitemaps: 20,942 show pages = the AniList catalogue, not what is playable. Players are chosen by AniList id, so matching is exact.

## Servers

| name | iframe | upstream id | state |
|---|---|---|---|
| AnimePapa | `animepapa.cyou/embed/ani/<anilistId>/<ep>/<sub\|dub>` | animepapa (files: **megaplay**) | works |
| Vumeto | `vumeto.xyz/embed/anime/anilist/<anilistId>/<ep>?dub=sub` → `_player/anime/resolve` → `aniembed.se/e/<anilistId>/<ep>?lang=` | animex (`pp.animex.one`; its player JS also names megaplay, krussdomi, kwik, allanime, anidb, vivibebe) | embed found, streams not resolved (not verified) |

### AnimePapa

Open catalogue, no key: `GET /api/v1/titles?q=`, `/api/v1/series/<malId>` (per-episode sub/dub), `/api/v1/lookup?anilist=1,2&mal=…`
(21, 182255, 142838 and 21519 found; One Piece 1180 episodes).

Playback: the player asks `POST /api/session {malId, episode}` from its own origin (403 without that `Origin`) for a 4-hour
token and passes it as `?t=` to `/playlists/<malId>_ep<n>/master.direct.pls` (403 without a token, no CORS), then
`sub.direct.pls` / `dub.direct.pls`. Segments: `cf-stage.animepapa.cyou/png/v1-….png` with
`#EXT-X-BYTERANGE:<len>@2963`, i.e. **2963 bytes** of PNG before the data, and the data is XOR-ed with **one byte** that
varies per title (0xA5 and 0xFF seen; key = first byte xor 0x47, check that byte 188 gives 0x47 too).

**Verified:** One Piece 1 sub (1,161,464 bytes), Frieren 1, SPY P2 1, Your Name sub, Frieren S2 1 dub (797,496 bytes): range
request 206, xor check ok; One Piece after the XOR has the **same SHA-256 as MegaPlay's segment**, and the four others
have MegaPlay's exact sizes. Frieren S2 dub checked with ffprobe: h264 1080p + aac.

Only 1080p. Subtitles: `GET /api/subtitles/<malId>/<ep>?lang=&t=` → VTT, the same tracks as MegaPlay (several languages on SPY P2
and Frieren, none on the hard-subbed Your Name).

CDN: segments answer 403 without Referer/User-Agent, 206 with `Referer: https://animepapa.cyou/`; `Access-Control-Allow-Origin:
https://animepapa.cyou`. Playlists send no CORS header. Everything would need a relay. The full probe matrix was not run here.

**Terms:** its docs say "embedding means embedding the player unmodified: not scraping, re-hosting or re-streaming what it
plays". The session check is an Origin check only, which is how the test above got a token (done before we read that page).
We do not recommend building on it.

## Ads, limits, stability

Documented limit: 120 sessions a minute per address. 3 of 3 tries: 200 in 0.4 s.

## Kind: mirror

HinataTV only frames other players. AnimePapa does keep its own copies (other container, own host), but of MegaPlay's
encodes; whether it belongs to the HinataTV owner is not verified.

## Scores

| library | reliability | subtitles | dub | ease | novelty |
|---|---|---|---|---|---|
| 8 | 5 | 6 | 8 | 4 | 1 |

**Recommendation: skip.** Same files as kotoplay/megaplay with more obstacles.
