# AniLast: recon notes (2026-11-30)

**In plain English:** AniLast is a scraper of scrapers. The list of servers in its own code is a list of sites we already have or have already looked at. `anilast.xyz` tells AI crawlers to stay out. Nothing to build.

| | |
|---|---|
| domains | `anilast.xyz` and `last1234.fun`: the same page byte for byte (same build). Plain 200, Cloudflare, no challenge |
| robots.txt | `anilast.xyz`: Cloudflare block for ClaudeBot, Claude-User, GPTBot and others (then the owner's own lines allowing them: contradictory). Treated as a no: 2 requests only. `last1234.fun`: AI crawlers explicitly welcome, everything else disallowed; its page and 4 script files were read there |
| API | `/anime/stream/<id>/<ep>`, `/anime/providers` … are sent inside an encrypted `POST /api/gate`: not called |
| Frieren 154587 / One Piece 21 | not verified (API not called) |

Servers (names in `providerLabels` of its script):

| group | names |
|---|---|
| have | `miruro`, `anikoto`, `megaplay`, `aniwaves`, `animegg`, `animeheaven`, `animeonsen`, `anipm`, `reanime`, `anizone`, `kaa`, `animenosub` |
| looked at already | `anichan`, `animedunya`, `2dhive`, `senshi`, `mkissa` |
| other languages | `anilibria` (Russian), `asyaanime` (Turkish) |

Runs a pop-under script (`abscloud.org`). Stability: 200 on 2 tries (`last1234.fun`).

**Recommendation: skip** (no new English upstream, encrypted gateway, robots). Overall 1. The server list is from code only, no stream was opened.
