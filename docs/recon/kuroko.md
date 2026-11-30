# Kuroko: recon notes (2026-11-30)

**In plain English:** Kuroko is a new site that says it hosts its own videos and also scrapes others. Everything we could reach is behind a Cloudflare challenge, on both of our tiers, and its
older domain is down. Nothing about its content could be checked.

Measured on tsss-server (Linux, home connection).

| host | plain | impersonate |
|---|---|---|
| `kuroko.cc/home`, `/`, `/robots.txt` | 403 cf-challenge | 403 cf-challenge (4 tries over ~15 min) |
| `cdn.kuroko.cc` | not tried | **403 cf-challenge too** (root only; whether this host serves video: not verified) |
| `api.kuroko.cc`, `www.`, `stream.`, `proxy.`, `player.kuroko.cc` | no DNS entry | |
| `kuroanime.lol` (old domain) | 522 (origin down, 2 tries) | 522 |

Index claims (not verified): soft subs, sub + dub, AniList/MAL list sync, 1080p/720p/480p, "self-hosted but also provides scraper server options".
Search, episodes, servers, segments, ids, library size: **not verified**. Video CDN challenged: unknown; the only subdomain found is.
Kind: unknown ("mixed" per the index).

| library | reliability | subtitles | dub | ease | novelty | overall |
|---|---|---|---|---|---|---|
| 5 | 2 | 5 | 5 | 1 | 3 | 1 |

Library, subtitles, dub and novelty are guesses from the index.

**Recommendation: solver (low priority).** Look again when a solver exists, or if the challenge is turned off. If `cdn.kuroko.cc` is the video host, a relay would need a cleared cookie for every segment, so it would not be worth it.
