# JustAnime: recon notes (2026-11-30)

**In plain English:** JustAnime is up, but its robots.txt (written by the site, not only Cloudflare's default) turns AI crawlers away, so we stopped after robots.txt and the home page.
The index calls it a multi-source scraper. Skip.

| what | result |
|---|---|
| `justanime.to` (`www.` redirects to it) | 200 on a plain request (Cloudflare, no challenge), 1/1 (the index check also saw 200). `justanime.fun`, `justanime.site` not visited |
| robots.txt | **ClaudeBot, anthropic-ai and ~25 others: `Disallow: /`**; `*`: search, settings, `/read/` disallowed |
| Frieren 154587, One Piece 21 | not checked |
| upstream | unknown; the home page names no video host. Index: soft and hard sub, several sources, "content depends on the websites it scrapes" |
| adds | nothing known |

**Recommendation: skip.**
