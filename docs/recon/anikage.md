# AniKage (formerly AniPlay, AniCore): recon notes (2026-11-30)

**In plain English:** AniKage is up, but its robots.txt turns AI crawlers away (and everyone away from its API), so we stopped after robots.txt and the home page. The index calls
it a scraper with several sources, "content depends on the websites it scrapes". Skip.

| what | result |
|---|---|
| `anikage.cc` | 200 on a plain request (Cloudflare, no challenge), 1/1 (the index check also saw 200). `anicore.tv` (old name) not visited |
| robots.txt | Cloudflare managed: **ClaudeBot and anthropic-ai disallowed**; `*`: `Disallow: /api/` |
| Frieren 154587, One Piece 21 | not checked |
| upstream | unknown. The home page names no video host; index tag "mult" (several scraped sources) |
| adds | nothing known |

**Recommendation: skip.**
