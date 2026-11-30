# anv: recon notes (2026-11-30)

**In plain English:** anv (formerly Shiro) is a nice-looking shell over AniKoto's catalog and MegaPlay's streams, relayed through its own server. Plain requests work for
everything once you hold a session cookie that the watch page hands out. All three or four "fruit" servers turned out to be the same MegaPlay video, so it adds no
video that MegaPlay does not have.

Measured on tsss-server (Linux, home connection).

## Domains

`anv.to` only (Next.js, Cloudflare, no challenge). Plain tier works everywhere. 4 page loads over about 30 min: all 200. The site says 9,789 series
(`/api/stats` and the catalog total agree).

## Endpoints (plain tier)

| what | request | notes |
|---|---|---|
| search | `POST /api/catalog` `{"operation":"SearchAnime","variables":{"search":"frieren","page":1,"perPage":10}}` | AniList-shaped reply `data.Page.media[]`: `id` (1,000,000,000 + internal number, **not** an AniList id), `idMal` (**MAL id**), `slug`, titles, `episodes`, `format`; `pageInfo` |
| show | same, `"operation":"AnimeDetail","variables":{"slug":"…"}` | `data.Media` incl. `streamingEpisodes[]` (titles; their `url` points to `anikototv.bz/watch/<same slug>`). `BrowseAnime`, `HomeAnime`, `PopularAnime`, `AiringSchedule` also exist |
| session | `GET /anime/<slug>-episode-<n>` with navigation headers (`sec-fetch-mode: navigate`, `sec-fetch-dest: document`, `sec-fetch-site: none`) | sets cookie **`shiro_watch`** (HttpOnly, 24 h). Other pages, or no navigation headers, set none |
| streams | `POST /api/episode` `{"anilistId":<internal id>,"malId":null,"episode":n}` with that cookie, `Origin`, `Referer` = the watch page, `sec-fetch-*` same-origin/cors/empty | without cookie: 403 `{"status":"unavailable","reason":"forbidden"}`. Reply `{status:"ready", variants:[{id:"sub"\|"hsub"\|"dub", sources:[{id,label,url:"/stream/…/index.m3u8?k=…",type,tracks:[{src,label,language,type:"vtt",default}]}]}]}` |

AniList ids are not exposed (only `idMal`; the banner URL often contains the AniList id, e.g. `/banner/154587-…`). Entries follow AniKoto/MAL, offset 0.

## Servers

| label | upstream | sub | dub | verified |
|---|---|---|---|---|
| Orange | `megaplay` (TikTok-CDN variant) | soft VTT | yes | sub + dub segment |
| Pear | `megaplay` | soft | yes | sub segment (two shows) |
| Banana | `megaplay` | soft | yes | sub segment |
| Orange 2 (some shows) | not verified | soft | yes | no |

Proof: Frieren 1's playlist on all three has the same bandwidth (1800112), 25 fps, 340 segments and the same irregular segment lengths (4.56, 10, 2.44, 1, 5.12, 6.16 s…) as the one
MegaPlay serves directly (AnimeX "yuki", see animex.md); the dub likewise. All playlists, segments and subtitles are rewritten to `anv.to/stream/<encrypted>/…`, so the real host is hidden.
The "reuploads on demand" claim of the index was not confirmed.

| show | servers |
|---|---|
| One Piece 1 / 1150 | Orange, Pear, Banana / + Orange 2; sub + dub, soft subs |
| Frieren, SPY x FAMILY Part 2, Frieren S2 | same, sub + dub, soft subs (S2 has Orange 2) |
| Your Name (`your-name-mwvi0`) | Orange, Pear, Banana, sub + dub; **no subtitle tracks** |
| Magical Girl Raising Project: restart 9 (airing) | Pear, Banana; sub only, no subtitle tracks, 1080/720/"480p" (640x360) |

Always read `tracks`: the same server can be soft-subbed on one show and have no tracks (so presumably hardsub, frames not checked) on another.

## Video details

- HLS, no key. **Orange: a 1x1 PNG is glued in front, 252 bytes precede the TS data** (70-byte PNG + 182 bytes filler). Pear and Banana: **0 bytes**, plain TS with fake extensions
  (`.jpg .html .js .css .txt .png .webp .ico`).
- 1080p H.264 + AAC; new shows have 1080/720/360 variants.

| request | no cookie / Referer | with cookie + Referer | CORS |
|---|---|---|---|
| master, variants, VTT | 403 | 200 | not set (same origin) |
| Pear segments | 200 | 200 | not verified |
| Orange, Banana segments | 403 | 200 | not verified |

Links carry `k=` and are tied to the `shiro_watch` cookie: not playable in a browser on our site; a relay has to send cookie + Referer. Expiry and IP binding: not verified.
All video bytes come through anv's own server, so speed is theirs.

## Ads and traps

Pop-under script from a rotating ad host on the watch page, and an ad-block gate in the page's JS. The API ignores both. No rate limit seen at 1 request/s (the JS expects 429 + `Retry-After`).

## Kind

`mirror` (catalog: anikoto; video: megaplay).

## Scores (0-10)

| library | reliability | subtitles | dub | ease | novelty | overall |
|---|---|---|---|---|---|---|
| 8 | 6 | 7 | 8 | 6 | 1 | **4** |

**Recommendation: skip** (build MegaPlay directly). It would only add a relay in front of it.
