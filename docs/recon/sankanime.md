# Sankanime: recon notes (2026-11-30)

**In plain English:** Sankanime is an Indonesian site (anime, comics, novels). Its home page asks people not to scrape it and to use its official API instead,
and that API's site answers a Cloudflare challenge. So we stopped. It is mainly Indonesian-subtitled, so it would add little for us anyway.

| check | result |
|---|---|
| alive | `sankanime.web.id` 200, 3 of 3 over the session, plain, Cloudflare without challenge. Express + Vite app |
| robots.txt | allows everyone except account and admin paths; no AI rule |
| notice in the page | "please do not steal our work … use our official API instead of scraping our site" (`www.sankavollerei.web.id`) |
| official API site | `www.sankavollerei.web.id/` → **403 Cloudflare challenge** ("Just a moment…") on plain. Not retried, no solver. Its `robots.txt` is 200 and allows `/anime/` |
| Frieren 154587, One Piece 21 | not checked |
| servers, upstreams, CDN | not checked. Two public JS files read as text: no streaming host name in them (a `link.sankanime.web.id` helper exists) |
| language | Indonesian, the page claims some English subtitles; no dub seen |

**Recommendation: skip.** (An official documented API would be the polite way in, but it is behind a challenge.)
