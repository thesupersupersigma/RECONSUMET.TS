# Animei: light recon (2026-11-30)

**In plain English:** Animei is a "learn Japanese by watching" site. It relays other sites' videos through its own proxy:
MegaPlay, KickAssAnime, UniqueStream, AllAnime, and for Russian voice-overs Kodik and AnimeJoy. We have the first three
directly. The only upstreams we lack are Russian. Skip.

| | |
|---|---|
| domain | `animei.space` (no Cloudflare challenge, `plain` tier, no headers or account needed for the calls below) |
| robots.txt | open, except `/proxy/`, `/storage/`, `/clip/` (the video relay). **The relay was not touched**, and could not be used by us without ignoring that rule |
| API | `GET /api/v1/catalog/by-ids?ids=52991,21` (Shikimori = MAL ids), `/catalog/anime/<malId>` (tracks), `/catalog/<provider>-stream?…`, `/catalog/stream?type=seria&id=&hash=` (Kodik) |
| shows | Frieren (28 episodes) and One Piece (1180) |

| provider | upstream | Frieren 1 | note |
|---|---|---|---|
| `megaplay-stream` | megaplay | 200, also ep 2 dub; One Piece 1180 200 | master on `fetch.nexabloom.top`, behind a signed `/proxy/hls` |
| `kickassanime-stream` | kaa | 200, 1080/720/360, 8 audio languages | subtitles on `subst.krussdomi.com` |
| `uniquestream-stream` | uniquestream | 200 | `get4.mediacache.cc` |
| `allanime-stream` | allanime | 404 "direct stream unavailable" | also 404 on One Piece 1 |
| `animejoy-stream` | `animejoy` (Russian site, direct file, Russian subs burned in) | 404, also episode 5 | |
| translations list | `kodik` (`kodikplayer.com`) | ids returned, stream not opened | mostly Russian voice-overs, some Russian subtitles. Belongs to the foreign sites |

Stability: the MegaPlay call 200 in 4 of 4 (0.6 s), the others were called once or twice.

**Recommendation: skip.** Kodik and AnimeJoy are Russian-only; look at them at their own sites if Russian is ever wanted.
