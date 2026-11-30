# StreamX (streamex.sh, streamex.hn): recon notes (2026-11-30)

**In plain English:** the whole site is switched off for maintenance today. The index describes it as a front end for third-party APIs, and it asks AI crawlers to stay away.

Measured on tsss-server (Linux, home connection), light check. Nothing behind the front page was reachable or requested.

| check | result |
|---|---|
| `https://streamex.sh/anime` | redirects to `www.streamex.hn/anime` (index check; not requested again) |
| `https://www.streamex.hn/anime` | 503, the site's own maintenance page: a comment in it says nginx serves it for every request while a switch file exists (index check + 1 try). Not a Cloudflare challenge: it only carries Cloudflare's passive script, which is why the index flagged one |
| robots.txt | names ClaudeBot and other AI crawlers with `Disallow: /` (Cloudflare managed list, `ai-train=no`) |
| upstreams | not verified; index: "use third party api", grouped with Anidoor, AniCine, AniGum ([anigum.md](anigum.md)) and AniKairo; shared code not verified |
| Frieren (154587), One Piece (21) | not verified |

**Recommendation: skip** (down, aggregator, robots.txt disallows us).
