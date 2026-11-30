# AnimeStream (UniqueStream): recon notes (2026-11-30)

**In plain English:** `anime.uniquestream.net` re-hosts copies of shows taken from Crunchyroll, Netflix, HIDIVE-style and
donghua services and serves them from its own CDN (`mediacache.cc`). The API is open and documented, every catalogue
sample we opened had video, and since v1 looked at it the Japanese versions got **soft subtitles in up to 18 languages**.
Each dub is its own stream. Two things make it more work than a normal host: the AES key file is wrapped (we have the
algorithm, verified), and playlists and keys are **locked to the IP that resolved them**. Seasons follow the licensed
services' numbering, not AniList's, so the matcher must handle split cours and long shows.

Out of scope on purpose: the API also has DASH/Widevine routes (`/lic/widevine`, `/chunk/dash`…) and admin routes. We did
not call them and a source must not. Everything below is the plain HLS path (`dash` was `null` in every answer).

## Domain, tier

`anime.uniquestream.net`: 200, Cloudflare, no challenge. No alternative domains known. **Tier `plain`.** The `impersonate`
tier is *worse*: `mediacache.cc` answers 403 (Cloudflare firewall) to our Chrome profile's default navigation headers, and
200 only when `Sec-Fetch-Mode: cors`, `Sec-Fetch-Dest: empty`, `Sec-Fetch-Site: cross-site` + Origin/Referer are sent. Plain
needs nothing.

## Endpoints (`https://anime.uniquestream.net/api/v1`, no headers needed)

