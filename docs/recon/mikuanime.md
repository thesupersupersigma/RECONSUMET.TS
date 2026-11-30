# MikuAnime: recon notes (2026-11-30)

**In plain English:** MikuAnime has no video of its own. Its watch page is an iframe pointed at other people's embed players by MAL/AniList id, and the
default ones are MegaPlay, which we already have. The other embeds are dead, unreachable or ask AI crawlers to stay out.

| what | finding |
|---|---|
| alive | yes: `www.mikuanime.site` 200 on 3 of 3 tries (0.3 s), `plain` tier, no Cloudflare challenge. Static app on Vercel; code at `/assets/WatchPage-*.js` (read as text) |
| robots.txt | no AI rules, but `/api` and `/watch` are disallowed for everyone: not requested |
| ids | `/watch/<MAL id>/<ep>`; the embed URL is built in the browser from MAL/AniList id |
| dub | `sub`/`dub` is just a path part of the embed URL |

## Servers (URL templates in the watch page)

| label | embed | upstream | result |
|---|---|---|---|
| Anixo (default) | `anixo.buzz/embed/ani/<anilist>/<ep>?player=custom&server=3[&track=dub]` | **`megaplay`** | 200 for Frieren 154587 ep 1 sub and One Piece 21 ep 1 dub. Its own page data says it is a "scraper relay for megaplay.buzz and anikototv"; `0neko.md` reached the same verdict. Streams not resolved here |
| MegaPlay | `megaplay.buzz/stream/mal/<mal>/<ep>/<sub\|dub>` | **`megaplay`** | already have |
| Anikoto | `megaplay.buzz/stream/ani/<anilist>/<ep>/<sub\|dub>` | **`megaplay`** | already have |
| AnimePlay | `animeplay.cfd/stream/mal/…` | - | **dead**: redirects to the web host's "account suspended" page (2 of 2) |
| Videasy | `player.videasy.net/anime/<anilist>/<ep>` | unknown (general film/TV player) | 301 to `player.videasy.to`, which does not resolve from here |
| FilmU | `embed.filmu.in/embed/anime/…` | unknown | robots.txt disallows ClaudeBot, anthropic-ai and Claude-Web: not opened |
| TryEmbed | `tryembed.us.cc/embed/anime/…` | `tryembed` | the same robots.txt rule: not opened (flaky 200/410 in `animotvslash.md`) |

Only oddity: Anixo lists extra English subtitle tracks for Frieren 1 ("keenoe", "CR - Rapta", "Dubs-Empire", "NF", "Sokudo") and One Piece 1 dub ("English CC", "SubSource").
Where those files come from was not checked; the links are opaque tokens. Subtitles only, no new video.

**Recommendation: skip.** MegaPlay behind an iframe.
