# Vumeto: recon notes (2026-11-30)

**In plain English:** Vumeto is a movie/TV/anime front end whose anime section has exactly two servers, both plain iframes of players we already cover: AnimeX's embed
player and MegaPlay. It adds nothing. Skip.

| what | result |
|---|---|
| `vumeto.live` | 200 plain (Cloudflare, no challenge), 3/3. `vumeto.com` not visited; `vumeto.xyz` / `player.vumeto.live` are its movie/TV players (see also `hinatatv.md`) |
| robots.txt | content-signal text only, no rules |
| episodes + embed | `GET /api/anime-backup?id=<tmdbId>&format=tv&season=<s>&episode=<n>&server=<ga1\|megaplay>` → `{embedUrl, episodes[{number,title,hasSub,hasDub}], next}`. TMDB ids in, AniList id inside `embedUrl` |
| Frieren 154587 ep 1 | found, sub + dub |
| One Piece 21 ep 1 | found, sub + dub |

| server | embed | upstream |
|---|---|---|
| `ga1` (default) | `aniembed.se/e/<anilistId>/<ep>?lang=` | **AnimeX**: its page data carries AnimeX's own slug (`frieren-beyond-journey-s-end-faato`) and providers `nero`, `yuki`, `sora` (animepahe on megavid, megaplay, kaa; see `animex.md`). aniembed.se's robots.txt disallows ClaudeBot: stopped after robots.txt and this one page |
| `megaplay` | `megaplay.buzz/stream/ani/<anilistId>/<ep>/<sub\|dub>` | `megaplay`, the documented shortcut in `kotoplay.md` |

No segment was downloaded: both upstreams are verified in their own files.

**Recommendation: skip.**
