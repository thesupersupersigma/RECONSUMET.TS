# Anify: recon notes (2026-11-30)

**In plain English:** Anify (formerly AnimeDao; AnimeNana and AnimeTake are the same site in other clothes) has a big, up to date list of shows that plain
requests can read. But every watch page, on all three domains, is behind a Cloudflare "Just a moment" challenge, and the video servers are only named there. So
nothing can be played without a solver, and we cannot see which hosts it uses or whether they are challenged too.

Measured on tsss-server (Linux, home connection).

## Domains

| domain | status |
|---|---|
| `anify.to` | site, 200, Cloudflare |
| `animenana.com` | same database, other template: shows `/animeserie/<slug>/`, episodes `/view/<id>` |
| `animetake.tv` | same database, other template: shows `/anime/<slug>/`, episodes `/watch/<id>/` |
| `anime-update.com` | TLS certificate chain fails, no usable answer |

## Protection and tier

| page | plain | impersonate |
|---|---|---|
| home, `/animelist/`, `/anime/…`, search | 200 | not needed |
| **watch pages** `anify.to/watch/…` (3 shows), `animenana.com/view/…`, `animetake.tv/watch/…` | **403, `cf-mitigated: challenge`** ("Just a moment…", managed challenge) | **403, same** |

6+ tries over about 15 min, all challenged. Not attempted further.

## What works without a challenge

| what | request | notes |
|---|---|---|
| search | `POST /search-ajax`, form `query=<q>` | HTML snippet; `a[href^="/anime/"]` = `/anime/<id>/<slug>` |
| show | `GET /anime/<id>/<slug>` | `myanimelist.net/anime/<id>` link (**MAL id**), English/romaji names (`data-en`, `data-jp`), episode list in one page (One Piece: 1180, 808 kB) |
| list | `GET /animelist/` | tabs by genre, about 400 shows on the page; highest id seen 9960 |
| latest | home page | latest episodes |

Library estimate: ids run to about 10,000, so up to that many shows (not verified). One Piece 1180, Frieren 28, Your Name yes, Frieren S2 yes. Split cours are **merged**: "SPY x FAMILY" is one show of
25 episodes (MAL 50265), so Part 2 = offset 12. Airing shows are current (ep 9 of this season's shows, hours old). Sub/dub, qualities, servers: not visible. A "Sub" label on the home page only.

## Video servers

Unknown: only the challenged pages name them. **Whether the video CDN is challenged is unknown.** The indexes say: own host for recent releases, third parties besides, hardsubs, older shows
re-uploaded from the old Gogoanime library (not verified).

## Kind

unknown (index claim "self-hosted on some anime" could not be checked).

## Scores

| library | reliability | subtitles | dub | ease | novelty | overall |
|---|---|---|---|---|---|---|
| 8 | 3 (as reachable) | 2 (hard, per the index) | not visible | 2 | 4 (unknown) | 3 |

**Recommendation: solver.** First thing for the solver task: open one watch page per domain, list the iframe hosts, then decide. Low priority, because hardsub and likely shared hosts.
