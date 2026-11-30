# YumeZone: recon notes (2026-11-30)

**In plain English:** alive, but its robots.txt tells AI crawlers to stay out, so only two requests were made and the servers are unknown. Skip.

| | |
|---|---|
| domain | `yumezone.live`, Cloudflare, no challenge, plain 200 (1 try each: robots.txt, home page) |
| robots.txt | Cloudflare managed block: ClaudeBot, GPTBot, anthropic-ai, Claude-Web … `Disallow: /`; `Content-Signal: ai-train=no, use=reference`; `/watch/`, `/api/` disallowed for all |
| what it is | anime, manga and torrent listings on AniList data, watch parties. everythingmoe: "content depends on the websites it scrapes" |
| upstreams, Frieren 154587, One Piece 21, stability | not checked |

**Recommendation: skip.** Overall 1.
