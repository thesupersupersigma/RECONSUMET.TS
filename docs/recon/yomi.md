# Yomi: recon notes (2026-11-30)

**In plain English:** Yomi's robots.txt asks AI crawlers (ClaudeBot and anthropic-ai among them) to stay away, so only robots.txt and the home page
were read (one request each). everythingmoe lists it as a scraper site whose content depends on the sites it scrapes. Skip.

| check | result |
|---|---|
| alive | `yomi.to` 200, one try (no stability test, on purpose) |
| protection, tier | Cloudflare, no challenge on the home page with plain curl. API and watch pages: not tested |
| robots.txt | disallows ClaudeBot, anthropic-ai, GPTBot and others; `/api/` and `/watch/` for everyone, crawl delay 10 |
| home page | Next.js; loads `challenges.cloudflare.com` (Turnstile is used somewhere, probably login) |
| Frieren 154587, One Piece 21 | not checked |
| servers, upstreams, dub, subtitles, CDN | not checked (index claim only: scraper, "rely on third party embed", soft subs; grouped with ~20 similar sites by different people) |

**Recommendation: skip** (robots). Nothing seen suggests it has videos of its own.
