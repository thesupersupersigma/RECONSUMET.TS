# NekoWatch: recon notes (2026-11-30)

**In plain English:** NekoWatch is an honest front end over other sites, and its page code spells out which ones: every named provider except its own "Origin" is already on our list or already judged.
Its API only answers its own page. Nothing to gain; skip.

| what | result |
|---|---|
| `nekowatch.xyz` | 200 plain, 3/3 (no challenge; static single-page app) |
| robots.txt | no AI-crawler rule; `/watch/`, `/search`, accounts disallowed for all. `/api/` not mentioned |
| episodes | `GET /api/anime/episodes/<provider>[/<provider>…]/<anilistId>?map=false`, streams `GET /api/anime/watch/<provider>/<anilistId>/<sub\|dub>/<provider>-<n>` (from the code) |
| what it answers us | 403 `{"error":"request_origin_required"}` with the site's own Referer (3/3: Frieren ×2, One Piece). The page's scripts also send `X-Requested-With`; we did not try to pass as the page |
| Frieren 154587, One Piece 21 | not checked because of that |
| video | its own relay (`/proxy/hls?url=…`) |

| key | shown as | state in the code | ours |
|---|---|---|---|
| `reanime` | Konbanwa | on, preferred | have |
| `animegg` | Arigato | on | have |
| `anikoto` | Konichiwa | on (`megaplay.buzz` is in the code) | have (`megaplay`) |
| `zoko` | Ohayo | on | have |
| `origin` | NekoWatch Origin | on, "fast"; left out of the normal discovery probe | **unknown** (possibly own files; nothing resolved) |
| `lunarx` | Hoshi | manual only, no dub | mirror, see `lunarx.md` |
| `miruro`, `anipm` | Komorebi, Yozora | manual, playback off | have |
| `anihq`, `pahenime` | Neko, Tsuki | admin-only, playback off | have |
| `anizone`, `kaa`, `animenosub` | Sora, Ramen, Yoru | playback off | have |
| `aniwaves`, `animeonsen` | Nami, AnimeOnsen | playback off, API only | have |
| `animedunya` | Kudasai | playback off, no dub | blocked by country, see `anime-dunya.md` |
| `anipm-embed`, `anigato-embed` | AniPM, Anigato | plain iframes | have / skipped |

**Recommendation: skip.**
