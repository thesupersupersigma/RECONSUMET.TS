# Kazora (kazora.cc): recon notes (2026-11-30)

**In plain English:** down: the server behind Cloudflare refuses connections, so there is nothing to look at.

Measured on tsss-server (Linux, home connection), light check. Nothing behind the front page was reachable or requested.

| check | result |
|---|---|
| home page, `/robots.txt` | 521 "web server is down" (index check + 4 tries over a few minutes), no challenge, empty body |
| upstreams | not verified; the index says 1080p/720p/360p, sub and dub, list sync |
| Frieren (154587), One Piece (21) | not verified |

**Recommendation: skip** (down).
