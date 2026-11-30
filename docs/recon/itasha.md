# Itasha (formerly Kaizoku): recon notes (2026-11-30)

**In plain English:** Itasha is a scraper site with about nine anime servers. Its public page code and provider list suggest servers we already have (MegaPlay, and by name
Re:Anime and AnimeGG). The website itself has no objection to crawlers, but its API host turns AI crawlers away, so no episode was requested. Skip.

| what | result |
|---|---|
| `itasha.live` | 200 plain (Cloudflare, no challenge), 3/3 |
| API | `https://api.kaizoku.site` (200 plain). Its robots.txt **disallows ClaudeBot and anthropic-ai**; stopped after robots.txt and one list request |
| robots.txt of itasha.live | content-signal text only, no rules |
| provider list (`GET /api/site/providers`) | soft sub: `re`, `manu`, `kito`, `uwu`, `fam`, `nana`, `nami`; hard sub: `taku`, `egg` (9, all "good") |
| API routes in the page code (not called) | `/api/catalog/search`, `/api/catalog/:kind/:id/episodes`, `/api/streams/anime/episodes/:identifier`, `/api/streams/anime/sources/:provider` |
| Frieren 154587, One Piece 21 | not checked (needs the API) |

| provider | upstream | how we know |
|---|---|---|
| `kito` | `megaplay` | the page code treats `kito` and `anikoto` as the same thing and gives it the servers Vidstream-2, HD-1, HD-2, Vidplay, Kiwi, Vidcloud (Anikoto's list) |
| `re` | `reanime`/flixcloud | name only, guess |
| `egg` | `animegg` | name and "hard sub, sub and dub", guess |
| `taku` (hard sub), `manu`, `uwu`, `fam`, `nana`, `nami` | unknown | not resolved |

A new upstream behind one of the unknown names cannot be ruled out; we did not look further because of the API's robots.txt.

**Recommendation: skip.**
