# KotoPlay (Anikoto): recon notes (2026-11-30)

**In plain English:** KotoPlay is the new face of Anikoto, the group that runs the MegaPlay video servers (the old
HiAnime library plus its own new uploads). It has a clean JSON API that says the AniList and MAL id of every show, about
9,750 shows, sub and dub, soft subtitles (VTT, and styled ASS with fonts on newer shows), and its player can even be
asked for an episode by AniList id directly. The only obfuscation is one AES layer with fixed keys. Everything answers
plain requests. Video needs MegaPlay's Referer, so it goes through a relay (one of its servers has Referer-free segments
on a public image CDN). Many other sites are only front ends for this one: building it once covers all of them.

## Domains

| domain | status (2026-11-30) |
|---|---|
| `kotoplay.to` | **primary** (everythingmoe #2). New single-page app, JSON under `/data/*`. Cloudflare, no challenge |
| `anikototv.bz` | old "zoro" theme, HTML + `/ajax/*`, same database and show ids (data-id 8384 = Frieren S2 on both). Works |
| `anikototv.to` | v1's domain: 301 → `anikototv.bz` |
| `anikoto.net`, `anikoto.cz` | 200, old theme (not tested further) |
| `anikoto.tv` | "the website has been stopped" |
| `anikoto.to` | does not resolve |
| `anikotoapi.site` | the group's official public API (documented, no key), see below |
| `megaplay.buzz`, `vidtube.site` | its embed player (two names, same ids, same files) |

everythingmoe lists ~35 more domains of the group (anisuge, animesogo, hianimez.org, 9animez.org, animixplay.tube …).
Several use other sites' brands: not visited. Domain names rotate, so keep the base URL configurable. Slugs can differ
between domains for a few shows: always take the slug from the same domain's search.

## Endpoints (all `plain` tier; impersonation not needed)

| what | request | notes |
|---|---|---|
| search | `GET kotoplay.to/data/suggest?q=<q>` | JSON `anime[]`: `id`, `slug`, `title` (English), `alternative` (romaji), `titles`, `type`, `year`, `season`, `status`, `sub_count`, `dub_count`, `ep_count`, **`mal_id`, `ani_id`** (a few `null`). No headers needed. Few, relevant results |
| search, paged | `GET /data/browse?keyword=<q>&page=1` | `ids`, `per` (30), `has_more`, `anime[]` |
| show + episodes | `GET /data/anime?slug=<slug>` | the entry whose `id`/`slug` matches has `chapters[]`: `id`, `chapter_number` (string), `title`, `is_sub`, `is_dub`, **`s_id`** (MegaPlay stream id), `mal_id`, `updated_at`. One Piece: 1180 in one 355 kB reply. Do **not** add `page=anime`: it empties `chapters` |
| servers | `GET /data/servers?chapter=<chapter id>` | `servers.sub[]` / `servers.dub[]`: `name`, `link` (embed URL), `skip_data` |
| by ids | `GET /data/cards?ids=8384,1642` | same card objects |

Old theme (fallback): `GET /search?keyword=` (HTML cards, `data-tip` = id, `data-jp` = romaji), `GET /watch/<slug>/ep-1`
(`#watch-main[data-id]`), `GET /ajax/episode/list/<id>` (`<a data-num data-mal data-sub data-dub data-ids>`),
`GET /ajax/server/list?servers=<data-ids>` (`<div class="type" data-type>` with `<li data-link-id>`),
`GET /ajax/server?get=<link-id>` → `{result:{url, skip_data}}`. The ajax calls were sent with
`X-Requested-With: XMLHttpRequest`. v1's chain still works unchanged.

Public API: `GET https://anikotoapi.site/recent-anime?page=1&per_page=20` (total **9757**), `GET /series/<id>` →
`anime` (`ani_id`, `mal_id`) + `episodes[]` (`number`, `episode_embed_id` = `s_id`, `embed_url.sub|dub`). Documented limit
60 requests / 120 s per IP (429, then 403). It has no search. Listing it once would give an AniList id → show map.

Our ids: show = slug, episode = `<s_id>` (or `<slug>/<n>`). Entries follow AniList/MAL (split cours separate, SPY x FAMILY
Part 2 = 13 episodes numbered from 1), so with `ani_id` the match is exact and the offset 0.

**Shortcut:** `megaplay.buzz/stream/ani/<anilistId>/<ep>/<sub|dub>` and `/stream/mal/<malId>/<ep>/<sub|dub>` work without
touching KotoPlay (documented at `megaplay.buzz/api`; they warn that not every show is mapped). Verified for 21,
154587, 182255, 21519, 142838 and 208025. A miss is HTTP **200** with `<title>Error - MegaPlay</title>` and no `data-id`.

## Library

9757 shows (`pagination.total` of the public API). One Piece 1180 sub / 1161 dub, Frieren 28/28, Frieren S2 10/10, Your
Name 1/1, SPY x FAMILY Part 2 13/13, airing "I'm Dating a Dark Summoner" (208025) 9 sub / 4 dub. Also donghua.

## Servers

All are the same file behind different CDNs, so treat them as backups of each other, not as different sources.

| site name | embed | playlists | segments |
|---|---|---|---|
| Vidstream-2 (best default) | `megaplay.buzz/stream/s-2/<s_id>/<sub\|dub>` | `fetch.nexabloom.top/anime/<hash>/<hash>/…` | rotating names: `*.eclipseharbor.space`, `*.shadowcdn.lol`, `*.orbitcdn.monster`, `*.fluxnode.ink`, `*.vertexhub.bar`, `*.nexushost.beauty`, `*.oakhorizon.space` … |
| Vidstream-1 | `megaplay.buzz/videojs/stream/s-2/…` | same `data-id`, not resolved separately | |
| HD-1 | `…/s-2/<s_id>/<type>?s=tcdn` | `megap.shiora.top/<hash>/<hash>/…` (no `/anime`) | `p16/p19-ad-site-sign-sg.tiktokcdn.com/….image` |
| HD-2 (newer shows only) | `…?s=bcdn` | `ncdn.imgnex.top/anime/…` | `bb.akirax.buzz/anime/…/seg-N-f1-v1-a1.png?mod=1` |
| VidPlay (old theme only) | `vidtube.site/stream/s-2/…` | `*.crystaldrift.world/anime/…` | `*.mistyhorizon.world` |

Upstream id for all of them: **`megaplay`**. (`mapper.nekostream.site/api/mal/<mal>/<ep>/<timestamp>` adds "Kiwi" =
AnimePahe **download** links only, ignored.)

### Resolving a MegaPlay embed

1. `GET <embed>` with `Referer: https://anikototv.bz/` (worked with any Referer) → `data-id="(\d+)"`.
   Without any Referer the same URL is `Error - MegaPlay` with no `data-id`: always send one.
2. `GET <origin>/stream/getSourcesNew?id=<data-id>&platform=OTHER&st=other[&s=tcdn|bcdn]` with
   `X-Requested-With: XMLHttpRequest` and `Referer: <embed>`. Either one alone is enough; with neither it answers 403
   `{"error":"Forbidden"}`.
   - **`platform=OTHER&st=other` is required to get the styled ASS track and its fonts**; without it only VTT comes back.
   - **`s=` must be in this query** to switch CDN: putting it only on the embed URL changes nothing.
   - A CDN a file is not on falls back **silently** to the default one (tcdn on a brand-new episode, bcdn on an old
     file): compare the host of `file` before listing it as a separate server.
   - old `stream/getSources` still works and takes the same parameters (`s=bcdn` was ignored there without
     `platform`/`st`; `s=tcdn` worked without them).
3. Reply: `{ tracks[], intro, outro, server, enc }`. v1's plain `sources.file` is gone; decrypt `enc`:
   AES-256-CBC, base64url input, PKCS7. key = the 16 ASCII characters `i?LMTAx0Q6,:}50U` right-padded with zero bytes to
   32, IV = the 16 ASCII characters `W0;27ToaUpl_P%'c`. Plaintext JSON `{ "file": "https://…/master.m3u8" }`.
   If `enc` is missing, use `sources.file`. (Constants from `megaplay.buzz/lib/e1-player.min.js`.)
4. The player also adds `?t=sub|dub` and a 90-second HMAC `token=` to the master. **Not needed today** (master answers 200
   without it, on all four CDNs). If masters start to 403: token = `b64url(payload).b64url(HMAC-SHA256(payload))`, payload
   `"<unix+90>|<hash1>/<hash2>"` (the two 32-hex path parts), secret `CDN_TOKEN_SECRET` in the same JS file.
5. `tracks[]`: `kind: "captions"` are subtitles (`file`, `label`, `default`, `styled: true` + `fonts[]` for ASS),
   `kind: "thumbnails"` is the seek preview. `intro`/`outro` in seconds, `0/0` = unknown.
6. `GET megaplay.buzz/lib/check_domain.json` lists CDN hosts that are down and a fallback host (`failed` was empty).

### Segments (downloaded and checked with ffprobe)

| server | show | result |
|---|---|---|
| Vidstream-2 | One Piece 1 sub + dub, 1180 sub; Frieren 1; Frieren S2 1 sub + dub; Your Name sub + dub; SPY P2 1; 208025 ep 9 | plain MPEG-TS, **0 bytes** prefix, h264 + aac, 1920x1080 (One Piece 1: 1440x1080) |
| HD-1 | Frieren S2 1 sub + dub | **252 bytes** in front of the TS (fake image header), then plain TS, h264 1080p + aac |
| HD-2 | Frieren S2 1 sub | 0 bytes, plain TS 1080p |
| VidPlay | Frieren S2 1 sub | 0 bytes, plain TS 1080p |

Re-checked independently the same day from a search query: Toradora! 7 sub + dub on Vidstream-2 (0 bytes) and HD-1 (252
bytes, the rest byte-identical to Vidstream-2), VidPlay 7 sub (byte-identical), airing goblin show (209219) ep 9 sub on
Vidstream-2 and HD-2 (0 bytes). All decode in ffprobe as h264 1080p + aac.

Segment names end in .jpg/.html/.js/.css/.png on purpose (content types are wrong too). No AES key, one audio track per
file (sub and dub are different files). Segment numbers skip (seg-1, seg-4, seg-7): that is normal for the older files.

## Quality and subtitles

- Newer uploads: 1080p + 720p + 360p. HiAnime-era files: the master lists only 1080p. ~2 Mbit/s for 1080p (HiAnime
  files), newest encodes declare 5.5 Mbit/s.
- Soft VTT. SPY P2: 13 languages (en, ar, fr, de, id, it, ms, pt-BR, ru, es, es-419, th, vi). Frieren: 9. Others English
  only. Airing 208025: styled **ASS + 4 fonts** (HIDIVE track) plus a VTT twin. Airing 209219 (Crunchyroll tracks): 11
  languages, each as styled ASS and as VTT.
- Some old files are **hard-subbed** and have no tracks (Your Name sub: English burned in, seen in a frame).
- Dub episodes have their own English track (full or signs-only differs per show).

## CDN needs (probe, plain tier; impersonate gives the same)

| request | host | bare | our site | MegaPlay Referer | CORS |
|---|---|---|---|---|---|
| master, variant | `fetch.nexabloom.top` | 403 | 403 | 200 | `*` |
| segment | `*.shadowcdn.lol` | 403 | 403 | 200 | `*` |
| vtt / ass / fonts | `*.distantdaydreams.org` | 403 | 403 | 200 | `*` |
| master, variant (HD-1) | `megap.shiora.top` | 403 | 403 | 200 | `*` |
| segment (HD-1) | `p19-ad-site-sign-sg.tiktokcdn.com` | 200 | 200 | 200 | `*` |
| master, variant (HD-2) | `ncdn.imgnex.top` | 403 | 403 | 200 | `*` |
| segment (HD-2) | `bb.akirax.buzz` | 403 | 403 | 200 | `*` |
| master, segment, vtt (VidPlay) | `*.crystaldrift.world`, `*.mistyhorizon.world` | 403 | 403 | 200 (`Referer: https://vidtube.site/`) | `*` |

Referer alone is enough for the files where it was tried without Origin (ASS, fonts). The 403 is a Cloudflare rule on the
Referer, not a challenge. No cookies, no token, no IP in the URLs (so most likely not IP-locked; not verified from a
second address). Playlists never expire as far as seen; HD-1's TikTok segment URLs are signed, about 6 months ahead.
Segment hosts are absolute URLs in the variant playlist and rotate per request: the proxy must accept any host for this
source, or allow by playlist.

Possible direct playback: HD-1 segments load from anywhere, only the small playlists need a relay. The 252 extra bytes
must be skipped; whether hls.js finds the sync byte by itself is **not verified**.

## Ads, limits, stability

Ads and sandbox checks live only in the embed page's scripts (never run by us). Turnstile appears only on KotoPlay's
sign-up/login. No rate limit hit at 1 request/s. All domains answered 200 in 0.2-0.5 s on 3 tries at
the end, and MegaPlay resolved every time it was asked during the session (20+ times).

## Kind: host

The API docs say "we host the full HiAnime library"; new episodes are their own encodes with their own path layout
(`seg-f1-00000`), the CDN hosts appear on every other Koto site as *their* source, and the file hashes match (KotoTV,
AnimePapa/HinataTV and AniChan all serve byte-identical segments, see their files). Re-check: `kotoplay.to` and
`anikototv.bz` share show and chapter ids (1281 / 22682 for Toradora! 7); the poster hash on KotoPlay's image CDN is the
first hash of the video path on the MegaPlay CDN; `anikototv.bz` and `megaplay.buzz` use the same Cloudflare name server
pair. That kotoplay.to itself is run by the same people is inferred from this, not stated by MegaPlay (its docs name
only Anikoto). The old library is HiAnime's files, kept by MegaPlay.

## Scores

| library | reliability | subtitles | dub | ease | novelty |
|---|---|---|---|---|---|
| 10 | 8 | 8 | 9 | 9 | 8 |

**Recommendation: build-host**, first in the queue. Source `kotoplay` (JSON API, exact AniList match) + extractor
`megaplay` with the three `s=` variants. Other sites of this group, and everything tagged "koto" in the index, then need
no source of their own.
