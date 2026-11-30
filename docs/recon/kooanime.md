# KooAnime (kooanime.lol): recon notes (2026-11-30)

**In plain English:** the server behind the domain does not answer. According to the index it plays Re:Anime's streams, which we read directly.

Measured on tsss-server (Linux, home connection), light check. Nothing behind the front page was reachable or requested.

| check | result |
|---|---|
| `/home`, `/`, `/robots.txt` | timeouts after 15-30 s on plain (4 tries) and impersonate (1 try); 502 once, and 502 in the index check. Cloudflare in front, no challenge seen |
| upstreams | `reanime` / FlixCloud according to the index ("use Re:Anime stream"); not verified |
| sister names | index: `anirex.to`, `flixneox.ch` ("made by different people", same stream). Only their robots.txt was fetched (200) |
| Frieren (154587), One Piece (21) | not verified |

**Recommendation: skip** (down, and a Re:Anime mirror).
