# RamenFlix (ramenflix.com): recon notes (2026-11-30)

**In plain English:** a Cloudflare challenge on the front page, a robots.txt that asks AI crawlers to stay out, and according to the index its streams are Anikoto's (MegaPlay), which we already have.

Measured on tsss-server (Linux, home connection), light check. Nothing behind the front page was reachable or requested.

| check | result |
|---|---|
| `https://ramenflix.com/home` | 403 `cf-mitigated: challenge` on plain (index check + 1 try); stopped there, impersonate not tried |
| robots.txt | names ClaudeBot and other AI crawlers with `Disallow: /` (Cloudflare managed list, `ai-train=no`) |
| upstreams | `megaplay` according to the index ("use Anikoto stream"); not verified |
| Frieren (154587), One Piece (21) | not verified |

**Recommendation: skip.** Build on KotoPlay/MegaPlay directly ([kotoplay.md](kotoplay.md)).
