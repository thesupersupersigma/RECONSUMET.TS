# 9ime: recon notes (2026-11-30)

**In plain English:** 9ime (a brand-like name, plain requests only) collects other scrapers: MegaPlay, AnimeX's servers, AniGato and AnimeGG. Its main player is WhyWorry, a partner embed that
wants a ticket from the site. We have or skipped everything it carries.

| | |
|---|---|
| domain | `9ime.live`, Cloudflare, no challenge, plain 200 (2 tries). robots.txt: no AI crawler named, `/api/` disallowed for all; 14 API requests made to identify the servers |
| pages | `/anime/<slug>`, `/watch/<slug>?ep=1&type=sub` (`sousou-no-frieren`, `one-piece` with 1180 episodes) |
| servers API | `/api/watch/{eren,yami,yuta,zoro,embed,levi,papa,garp}?slug=&ep=&type=` → `{ok, sources[], subtitleTracks[]}` |
| Frieren 154587 / One Piece 21 | yes / yes |

| server | Frieren 1 | One Piece 1180 | upstream |
|---|---|---|---|
| WhyWorry (default) `whyworry.site/v7/embed/anime/<anilist>/<ep>` | player page 200 | not tried | page preconnects to `p16/p19-ad-site-sign-sg.tiktokcdn.com`, the CDN of `megaplay` HD-1. Streams need a ticket the site issues per viewer: **stopped there**, upstream not verified |
| eren | 200 | 200 | `megavid` (`s-90.megavid.se`) and, on One Piece, `megaplay` |
| yuta | 200 | not tried | `megaplay` ("yuki", `fetch.nexabloom.top`) |
| zoro | 200 | 200 | `megaplay` (`fetch.nexabloom.top`, `0arx3.crystaldrift.world`) |
| yami | 200 | 200 | anigato.lol relay (see [anigato.md](anigato.md)) |
| embed (gojo) | 200, mp4 | 502 | `animegg` |
| levi, papa (Hindi) | 404 | 404 | nothing found |
| garp | 503 "server disabled" | not tried | |

Upstreams identified by API hostnames; nothing downloaded.

**Recommendation: skip.** Overall 2. Not verified: servers "goku" and "nami" (delivered in the page, names seen in the code only), the Hindi server's upstream.
