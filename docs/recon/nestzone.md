# NestZone: recon notes (2026-11-30)

**In plain English:** NestZone closes its whole site to every robot except search engines and chat previews, so we only looked at robots.txt and the front page.

| what | finding |
|---|---|
| alive | yes, front page 200 in 0.4 s (1 load). Cloudflare, no challenge, **plain** tier |
| robots.txt | only Google and link-preview bots (Discord, Twitter, Facebook, Telegram, WhatsApp, Slack) are allowed; **`User-agent: *` → `Disallow: /`**, which covers us |
| ids | AniList ids in the URLs (`/anime/16498`); robots.txt names `/api/anilist`, `/api/graphql`, `/api/episodes/`, `/api/session` |
| Frieren / One Piece | not checked |
| upstreams | **not determined** (index says scraper, soft-sub, several sources) |
| stability | not tested beyond one load |

| library | reliability | subtitles | dub | ease | novelty |
|---|---|---|---|---|---|
| ? | ? | ? | ? | ? | 0 |

**Recommendation: skip** (robots.txt).
