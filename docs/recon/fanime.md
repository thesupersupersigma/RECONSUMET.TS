# Fanime (fanime.tv): recon notes (2026-11-30)

**In plain English:** under maintenance: one static "We'll Be Back Soon!" page. The index describes it as a scraper of other sites, and robots.txt asks AI crawlers to stay out.

Measured on tsss-server (Linux, home connection), light check. Nothing behind the front page was reachable or requested.

| check | result |
|---|---|
| home page | 503 "Fanime - Under Maintenance", no challenge, plain tier (index check + 2 tries) |
| robots.txt | names ClaudeBot and other AI crawlers with `Disallow: /` (Cloudflare managed list, `ai-train=no`) |
| upstreams | not verified; index: scraper, "Multiple source options", dub friendly |
| Frieren (154587), One Piece (21) | not verified |

**Recommendation: skip** (down; aggregator; robots.txt disallows us).