| what | request | notes |
|---|---|---|
| search | `GET /search?query=<q>&limit=<≤50>` | `{ series[], movies[], episodes[], totals }`. Param is `query`. Items `{ content_id, title, type, subbed, dubbed, seasons_count, episodes_count }`. English titles only |
| series | `GET /series/<id>` | `{ title, seasons: [{ content_id, title, season_number, episode_count, mal_id }], audio_locales, subtitle_locales }` |
| episodes | `GET /season/<id>/episodes?page=1&limit=20&order_by=asc\|desc` | max 20 per page; `{ content_id, title, episode, episode_number, duration_ms, audio_locales[] }` |
| media | `GET /episode/<id>/media/hls/<locale>` or `GET /movie/<id>/media/hls/<locale>` | see below. (OpenAPI marks `x-real-ip` as required; the server fills it in. Don't send it) |
| library | `GET /videos/browse?page=1&limit=50` → `total`; `GET /videos/index` | |
| recent | `GET /videos/episodes/recent?page=1&limit=10` → `data[].episode_id` | |

- **IDs:** no AniList id. `seasons[].mal_id` exists but is a *hint only*: often `null` or the string `"None"`, and wrong on
  merged or special seasons (SPY x FAMILY "Season 1" of 25 episodes and "Season 2" both say 53887; One Piece Fan Letter says 21).
- **Numbering:** `episode_number` is the licensed service's running number: One Piece seasons are sagas with absolute
  numbers (1 … 1180), SPY x FAMILY season 1 = 1 to 25 (AniList 142838 = episodes 13 to 25), season 2 starts at 26. Prefer
  `episode_number` over counting. Movies from Crunchyroll are a "series" with one episode numbered 0 (Your Name);
  Netflix movies (`nf_…`) are real `movies`.
- Series also list specials as seasons; duplicates with other ids (`nf_…`) exist.

## Media answer → stream

`{ media_id, dash, hls: { locale, playlist, subtitles: [{ language, url, mimeType }], hard_subs? }, versions: { hls: [ same shape per other locale ] }, has_local, locale_ready, coming_soon }`

1. **Check `hls.locale`.** An unavailable locale silently falls back (asked `en-US` for an episode without dub: got
   `ja-JP`; asked `ja-JP` for a donghua: got `zh-CN`). `audio_locales` is not proof either: One Piece 1156 lists `en-US`, the media answer is `ja-JP`. Dub exists only if `hls.locale === 'en-US'`.
2. One request already contains all other locales in `versions.hls`, but `media_id` at the top belongs to the *requested*
   locale and is needed for the key: request the wanted locale directly.
3. `hls.playlist` = `https://get3|get4.mediacache.cc/episode/<series>/<season>/<episode>/<media_id>_<locale>/master.m3u8?sign=…&expires=…`.
   Master: audio group `audio` (`audio/playlist.m3u8`) + one or two video renditions, relative URLs with their own
   `sign`/`expires`. (`dv_…` items have muxed audio and no audio group.)
4. Variant: `#EXT-X-KEY:METHOD=AES-128,URI="../keys/key.bin?expires=…&sign=…"`, no IV attribute (IV = media sequence
   number, starting at 0), segments `seg-N.png` next to the playlist (unsigned).
5. **Key:** request `key.bin` with header **`x-am-media-id: <media_id>`**. The body is 45 bytes: base64 of 32 bytes + newline.

```
aesKey = sha256("key" + media_id)[0..16]      // UTF-8 strings, raw digest bytes
aesIv  = sha256("iv"  + media_id)[0..16]
segmentKey = AES-128-CBC-decrypt(base64(body.trim()), aesKey, aesIv)   // PKCS#7, gives 16 raw bytes
```

   Without the header you get a different 45-byte body that does not decrypt (verified). The relay must therefore fetch
   the key with that header and hand the player the 16 bytes.
6. **0 bytes of prefix.** `.png` is only a name (served as `video/mp2t`); after standard AES-128-CBC the segment is MPEG-TS from byte 0.

Subtitles: `https://media.uniquestream.net/anime/subs/cr/<episode>/<locale>.vtt`, unsigned, WebVTT (plain text, the ASS
styling is lost). `hard_subs` was absent in every answer now (v1 had to use them; no longer).

## Servers

| server | host | upstream | state |
|---|---|---|---|
| HLS per locale (plain ids, `nf_`, `adn_`, `dv_`) | `get3.mediacache.cc`, `get4.mediacache.cc` | `uniquestream` (own stored copy: AES re-encrypted, segments have `Last-Modified` dates a few seconds apart) | verified |
| pass-through (`vx_`, `wtv_`, `bs_`, `bl_`, `ao_`, `yt_`) | `yte.mediacache.cc/{vx,wtv,bs,yt}/<id>/master.m3u8?exp=…&sig=…&subs=1` | **live proxy of licensed services**, see below | works on some tries, 40 s timeouts on others. Skip |

**The `yte.` host (re-check, corrected):** its playlists point at `../chunk?v=…&u=<base64url of the origin URL>…`, and the decoded
origin names the real upstream: `vx_` = iQIYI (`data.video.iqiyi.com`), `wtv_` = WeTV (`cffaws.wetvinfo.com`),
`bs_` = Bstation (`upos-bstar1-…akamaized.net`), `bl_`, `ao_` and `yt_` = YouTube (`…googlevideo.com`). Nothing is stored by
the site, so these are **mirrors of out-of-scope services**. It is not only donghua: `ao_` (Comet Lucifer) and `yt_` (ARIA)
are Japanese. A source must **decide by playlist host** (accept only `get*.mediacache.cc`) on top of skipping those id prefixes.
`has_local: true` proves nothing: these answer it too. wtv and vx segments decoded (h264 486p/720p) and need no key.

## IP lock, expiry, CDN needs

- Playlists and keys are **IP-locked**: resolved over IPv6, the master was 200 over IPv6 and 403 over IPv4. The resolver
  and the relay must use the same public address **and the same IP family**. Set `ipLocked: true`.
- `expires` = 10 h ahead (`vx`: ~5 h). Segments carry no signature and are cached for a year by Cloudflare.

Probe (`--referer https://anime.uniquestream.net/`):

| request | plain bare | plain ours | plain source | impersonate (all three) | CORS |
|---|---|---|---|---|---|
| master, key, audio segment on `get4.mediacache.cc` | 200 | 200 | 200 | 403 | only echoes `https://anime.uniquestream.net` |
| `.vtt` on `media.uniquestream.net` | 200 | 200 | 200 | 200 | `*` |

→ Video always through the relay (CORS, IP lock, key unwrap). Subtitles could load directly.

## Test shows

| show | AniList | where | sub | dub | verified |
|---|---|---|---|---|---|
| One Piece | 21 | series `olTmHHez`, 16 saga seasons | 1 (3 subs), 1180 (4 subs) | none found: ep 1 lists ja-JP only, ep 1156 **lists** en-US but the media answer fell back to ja-JP | segments of 1 and 1180 decoded: h264 1080p |
| Frieren | 154587 | `z5T4zQKO` season `xo1VaaSy` | 18 sub languages | 12 | 720p video and en-US audio segment decoded (aac) |
| Frieren S2 | 182255 | season `DvbRn16T` | 16 subs | 12 | en-US segment decoded; only 480p + 720p on that locale |
| Your Name | 21519 | `BDYekV5n`, one episode | ja-JP but **no subtitles** | en-US | ja-JP segment decoded (720/1080) |
| SPY x FAMILY P2 | 142838 | season 1, episodes 13 to 25 | 11 subs | 9 | ep 13 en-US segment decoded, 1080p |
| airing: "So What's Wrong with Getting Reborn as a Goblin?" ep 9 | - | same day | 11 subs | not yet (fell back to ja-JP) | segment decoded, 1080p |
| Netflix movie (My Hero Academia: You're Next) | - | `nf_82036353` | 17 subs | en-US | segment decoded, 720p |
| Kino's Journey (`dv_1791`) | - | `dv_…` | 1 sub (en) | - | segment decoded, 1080p muxed |

## Library, limits, stability

- **Library:** `/videos/browse` total **3 416** (search totals: 2 471 series, 281 movies, 49 839 episodes). 9 random entries
  across the alphabet: 9 of 9 returned a master with status 200 (the `vx_` one timed out when asked again). Contains a lot of donghua.
  Re-check: 10 pages spread over the index (500 entries): 311 plain ids, 37 `dv_`, 34 `nf_`, 23 `rc_`, 20 `adn_`, and 75 (15%)
  pass-through (32 `vx_`, 19 `wtv_`, 9 `bs_`, 7 `ao_`, 5 `bl_`, 3 `yt_`). So about 2 900 stored titles (small-sample estimate).
  The one `rc_` entry opened is a movie (`/movie/<id>/media/hls/…` gives a `get3` master, `/series` gives nothing; not decoded).
- Ads: pop-up scripts on the site (adcash etc.), not on the API path.
- Rate limits: none seen at ~1 request/s. 6+ tries spread over 20 minutes all 200.
- Risk: the content is copied straight from licensed services. Expect takedowns and sudden disappearances.

## KIND

**host** for everything on `get3`/`get4.mediacache.cc` (own storage and CDN, own re-encryption). Nothing we have serves these
files, and it is not a shared file host. **mirror** for the ~15% on `yte.mediacache.cc` (leave those out).

**Re-check (independent, other shows):** Mob Psycho 100 II ep 5: search → series → season → media → key unwrap → segment
decoded by ffmpeg for ja-JP and en-US (1080p h264 + AAC); same for 7SEEDS (`nf_`, en-US, 720p) and 2.5 Dimensional Seduction
(`adn_`, 1080p muxed). IP lock confirmed in both directions (resolved on IPv6: IPv4 403; resolved on IPv4: IPv6 403, master
**and** key). The stored video looks like the licensed service's own x264 encode (inferred from its encoder settings); packaging and encryption are the site's.

## Scores (0-10)

| library | reliability | subtitles | dub | ease | novelty | overall |
|---|---|---|---|---|---|---|
| 8 | 7 | 9 (soft VTT, up to 18 languages; no styling) | 9 (en + 8-12 others) | 6 (key unwrap + IP lock + season mapping) | 8 | **8** |

**Recommendation: build-host.** Needs one relay feature: "fetch this key with a header, then unwrap" (like FlixCloud's
`playlistKey`). Leave out everything on `yte.mediacache.cc` (`vx_`/`wtv_`/`bs_`/`bl_`/`ao_`/`yt_`) and never touch the DASH/Widevine routes.
