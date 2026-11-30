# aniwave.gr: recon notes (2026-11-30)

**In plain English:** aniwave.gr is a **brand clone** of Aniwave/9anime (unrelated people). It is an Anikoto front end: same old-theme ajax API, same show
database layout, and its only server is an iframe around MegaPlay. It offers nothing KotoPlay/Anikoto does not. Plain requests only; never run its scripts.

## Facts (checked live, `plain` tier)

| | |
|---|---|
| Alive | `aniwave.gr` 200, Cloudflare, no challenge. 3 of 3 (0.63-0.78 s) |
| Other domains | per the index (not visited): 9anime.br, 9anime.org.ua, aniwave.com.se, aniwave.com.es, aniwave.fr, 9aniwatch.to |
| Search | `GET /filter?keyword=<q>` (HTML, `/watch/<slug>`) |
| Show / episodes | `#watch-main[data-id]` on the watch page → `GET /ajax/episode/list/<id>?style=&vrf=` (an **empty `vrf` works**); `<a data-num data-slug data-mal data-timestamp data-sub data-dub data-ids>` |
| Servers | `GET /ajax/server/list?servers=<data-ids>` → `<li data-link-id>` → `GET /ajax/server?get=<link-id>` → `result.url` (`X-Requested-With: XMLHttpRequest`) |
| Ids | **MAL id per episode** (`data-mal`) |
| Library | 282 filter pages (about 30 shows each ≈ 8,000; page size not verified); Frieren 28, One Piece 1180 |
| Audio | sub and dub (Frieren 28 both; One Piece 1180 sub only) |

## Servers

| name | chain | upstream |
|---|---|---|
| HD-1 (the only one, Frieren 28 and One Piece 1180) | `gogoanime.com.by/streaming.php?id=none&ep=<s_id>&server=none&type=sub` → iframe `megaplay.buzz/stream/s-2/<s_id>/sub` + ad scripts | **megaplay** |

The `s_id` is MegaPlay's own (122931 = Frieren 28, also used by aniwatchtv.ro; 233066 = One Piece 1180, also used by animekai.ro). Streams, CDN behaviour, subtitles: see kotoplay.md.
MegaPlay itself was resolved today for Frieren 1 and One Piece 1180 (segment downloaded). No segment was downloaded through aniwave's own chain, since it ends in the same MegaPlay URL.
Frieren S2, Your Name, SPY P2: Frieren S2 seen in search; the others not checked on this site.
Ads: `*.funnedravage.com` on the site, `*.tootersdarwin.com` on the gogoanime.com.by wrapper; reCAPTCHA is loaded (login form only).

## Kind: mirror

Only an iframe of MegaPlay; no own video host.

## Scores

| library | reliability | subtitles | dub | ease | novelty |
|---|---|---|---|---|---|
| 8 | 5 | 8 (MegaPlay's) | 8 | 7 | 0 |

**Recommendation: skip.** Build `megaplay` (kotoplay.md) instead.
