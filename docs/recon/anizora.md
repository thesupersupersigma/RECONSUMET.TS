# Anizora (king.juxar.dk): recon notes (2026-11-30)

**In plain English:** Anizora is a private, members-only site: watching needs an account and sign-up is closed most of the time. Its player script names
its upstreams, and nearly all are ones we already have or have already judged. Skip.

| what | found |
|---|---|
| protection | no challenge, `plain` (React app + `/api`). Empty robots.txt |
| login | `GET /api/justadded` → 401 "Ikke logget ind" (not logged in). `/api/top10`, `/api/version`, `/api/auth/signup-status` are public. Sign-up status: `open: false`, rounds of 10 accounts. We stopped at the login |
| ids | AniList + MAL ids (public `/api/top10` returns both) |
| Frieren 154587 / One Piece 21 | not checkable without an account |
| stability | `/api/top10` 200 in 3 of 3 tries |

Upstreams, read from the player script's own host table (text only, no video resolved):

| name in the script | host patterns | ours |
|---|---|---|
| `allanime` (main), `wixmp`, `fast4speed`, `mp4upload`, `okru`, `uqload` | allanime, wixmp, `fast4speed`, mp4upload, ok.ru, uqload | allanime / mkissa, undecided list (uqload: anihq) |
| `anikoto` | megaplay.buzz and older MegaPlay CDN names | megaplay |
| `kickass` | krussdomi.com | kaa |
| `anizone` | vid-cdn.xyz, xin-cdn.xyz | anizone |
| `miruro` | uwucdn.top, owocdn.top, kwik.cx | miruro / animepahe (kwik) |
| `aniwaves` | echovideo | echovideo |
| `anineko` | ibyteimg.com, nekostream.site | see anineko.md |
| `animegg`, `animeheaven` | vidcache.net, animeheaven.me | have |
| `animeav1` | `/api/animeav1/sources` | Spanish site (animeav1), foreign batch |

**Recommendation: skip.** Account needed, nothing new behind it.
