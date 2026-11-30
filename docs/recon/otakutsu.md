# Otakutsu: recon notes (2026-11-30)

**In plain English:** Otakutsu is a scraper site with AniList ids in its URLs and well-filled pages, but it plays other sites' servers through its own relay, and its robots.txt
asks every bot to stay out of the API, the playlists and the videos. The server names in its page code are MegaPlay, AnimePahe and the list Miruro uses. Nothing new seen; skip.

| what | result |
|---|---|
| `otakutsu.cc` | 200 plain (Cloudflare in front, no challenge), 3/3 |
| robots.txt | `*`: **Disallow `/api/`, `/playlist/`, `/subtitle/`, `/video/`**. No AI-crawler rule. Stopped at the public pages and their scripts |
| show page | `/anime/al-<anilistId>`, episode page `/watch/al-<anilistId>?ep=<n>` |
| Frieren 154587 | page lists 28 episodes |
| One Piece 21 | page lists 1180 episodes |
| streams | Next.js server action `loadStreamSourcesAction` + `/api/media/session`, then its own `/playlist/` and `/video/` (per robots.txt). **Not called**, no segment checked |

| server key in the page code | shown as | likely upstream |
|---|---|---|
| `megaplay`, `vidplay`, `vidstream1`, `vidstream2`, `vidcloud` | Otakutsu, VidPlay, Vidstream … | `megaplay` (Anikoto's server names) |
| `kiwi`, `animepahe` | otakutsu-2, Otakutsu HD | animepahe |
| `bee`, `hop` | otakutsu-4, -6 | `megaplay`, `kaa` (Miruro's aliases, see `miruro.md`) |
| `pewe`, `ally`, `bonk`, `dunya` | otakutsu-1, -3, -5, -7 | same alias family: `ally` looks like allanime, `dunya` like Anime-Dunya (guesses), the others unknown |
| `prime`, `bolt`, `nova`, `otakutsu-edge`, `otakutsu-edge-2`, `mirror` | preferred ones | unknown. `nova` is described as "multi audio" |

The page code is the only evidence for this table; which servers really answer is not verified.

**Recommendation: skip.**
