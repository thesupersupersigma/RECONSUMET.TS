# AnimeDex: recon notes (2026-11-30)

**In plain English:** AnimeDex is a front end that collects other people's players and scraper APIs. The English part is hosts we already have;
the rest is Hindi sites and two public embed players (VidHawk, TryEmbed) that ask AI crawlers to stay away.

| what | finding |
|---|---|
| alive | yes, 3/3 loads 200 in 0.7-0.8 s. Cloudflare, no challenge, **plain** tier |
| robots.txt | `*`: `Disallow: /api/`, `/auth/`…. No AI bot named. Two API calls made |
| ids | AniList ids in the URL: `/watch/<anilistId>/ep-<n>` (21/ep-1: 200), so matching is exact |
| Frieren / One Piece | the watch pages are client-rendered shells and load for any id. The embeds it builds answer for Frieren 1 (VidNest, VidHawk, TryEmbed and MegaPlay pages 200) |
| default source | `embedded` = iframes built in the page from the AniList id |
| other sources | `GET /api/sources/settings` lists the enabled ones: AnimeGG, Kiwi, Miruro, AnimeX, AllManga, "Pulsar Luna", AniDB, Neko/Luna/Hoshi/Shiro/Tetsu Kitty, Zia Multi, PirateXPlay, HindiAnime, Toonworld. Loaded by `POST /api/stream/{anidap,anikoto,animelok,anivexa,kuhi,luna,mfapi,miruro,…}`. One try (`luna`, HindiAnime, Frieren): 404 "Not found" |

| server | upstream | how we know |
|---|---|---|
| MegaPlay | **megaplay** | `megaplay.buzz/stream/ani/<id>/<ep>/<sub\|dub>` |
| VidNest | **echovideo** (aniwaves) + **megaplay** + "Anitaku" | its player code: servers `aniwave` (Referer `play.echovideo.ru`), `megaplay`, `anitaku`, behind `promox.vidnest.fun` and Worker proxies |
| VidNest Pahe | **animepahe** | the URL (`vidnest.fun/animepahe/…`) |
| VidHawk Flow / Zuri | another VidHawk server (Kaze) is **zoko** (proved in aniclipse.md); Flow and Zuri not resolved | robots.txt of vidhawk.buzz disallows ClaudeBot and others: one page load, stopped |
| TryEmbed | unknown (servers tango, astra, beta, sane, sora; `sora` is the name AnimeX uses for **kaa**) | robots.txt disallows ClaudeBot: one page load, stopped. The page also blocks direct opening and dev tools |
| Miruro / AnimeX / AnimeGG / Kiwi / AllManga / AniDB | miruro, vidcloud + megaplay + kaa, animegg, animepahe, allanime, anidb-app | names only |
| Animelok, HindiAnime, PirateXPlay, Toonworld | Hindi/Indian dub sites (`as-cdn21.top`) | names only; foreign-language, not our target |

**Stability:** pages fine; streams not downloaded (everything English is a known upstream or asks us not to crawl).

| library | reliability | subtitles | dub | ease | novelty |
|---|---|---|---|---|---|
| 6 | 4 | 5 | 5 | 4 | 1 |

**Recommendation: skip.** Hint only: its Hindi sources, if Hindi dubs are ever wanted (kaa already has some).
