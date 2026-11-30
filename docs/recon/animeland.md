# AnimeLand (w4.animeland.tv): recon notes (2026-11-30)

**In plain English:** the site is gone for now: every name of it serves a 349-byte "Coming Soon" page. There is no catalog left to look at.

Measured on tsss-server (Linux, home connection), light check. Nothing behind the front page was reachable or requested.

| check | result |
|---|---|
| `https://w4.animeland.tv/` | 503 "Coming Soon", no challenge, plain tier (index check + 4 tries) |
| `animeland.tv`, `www.animeland.tv` | 503 (HEAD request, 1 try each) |
| `/robots.txt` | 301, not followed; not read |
| upstreams | none to see |
| Frieren (154587), One Piece (21) | not verified |

**Recommendation: skip.** Look again in a few months (the index lists English dubs).
