# animetsu.site: recon notes (2026-11-30)

**In plain English:** a new scraper using the name of the old Animetsu (everythingmoe: "unrelated with original Animetsu", "bad ads"). Its robots.txt asks AI
crawlers, ours included, to stay away, so we only looked at robots.txt and the front page.

| what | finding |
|---|---|
| alive | yes, front page 200 in 0.4 s (1 load). Cloudflare, no challenge, **plain** tier |
| robots.txt | `Allow: /` for `*`, but **`Disallow: /` for ClaudeBot, anthropic-ai, GPTBot, CCBot, Google-Extended…** |
| what the page names | metadata from AniList, TMDB, ani.zip; its own `api.animetsu.site/proxy` (streams pass through it) |
| Frieren / One Piece | not checked |
| upstreams | **not determined** (index says scraper, soft-sub, several sources) |
| stability | not tested beyond one load |

| library | reliability | subtitles | dub | ease | novelty |
|---|---|---|---|---|---|
| ? | ? | ? | ? | ? | 0 |

**Recommendation: skip** (robots.txt).
