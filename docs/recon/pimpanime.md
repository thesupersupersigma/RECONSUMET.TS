# PimpAnime (pimpanime.nl): recon notes (2026-11-30)

**In plain English:** every page we asked for answers a Cloudflare challenge, also with a browser fingerprint. The index calls it a scraper with several third-party sources, and its robots.txt asks us to stay off the API a source would need.

Measured on tsss-server (Linux, home connection), light check. Nothing behind the front page was reachable or requested.

| check | result |
|---|---|
| home page | 403 Cloudflare challenge on `plain` and on `impersonate` (1 try each, plus the index check). We stopped there |
| robots.txt | 200. ClaudeBot may read `/` and `/anime/`, but `/api/`, `/admin.php`, `/storage/`, `/dev/` are disallowed, crawl delay 5 s |
| upstreams | not verified; the index tags it "mult" (several sites) |
| Frieren (154587), One Piece (21) | not verified |

**Recommendation: skip.** The solver might open the page, but the API is disallowed to us and the streams are other sites'.
