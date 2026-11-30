# Aniverse: recon notes (2026-11-30)

**In plain English:** Aniverse is an Anikoto front end. Its default server is MegaPlay, and the others are embeds of other people's players. Nothing new; we stopped there.

| check | result |
|---|---|
| alive | `aniverse.sbs` 200, 3 of 3 over the session, plain, Cloudflare without challenge (Vite app) |
| robots.txt | no AI rule; `/api/` and `/watch/` disallowed for everyone, so neither was called (nor was the site's data host) |
| how we know | its JS bundle and `VideoPlayer-*.js`, read as text |
| show data | `aniscrape-data-….onrender.com/anikoto/…` (Anikoto catalogue, by AniList id), AniList |
| Frieren 154587, One Piece 21 | through MegaPlay: both exist there (see [kotoplay.md](kotoplay.md)); not opened here |

| server | embed | upstream |
|---|---|---|
| Mega (default) and the Anikoto names | `megaplay.buzz/stream/mal/<malId>/<ep>/<sub\|dub>` | `megaplay` |
| Cage | `vidnest.fun/animepahe/<anilist>/<ep>/<type>` | vidnest = `kwik` (AnimePahe) |
| Nest | `vidnest.fun/anime/<anilist>/<ep>/<type>` | vidnest = `megaplay` (down, see [anigum.md](anigum.md)) |
| Peach | `peachify.top/embed/anime/<anilist>/<ep>` | peachify, a third-party movie/TV embed. Upstream unknown, not tested |

An adult-themed role-play section exists (age check code); not opened.

**Recommendation: skip** (MegaPlay mirror).
