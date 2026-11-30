# AnimeWorld (watchanimeworld.one): recon notes (2026-11-30)

**In plain English:** Cloudflare refuses us outright (a block page, not a puzzle) and robots.txt asks AI crawlers to stay out. The index describes a very small library whose default audio is not English.

Measured on tsss-server (Linux, home connection), light check. Nothing behind the front page was reachable or requested.

| check | result |
|---|---|
| home page | 403 "Sorry, you have been blocked" on plain (index check + 1 try); stopped there, impersonate not tried |
| robots.txt | names ClaudeBot and other AI crawlers with `Disallow: /` (Cloudflare managed list, `ai-train=no`) |
| upstreams | not verified; nothing in the index says which video host it uses |
| other names | the index lists `theanimeworld.in`, `anime-world.to/.co/.cc/.app`, `watchanimeworld.in` and several similar Indian sites: no page requested |
| Frieren (154587), One Piece (21) | not verified |

**Recommendation: skip.**
