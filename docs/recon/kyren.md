# Kyren: recon notes (2026-11-30)

**In plain English:** Kyren's robots.txt asks AI crawlers (ClaudeBot and anthropic-ai among them) to stay away, so only robots.txt and the home page
were read (one request each). everythingmoe lists it as a scraper site whose content depends on the sites it scrapes. Skip.

| check | result |
|---|---|
| alive | `kyren.moe` 200, one try (no stability test, on purpose) |
| protection, tier | Cloudflare, no challenge on the home page with plain curl. API and watch pages: not tested |
| robots.txt | disallows ClaudeBot, anthropic-ai, GPTBot and others; `/api/`, `/v1/`, `/player/`, `/watch/` for everyone |
| home page | API host `api.kyren.moe` (not called) |
| Frieren 154587, One Piece 21 | not checked |
| servers, upstreams, dub, subtitles, CDN | not checked (index claim only: scraper, soft and hard subs, English dub, 360p to 1080p) |

**Recommendation: skip** (robots). Nothing seen suggests it has videos of its own.
