# Zanora: light recon (2026-11-30)

**In plain English:** Zanora (formerly Shinora) is up, but its robots.txt disallows AI crawlers, so only its home page was
read. Both directories list it as a site that plays other sites' videos. Skip.

| | |
|---|---|
| domain | `zanora.xyz` (Cloudflare, no challenge on the home page, `plain` tier). Other names per everythingmoe: `zanora.lol`, `shinora.fun`, `aniclover.cc` (not visited) |
| robots.txt | Cloudflare's managed block: `ClaudeBot`, `anthropic-ai`, `Claude-Web`, `GPTBot`… `Disallow: /`. **2 requests in total, then stopped** |
| seen on the home page | shows are addressed by AniList id (`/154587` = Frieren). One Piece not looked up. A Turnstile script is loaded on the page |
| upstreams | not checked. everythingmoe: "Scraper, multiple source options, sometimes broken". The page says it only links to third-party hosts |
| stability | 1 of 1 |

**Recommendation: skip** (robots.txt; a mirror by its own description).
