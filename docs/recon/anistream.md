# Anistream: light recon (2026-11-30)

**In plain English:** Anistream is a sibling of AnimeX according to everythingmoe. Its robots.txt disallows AI crawlers, so
only the home page was read. AnimeX's own server (Vidcloud) can be used without it. Skip.

| | |
|---|---|
| domain | `anistream.one` (SvelteKit, Cloudflare, no challenge on the home page, `plain` tier) |
| robots.txt | Cloudflare's managed block: `ClaudeBot`, `anthropic-ai`, `Claude-Web`, `GPTBot`… `Disallow: /`. **2 requests in total, then stopped** |
| upstreams | not verified. everythingmoe lists it under AnimeX's other names and also on its own as "Scraper, multiple source options". The home page names no API host: it contains a Supabase address and its own domain only |
| shows | Frieren / One Piece not looked up |
| stability | 1 of 1 (2 of 2 with the source-index check) |

**Recommendation: skip** (robots.txt; expected upstreams are those in `animex.md`).
