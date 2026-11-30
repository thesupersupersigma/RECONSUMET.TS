# aniwatchtv.ro / megaplay.su: recon notes (2026-11-30)

**In plain English:** aniwatchtv.ro (aniwatchtv.com.ro redirects to it) is a **brand clone** of Aniwatch: a WordPress site that lists other people's embeds (Zokoanime,
MegaPlay, Vidmoly). Its one own thing, `megaplay.su`, is a tiny store of hard-subbed 480p files for some recent episodes, found only through
the site's episode list. It plays without any header, but it has no dub, no ids and one low quality. **Not worth building.** Plain requests only; never run its scripts.
`megaplay.su` has nothing to do with MegaPlay (`megaplay.buzz`).

## Domains

`aniwatchtv.com.ro` 301 → `aniwatchtv.ro` (200, Cloudflare, no challenge). `megaplay.su` root = an admin login page (not touched). `kisskh.megaplay.su` = a KissKH player.
Sister clones per the index (not visited): gogoanime.by, kissanime.ba, hianimetv.su, miruro.su, aniwatch.su …

## Endpoints (all `plain`, no headers)

| what | request | notes |
|---|---|---|
| search | `GET /wp-json/v1/otakuthemes/search/suggestions?keyword=<q>` | JSON with HTML, `/anime/<slug>/` |
| episodes | `GET /wp-json/v1/otakuthemes/episode/list/<animePostId>` | HTML items `data-number`, `data-id` (One Piece: 1180, 1.3 MB). The post id is `data-anime-id` on an episode page |
| servers | `GET /wp-json/v1/otakuthemes/episode/servers?episodeId=<episodePostId>` | HTML; `data-type`, `data-server-name`, `data-hash` = **base64 of the embed URL** |

Ids: no AniList/MAL id on the pages, but some embed URLs contain the MAL id (`…/stream/mal/21/1100/sub`). Split cours are separate (SPY P2).

## Servers seen

| name | embed | upstream |
|---|---|---|
| Fast Player / HD | `zokoanime.video/stream/mal/<mal>/<ep>/<type>` | zoko (see hianimes.md) |
| HD-1, HD-2, Vidstream-1/2 | `megaplay.buzz/stream/s-2/<id>` or `/stream/mal/…` | megaplay (see kotoplay.md) |
| VidPlay(-1) | `vidtube.site/stream/…` | megaplay |
| Vid Play | `gogoanime.me.uk/newplayer.php?mal_id=…` → iframe `megaplay.buzz` + ad tag | megaplay |
| HD / HD-2 | `vidmoly.org/embed-…html` | vidmoly (shared host, not verified) |
| HD-1 | `kisskh.megaplay.su/kisskh/<id>` → JSON payload → `/vid/<opaque>` playlist (200) | kisskh (segments not checked) |
| **Fast Player / HD-1 / HD-2** | `megaplay.su/embed.php?sid=<id>` | **megaplay-su** (own) |

Servers differ per episode: Frieren S2 / Your Name / SPY P2 have no megaplay.su; One Piece 1180, Black Clover S2 1 and Apothecary Diaries S3 1 do (sub only).

### megaplay.su

`GET https://megaplay.su/embed.php?sid=<id>` → HTML with `file: "https://megaplay.su/uploads/hls/<id>/index.m3u8?v=<unix>"`, `tracks: []`. Media playlist, relative
`segment_NNNNN.ts`, 6 s, single quality. Plain MPEG-TS, **0 bytes prefix**, no key. ffprobe: Black Clover S2 1 and One Piece 1180 = h264 854x480 + aac. **Hard-subbed English**
(frame checked). Uploads dated 2026-10-03 (Black Clover). Probe: playlist and segment 200 for bare/ours/source on plain and impersonate, **no CORS header at all**, so a browser
needs a relay anyway. IDs cannot be guessed from a MAL id.

## Library

Sitemap: ~2,050 shows (1001 + 1000 + 45 URLs). Newest shows only for megaplay.su (count not verified).

## Ads, limits, stability

Ad/analytics scripts, comments, login forms (unused). No limit met. Site 3 of 3 (0.6-0.75 s), megaplay.su playlist 3 of 3 (0.6-0.75 s).

## Kind

Site: mirror. `megaplay.su`: host (own upload folder, own encode).

## Scores

| library | reliability | subtitles | dub | ease | novelty |
|---|---|---|---|---|---|
| 5 | 6 | 1 | 1 (own host) | 5 | 2 |

**Recommendation: skip.** Everything useful on it is `zoko` + `megaplay`; its own host adds a hard-subbed 480p copy of a few recent episodes.
