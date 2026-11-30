# Nekomiru: light recon (2026-11-30)

**In plain English:** Nekomiru is another "learn Japanese with anime" site. Its player uses three sites we already have:
Anikoto (MegaPlay), AniZone and Re:Anime. Skip.

| | |
|---|---|
| domain | `nekomiru.com` (Next.js, Cloudflare, no challenge, `plain` tier) |
| robots.txt | open for pages; **`/api/` is disallowed for everyone, so no API call was made** (pages and scripts only, read as text) |
| shows | addressed by AniList id: `/anime/154587`, `/anime/21` both exist and link episodes (`/watch/<id>/<n>`). Streams not opened |
| providers | the player's active list is `["anikoto", "anizone", "reanime"]`, with `megaplay.buzz` as default Referer. A longer list, used only for server labels, names animegg, kickassanime, senshi, mkissa, animenosub, anidbapp, 2dhive, anibd, anineko, animedunya, animeonsen, anipm, aniwaves |
| upstreams | megaplay, anizone, reanime/flixcloud (from code). Videos go through its own `/api/proxy`, which robots.txt disallows |
| stability | pages 200 in every try |

**Recommendation: skip.** (`anibd` = mmani, see `mmani.md`.)
