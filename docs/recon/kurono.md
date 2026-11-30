# Kurono (kurono.nl): recon notes (2026-11-30)

**In plain English:** Kurono is a polished front end for Anikoto (MegaPlay) with backup copies from KickAssAnime, AniZone, AnimeGG, AnimeParadise and AniBD (Mmani),
relayed through its own server. robots.txt keeps bots out of its API and watch pages, so nothing was resolved. Nothing new. Skip.

| what | found |
|---|---|
| protection | none met, `plain` (Next.js), pages 200 in all tries |
| robots.txt | `Disallow: /api/`, `/watch/`, `/account`, `/admin` for **every** agent. We only read show pages, the sitemap and the site's public scripts |
| Frieren 154587 | yes, `/series/frieren`, seasons merged (38 episodes, SUB / DUB). Episode 1 is a `/watch/frieren/<n>?season=` page: not opened |
| One Piece 21 | yes, `/series/one-piece` (page 200) |
| library | 5413 URLs in the sitemap (all page kinds) |
| ids | own slugs, seasons merged: title + season matching needed |
| API (from scripts) | `/api/anikoto-episodes?slug=` (episode list), `/api/stream-resolve?…` (returns `m3u8`, `vtt`, `sourceId`, `intro`), `/api/anime-stream?…`, `/api/anime-file`, `/api/kaa/hls` (relays) |
| upstreams (names in scripts) | `anikoto` = **megaplay**, `/api/kaa/hls` = **kaa**, `anizone`, `animegg`, `paradise` (AnimeParadise by its name, = MegaPlay, see animeparadise.md), `anibd` (= **mmani**, see mmani.md), `legacy-bcdn` (probably vidcloud's `bcdn`; not verified), `legacy`, `avatar-*` |
| notice | a banner says the site received several DMCA takedown requests: may not last |

**Recommendation: skip.**
