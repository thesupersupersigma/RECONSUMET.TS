# Kaori: recon notes (2026-11-30)

**In plain English:** alive, but its robots.txt tells AI crawlers to stay out, so only two requests were made. The home page already shows that it uses MegaPlay. Skip.

| | |
|---|---|
| domain | `kaorii.app` (Next.js), Cloudflare, no challenge, plain 200 (1 try each: robots.txt, home page) |
| robots.txt | Cloudflare managed block: ClaudeBot, GPTBot, anthropic-ai, Claude-Web … `Disallow: /`; `/watch/`, `/details/`, `/api/` disallowed for all |
| Frieren 154587 / One Piece 21 | One Piece linked from home (`/details/21`); Frieren and episodes not checked |
| upstreams | the page preconnects to `vidtube.site` and `vidwish.live` (**`megaplay`** family), `mt.nekostream.site` (same domain as the AnimePahe/kwik mapper AniXo uses), `player.kaorii.app`, `anichi.to.hianimez.app` (brand name, not visited). From the page's hints only, no episode opened |
| stability | not checked |

**Recommendation: skip** (MegaPlay). Overall 1.
