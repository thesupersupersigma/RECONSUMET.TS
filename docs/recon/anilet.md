# anilet: recon notes (2026-11-30)

**In plain English:** anilet's robots.txt asks AI crawlers (ClaudeBot and anthropic-ai among them) to stay away, so only robots.txt and the home page
were read (one request each). everythingmoe lists it as a scraper site whose content depends on the sites it scrapes. Skip.

| check | result |
|---|---|
| alive | `anilet.fi` 200, one try (no stability test, on purpose) |
| protection, tier | Cloudflare, no challenge on the home page with plain curl. API and watch pages: not tested |
| robots.txt | one group for GPTBot, ClaudeBot, Claude-Web, Claude-SearchBot, anthropic-ai…: `Disallow: /`; `/api/` for everyone |
| home page | Next.js, AniList covers; "every series and movie with English subs and dubs" |
| Frieren 154587, One Piece 21 | not checked |
| servers, upstreams, dub, subtitles, CDN | not checked (index claim only: scraper, soft subs, new site) |

**Recommendation: skip** (robots). Nothing seen suggests it has videos of its own.
