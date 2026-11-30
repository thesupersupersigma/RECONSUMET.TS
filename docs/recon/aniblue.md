# AniBlue: recon notes (2026-11-30)

**In plain English:** AniBlue is a light page that puts other sites' players in an iframe: Re:Anime, Ani.pm, AniEmbed (AnimeX) and MegaPlay. All four are
hosts we already use directly. Its own API wants a Cloudflare Turnstile token, so we stopped at the first refusal.

| what | finding |
|---|---|
| alive | yes, 3/3 loads 200 in 0.3-0.4 s. **plain** tier for pages |
| robots.txt | `Allow: /` for everyone |
| protection | `GET /api/reanime?ani=154587&ep=1` → **403 `TURNSTILE_REQUIRED`**. Not passed, not retried |
| ids | AniList (and MAL) ids: `/watch?id=<anilistId>&ep=<n>`, `/anime?ani=<id>` |
| Frieren / One Piece | the URLs for both come straight from the AniList id, so coverage = the upstreams' coverage (MegaPlay has both) |

| server | upstream | URL in its player code |
|---|---|---|
| Reanime | **reanime** | looked up by `/api/reanime` (the Turnstile-gated call) |
| Ani.pm | **anipm** | `https://ani.pm/embed/<ani\|mal>/<id>/<ep>/<sub\|dub>` |
| AniEmbed | **vidcloud** (AnimeX) per hinatatv.md | `https://aniembed.se/e/<anilistId>/<ep>` |
| Mega 1-4 | **megaplay** (default, videojs, tcdn, bcdn) | `https://megaplay.buzz/stream/…` |

**Adds:** nothing.

| library | reliability | subtitles | dub | ease | novelty |
|---|---|---|---|---|---|
| 6 | 5 | 6 | 5 | 1 | 0 |

**Recommendation: skip.** (Server list read from `_astro/PlayerPage.*.js`; no stream downloaded.)
