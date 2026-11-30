# Anime Nexus: recon notes (2026-11-30)

**In plain English:** Anime Nexus has the best metadata of this batch (open API, AniList and MAL ids, per-episode list of audio and
subtitle languages) and encodes its own videos. But the video itself is behind a bot check: to get a playlist you need a
Cloudflare Turnstile or "alternative verification" pass, a browser fingerprint, a viewer cookie and a live websocket that
hands out tokens per playlist and per segment. That is an access check we don't get around, so streams are out of reach for
every tier we have. We stopped there.

## Domains

| domain | status |
|---|---|
| `anime.nexus` | 200, Cloudflare, no challenge on pages (5+ tries over 20 minutes) |
| `animenexus.com` | 301 → `anime.nexus` |
| `animenexus.tv` | no connection |
| `api.anime.nexus` | JSON API, `plain` ok with `Origin: https://anime.nexus` (catalogue only). Two calls made with bare curl got an HTML page instead of JSON (not investigated) |
| `anime.delivery`, `assets.anime.nexus` | image CDN (posters); `/` 403 |
| `prd-socket.anime.nexus` | video websocket, from the player's strings; not contacted |

## Catalogue API (works, `plain`, header `Origin: https://anime.nexus`)

| what | request | notes |
|---|---|---|
| search | `GET https://api.anime.nexus/api/anime/shows?search=<q>&page=1&perPage=24` | `{ data: [{ id (uuid), slug, name, name_alt, type, status, episode_count, release_date }], meta }` |
| library | same with `hasVideos=true` | `meta.total` |
| show | `GET /api/anime/details?id=<uuid>` | has **`anilist_id`** and **`mal_id`** (Frieren: 154587 / 52991) |
| episodes | `GET /api/anime/details/episodes?id=<uuid>&page=1&perPage=100` | newest first; `number`, `video_meta: { audio_languages, subtitle_languages, qualities, status }`, filler/recap flags |
| latest | `GET /api/anime/latest` | |

- **Library:** 24 039 entries, but only **2 144** with `hasVideos=true`.
- Test shows: Frieren (28), Frieren S2 (10), Your Name, SPY x FAMILY Part 2 (13, own entry) all listed; One Piece has 479 of 1180 episodes (Japanese only on the newest).
- Frieren ep 28 per the API: audio `jpn` + `eng`, soft subtitles in 9 languages + "English Signs", 480/720/1080. (Not verified by playing.)
- The player ships a WASM AV1 decoder, so at least part of the video is AV1 (not verified).

## Streams (blocked)

- `GET /api/anime/details/episode/stream?id=<episode uuid>`: **403, Cloudflare firewall page** ("Attention Required!"), in both
  `plain` and `impersonate`, 3 tries. The rest of the API answers 200 on the same connection, so this path is guarded on its own.
- The player file is obfuscated. Its string table was read as text (nothing was run) and shows what a real browser does:
  `X-Fingerprint` / `X-Client-Fingerprint` / `X-Challenge` headers, a viewer cookie (`VIEWER_COOKIE_REQUIRED`), `/api/auth/ws-token`
  with a Turnstile token (`TURNSTILE_REQUIRED`) or a fallback check that looks at pointer behaviour and automation signals, a
  websocket session ("attestation"), then **manifest tokens and segment tokens** from that socket.
- So both the site's stream API **and** the video delivery are gated. We never learned a video host name; whether the CDN alone would answer is **unknown**.
- A one-off challenge solver would not be enough: the socket has to stay attested for every segment.

No segment could be downloaded. KIND by evidence: **host**, not proven (own ids, own `video_meta` per file, own socket/token system; the index also says self-hosted).

## Scores (0-10)

| library | reliability | subtitles | dub | ease | novelty | overall |
|---|---|---|---|---|---|---|
| 6 | 1 (for us) | 8 (claimed) | 6 (claimed) | 0 | 7 | **1** |

**Recommendation: skip.** Possible small use: its catalogue API as a hint for AniList ids. Look again only if the bot check goes away.
