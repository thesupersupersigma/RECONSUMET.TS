# Anikumo: recon notes (2026-11-30)

**In plain English:** Anikumo puts everything, even robots.txt, behind a Cloudflare "Just a moment" challenge. Plain and impersonated requests never get past it, so nothing about
its library or videos could be checked. The index describes a no-ads site with English sub and dub up to 1080p, and does not claim that it hosts its own videos.

Measured on tsss-server (Linux, home connection).

| check | result |
|---|---|
| `anikumo.cc/`, `/robots.txt`, `/sitemap.xml` | 403, `cf-mitigated: challenge`, "Just a moment…" (managed challenge); our classifier says `cf-challenge` |
| tiers | plain and impersonate get the same. Home page: 4 rounds over 10 minutes (curl, then both tiers three times), all challenged |
| `www.anikumo.cc` | does not resolve |
| certificate log | only `anikumo.cc` and `*.anikumo.cc`: no video host visible |
| lowest tier | solver (not tried) |

Search, show and episode endpoints, ids, library, servers, qualities: **not verified**. Whether the **video CDN** is challenged: **unknown**.
Index claims only: English sub and dub, 1080p/720p/480p/360p, downloads, comments, no ads, AniList and MAL list sync (so it probably carries AniList or MAL ids). Kind: unknown.

## Scores

| library | reliability | subtitles | dub | ease | novelty | overall |
|---|---|---|---|---|---|---|
| unknown | 2 | unknown | unknown (claim: yes) | 2 | unknown | 2 |

**Recommendation: solver**, lowest priority: open one watch page, list the player hosts, and drop it if they are MegaPlay/MegaCloud-type servers other sites already give us.
