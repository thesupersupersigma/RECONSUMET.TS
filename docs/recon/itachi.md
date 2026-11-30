# Itachi: recon notes (2026-11-30)

**In plain English:** alive, but its robots.txt tells AI crawlers to stay out, so only two requests were made and the servers are unknown. Skip.

| | |
|---|---|
| domain | `itachi.tv` (Next.js), Cloudflare, no challenge, plain 200 (1 try each: robots.txt, home page). everythingmoe lists `anilink.cc` with it: not visited |
| robots.txt | Cloudflare managed block: ClaudeBot, GPTBot, anthropic-ai, Claude-Web … `Disallow: /`; `/api/` disallowed for all |
| Frieren 154587 / One Piece 21 | pages linked from home by AniList id (`/anime/154587/…`, `/anime/21/one-piece`); episodes not checked |
| upstreams, stability | not checked; the home page names none. everythingmoe: scraper, "content depends on the websites it scrapes" |

**Recommendation: skip.** Overall 1.
