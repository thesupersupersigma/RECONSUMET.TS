# Miruro — notes (2026-11-30)

**In plain English:** Miruro has a clean JSON API that knows AniList ids. One call per episode lists every server of
every provider with playlists, headers, subtitles and intro/outro times. This source returns only Miruro's own storage,
which the API calls "icarus": four servers with the same files, 1080p, soft subtitles in up to 29 languages, dubs.
About half of those files are copies of MegaPlay's, stored by Miruro itself. The other providers in the same answer
(KickAssAnime, Anikoto/MegaPlay, AniWaves…) are left out: they are other sites' streams.

Full recon, with the providers left out here: `docs/recon/miruro.md`.

## API (`https://www.miruro.cx/api`, plain tier)

| what | request | notes |
|---|---|---|
| AniList id | `GET /v1/anime?anilist_id_in=<id>&limit=100` | exact; `limit` must be 100 |
| search | `GET /v1/anime?q=<q>&limit=15` | every result carries its AniList id and `is_adult` |
| show | `GET /v1/anime/<id>` | id = 32 characters `[A-Za-z0-9_-]` |
| episodes | `GET /v1/anime/<id>/episodes?limit=10000` | one list, one entry per AniList id, numbered from 1 |
| streams | `GET /v1/anime/<id>/episodes/<n>/play` | `tracks[]`: `ssub` (soft sub), `sub` (hardsub), `dub` |

- Every API request needs **`Sec-Fetch-Site: same-origin`** (403 without). Unknown parameters or limits: 400.
- Bodies: XOR every byte with `miruro/catalog` (repeating), gunzip, JSON. Errors are plain JSON or a 502 HTML page.
  502 on `play` = no provider has the episode.
- `episode_counts.raw` = aired episodes. The list also has unaired episodes and specials numbered from 20001; `play` of a
  special answers 502, of episode 0 404. So we list `episode_number <= raw`.
  `episode_counts.sub` / `dub` can't be trusted: Mirai Nikki: Redial says null for both and has both. So `Episode.sub`
  and `dub` stay undefined.
- Catalog entries are AniList-wide, also without any video. Entries with `raw` null (nothing aired) and adult entries
  are not returned. An entry can still have no icarus files: then `getStreams` throws.

Our ids: show = the site's id, episode = `<show id>/<n>`.

## Video and subtitles

- Four edges of the same files per track: two random `<x>.<y>.top` hosts (Cloudflare) and `vault-6` / `vault-7.keeply.top`
  (no Cloudflare, IPv4 only). `Icarus`, `Cloudflare`, `Vault 6`, `Vault 7`, and the same with "(hardsub)".
- Everything needs `Origin: https://ultracloud.cc`, 403 without. CORS allows only that origin, so a relay is needed.
- Segments are plain MPEG-TS named `.jpg`, no prefix. Some hardsub playlists are AES-128 (key on the same host,
  same header).
- Masters are muxed or have an audio group (`LANGUAGE="ja"`, `"en"`, …); we read one master per track to set `audioLang`.
- Subtitle files are `/a/<hash>.jpeg`; `format` always says `vtt`. **The first hex digit of the name is the real type**:
  3 = ASS, 4 = VTT, 5 = SRT (checked on every sample). `language` is sloppy, so the code comes from the label.
  Every edge serves every subtitle, so each server's subtitles point at its own host.

## Warnings

- URLs are random per `play` call; an old one still worked after 15 minutes, real expiry unknown.
- Not bound to the IP: a playlist resolved over IPv4 plays over IPv6 and the other way round.
- Hardsub and soft sub are different files. Intro/outro times are often missing on the hardsub.
- Airing shows can have only a hardsub, only a soft sub, or neither until hours later.
