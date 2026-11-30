# Kaido (kaido.to): recon notes (2026-11-30)

**In plain English:** down: Cloudflare cannot reach the server behind it. It reuses the name of the old Kaido (a Zoro/HiAnime-family brand), so even when up it should be treated as a brand clone.

Measured on tsss-server (Linux, home connection), light check. Nothing behind the front page was reachable or requested.

| check | result |
|---|---|
| home page, `/robots.txt` | 522 "Connection timed out" on plain (3 tries over a few minutes), timeout in the index check. No challenge, no browser used |
| upstreams | not verified |
| Frieren (154587), One Piece (21) | not verified |

**Recommendation: skip** (dead, brand clone).
