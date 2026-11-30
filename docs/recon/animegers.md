# Animegers: light recon (2026-11-30)

**In plain English:** Animegers is a copy of the Anikoto site: same show slugs, same server buttons, same MegaPlay files.
It adds nothing, and its server endpoint is shaky. Skip.

| | |
|---|---|
| domain | `animegers.com` (PHP, Cloudflare, no challenge), `plain` tier. robots.txt allows everything |
| endpoints | `GET /search?keyword=` (HTML), `/details/<slug>`, `/src/ajax/episodes.php?slug=<slug>`, `/src/ajax/play-watch.php?episodePath=<slug>%2Fep-<n>` → `servers[]`, `sources[]` |
| shows | Frieren (`frieren-beyond-journey-s-end-c6fbj`, sub + dub), One Piece (`one-piece-odmau`, up to 1180). Anikoto's slugs. A MAL id is in the reply (`dataMal`), no AniList id |
| servers | HD-1, Vidstream-2, Vidstream-1, VidPlay: exactly Anikoto's old-theme list, with Anikoto's `dataIds` and link ids |
| upstream | **`megaplay`** (from names and ids; streams not resolved). Thumbnails come from `cdn.anipixcdn.co`, with the hash MegaPlay uses for the same show |
| stability | pages 200 in every try; `play-watch.php` 3 × 200 and 4 × 502 (1 to 2.6 s) in about 10 minutes |

**Recommendation: skip** (covered by kotoplay/megaplay).
