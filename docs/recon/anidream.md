# AniDream: recon notes (2026-11-30)

**In plain English:** AniDream is up, but its robots.txt turns AI crawlers away, so we stopped after robots.txt and the home page. Going by the index alone, it is
Re:Anime with another skin ("same content & server with Re:Anime"), which we already have. Skip.

| what | result |
|---|---|
| `anidream.to` | 200 on a plain request (Cloudflare, no challenge), 1/1 (the index check also saw 200). Formerly Shiroko (index) |
| robots.txt | Cloudflare managed: `*` allowed, **ClaudeBot and anthropic-ai disallowed** |
| Frieren 154587, One Piece 21 | not checked |
| upstream | `reanime`/flixcloud per everythingmoe (tag "re"). **Not verified by us**; the home page names no video host |
| adds | nothing known |

**Recommendation: skip.**
