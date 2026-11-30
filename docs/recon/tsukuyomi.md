# Tsukuyomi: recon notes (2026-11-30)

**In plain English:** the site is up, but its robots.txt tells AI crawlers to stay away, so we read robots.txt and the home page and stopped. The home page
itself names the sites it connects to, and they are ones we already have or have on the undecided list.

| what | finding |
|---|---|
| alive | yes: robots.txt and home page 200 on the `plain` tier (one request each). Cloudflare, no challenge |
| robots.txt | `Disallow: /` for ClaudeBot, anthropic-ai and Claude-Web; `/api/`, `/admin`, `/staff` and `/__hp/` disallowed for everyone |
| what it is | React single-page app ("Tsukuyomi Animes") with AniList data and its own player host `player.tsukuyomi.tv` |
| upstreams (from the page's preconnect / dns-prefetch tags only) | `megaplay.buzz`, `anikoto.cz`, `anikotoapi.site` → **`megaplay`**; `allanime.day` → **`allanime`** (undecided list); `anikai.cc` and `anixplay.buzz`: not identified |
| Frieren 154587 / One Piece 21 | not tested (would need the disallowed `/api/`) |
| stability | not measured |

**Recommendation: skip** (robots.txt; what it names is MegaPlay and AllAnime).
