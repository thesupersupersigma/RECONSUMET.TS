# ani.pm: recon notes (2026-11-30)

**In plain English:** ani.pm (now `anipm.pk`) is a real host with two libraries of its own: the normal "Ani.pm" server
and a newer "beta" server (Crunchyroll/BD/fansub-sourced encodes, up to 9 audio and 29 subtitle tracks, 360p to 1080p). Everything is
keyed by AniList ID, there is no encryption, links last about 6 hours, and the movie Your Name is there in 4K. The
one condition: the player host and the video CDN reject ordinary Node/curl TLS, so every request to `settlar.io`, **segments
included**, must go through the impersonate tier. On the re-check the site and its API (`anipm.pk`) did the same, so
treat **every** ani.pm request as impersonate.

## Domains

| domain | status |
|---|---|
| `anipm.pk` | main, Cloudflare; challenge / block page on plain, 200 on impersonate (re-check) |
| `ani.pm` | page "ani.pm is now anipm.pk" |
| `ani.vg` | same app, "own servers only" mode |
| `ume.to` | 200, same title (not examined) |
| `ani.nz` | **challenged** on plain, 200 on impersonate; title "ani.pm — watch anime free" (the manga claim was not reproduced) |
| `embed.settlar.io` / `media.settlar.io` | their player / video CDN (a guard script says the player is only served to ani.pm, ani.vg, ani.nz) |
| `beta.cno.to`, `cno.to` | their "Sky" film/series site; source of the beta encodes |

Turnstile is in the page (comments, downloads, and as a fallback when Cloudflare challenges an API call). It was
never asked for in our ~60 requests. robots.txt allows `/api/anime/catalog|series|ani|meta|latest-episodes…` and
disallows the rest of `/api/`.

## Tiers

| host | plain | impersonate |
|---|---|---|
| `anipm.pk` pages and API | **403** (pages cf-challenge, API cf-block; 7 of 7 tries over about 15 minutes on the re-check, also with `Sec-Fetch-*` headers; the first recon saw 200) | 200 |
| `embed.settlar.io` (session, beta playlists/segments/subs) | **403 cf-block** | 200 |
| `media.settlar.io` (playlists, segments, subs) | **403 cf-block** | 200 |

## Endpoints (`https://anipm.pk/api`)

| what | request | notes |
|---|---|---|
| search | `GET /anime/search?q=<q>` | `items[]`: `id` (settlar id), `anilistId`, `malId`, titles, `year`, `type`, `episodeCount`, `subCount`, `dubCount` |
| show by AniList id | `GET /anime/ani/<anilistId>?routes=e4` | `episodes[] {number, title, sub, dub, aired, routeId}` (`/anime/series/<id>?routes=e4` by settlar id) |
| catalog | `GET /anime/browse?page=N` | 30 per page, `total` |
| latest | `GET /anime/latest-episodes` | |
| own inventory | `GET /anime/anipm-server/_packages?anilistId=<id>` | per episode `{sub, dub, subhard, dubhard?, subOwn, dubOwn, subhardFirst}` |
| bootstrap | `GET /anime/playback-bootstrap/anilist/<anilistId>?ep=<n>&lang=sub\|dub&core=0` | `settlarSelection` (opaque token), `availability`, `skip {op, ed}` in seconds, `effectiveLanguage` |
| session | `GET /anime/settlar/session?selection=<settlarSelection>&provider=anipm&ep=<n>&channel=sub\|dub\|subhard&telemetry=0` | `{embedUrl: "https://embed.settlar.io/embed/v1?t=…", expiresAt}` |
| beta inventory | `GET /anime/beta-server/<anilistId>` | `available, episodes[], audio[], subs[], episodeLangs?` |
| beta qualities | `GET /anime/beta-server/<anilistId>/qualities?ep=<n>` | heights + bitrates |
| beta copy | `GET /anime/beta-server/<anilistId>/copy?ep=<n>&lang=sub\|dub` (also `&audio=`) | `{player: "https://embed.settlar.io/embed/v1?t=…", expires}` |

Then for both servers (impersonate tier):

`GET https://embed.settlar.io/api/embed/session?t=<t from embedUrl/player>` with headers
`Referer: <embedUrl>`, `Sec-Fetch-Site: same-origin`, `Accept: application/json` →
`{ source, kind: "hls", audioLang, subtitles: [{ url, assUrl?, label, srclang, default, pick? }], expiresAt, provider }`.

`source` is the HLS master. `assUrl` is the styled ASS of the same track (`url` is VTT). `pick: "ass"` marks the site's
preferred styled track. Our ids: show = AniList id, episode = `<anilistId>/<n>`; numbering is per AniList entry (SPY x FAMILY Part 2
= 1 to 13), offset always 0. 5 requests per episode for both servers.

## Library

`browse` total: **9,057** titles, all with `sourced`. Beta available for 12 of 12 AniList ids tried (old, new, movie,
airing), not necessarily for every episode (MAGICAL GIRL RAISING PROJECT restart: beta 1-4, own server 1-9). Two airing shows
checked on the own server, both fine: Bleach TYBW Calamity ep 10, MAGICAL GIRL RAISING PROJECT restart ep 9 (same day).

## Servers (each verified with a downloaded first segment + ffprobe)

| server | upstream | hosts | what | subs |
|---|---|---|---|---|
| Ani.pm `channel=sub` / `dub` | `anipm` (own CDN; content mixed, see below) | `media.settlar.io/v1/object/…` for all | HLS TS. 360/720/1080; own encodes 256x144 … 1080p; Your Name up to **3840x2160** | soft: VTT + ASS with fonts inside (one file was 14.6 MB), English from several groups plus more languages |
| Ani.pm `channel=subhard` | `anipm` (own encode) | same | 1080p only, H.264 + AAC jpn muxed, 360 segments of 4 s | hardsub |
| Beta | `anipm-beta` (beta.cno.to, same owner) | `embed.settlar.io/backup/v1/h/…` (playlists), `/b/…` (segments), `/v/…` (VTT) | fMP4 (`EXT-X-MAP` init.mp4 + `.mp4` segments), 1080/720/480/360, separate audio group (Frieren S2: 8; Frieren: also Hindi, Tamil) | soft VTT, up to 29 tracks (full / CC / signs) |

- **KIND: host**, own storage. But the own server's `sub`/`dub` packages carry `subOwn:false, dubOwn:false`: many are copies of
  other sites' files. Frieren S2 ep 1 is the megaplay file (`timed_id3`, 4.72 s first segment, same renditions); One
  Piece 1100 and SPY Part 2 look like AniWaves/vidplay copies (144 and 145 ten-second segments). Your Name, Bleach and
  other recent shows are its own encodes (separate audio group, 144p to 1080p/4K ladder). `subhard` and beta are their own.
  Whether it still streams when megaplay is down was not tested. Raw copies, re-cut copies and own encodes all come from
  `media.settlar.io` with the same origin time (cfOrigin 216-252 ms), which fits one shared storage rather than a live proxy.
- **Re-check, other shows** (Vinland Saga, Dandadan, Gintama, Bocchi, Death Note, Yomi no Tsugai, Koe no Katachi): the
  Vinland Saga ep 5 `sub` first segment is **byte-identical (md5)** to megaplay's and to Miruro icarus's; Dandadan ep 3 sub and dub
  have megaplay's exact segment list; Gintama ep 20 sub and Yomi no Tsugai ep 1 sub are the megaplay file re-cut to >= 10 s;
  the Vinland dub is a raw copy at 1080p plus 360/720 transcodes they added. Death Note, Koe no Katachi, Dandadan ep 4
  and Bocchi are not megaplay files. So about half of `sub`/`dub` is megaplay material: **do not count it as independent of
  megaplay**. `subhard` (x264 core 165) and beta are theirs (Gintama's hardsub is a different, unidentified 12 s-segment package).
- `subOwn`/`dubOwn` do **not** tell own encodes from copies: false for Koe no Katachi (own-style ladder) and Vinland
  alike, and absent on Dandadan ep 3, which is the plain megaplay file. Do not use them for that.
- Not every channel exists: Bocchi has `dub: false` in `_packages`; ask `_packages` first.
- Beta track labels name the source release (`[CR]`, `[Anime Time]`, `[ToonsHub]`).
- No `EXT-X-KEY`, no disguise: 0 prefix bytes. Exception: the copied vidplay segments start with a **182-byte first TS
  packet** (6 bytes short), sync from byte 182 on. ffprobe copes after dropping those 182 bytes; whether hls.js resyncs by itself is not verified.
- Dub = `channel=dub` (separate stream, `audioLang: en`) or, on beta, the same master with another default audio track:
  set `audioLang`.
- Playlist URLs inside the beta path are base64url of `https://beta.cno.to/hls/<id-slug>/E0001/master.m3u8?x=<expiry>&l=sub`
  plus a signature, proxied by embed.settlar.io. `beta.cno.to` directly was not tried for video.

## CDN needs

| request | bare | `Referer`/`Origin` of embed.settlar.io | foreign Origin/Referer | ACAO |
|---|---|---|---|---|
| media.settlar.io master, variant, segment, sub (impersonate; plain 403 reproduced) | 200 | 200 | **403** | `https://embed.settlar.io` |
| embed.settlar.io/backup master, segment, sub (impersonate) | 200 | 200 | **403** | `https://embed.settlar.io` (none when bare) |
| any of them (plain) | 403 | 403 | 403 | – |

A browser on our site can never load it, so a relay is mandatory, **and the relay must use the impersonate tier for
segments** (CPU/memory cost). No cookies. Links valid ~6 h (`expiresAt`); a 15-minute-old URL still worked. IP lock: not verified
(the session says `sessionId: "viewer"`, no IP visible).

## Ads / rate / stability

Pop-under ads (acscdn) on the site, none in the API or the streams; the streams of hardsub may carry a watermark (index note,
not verified). No 429 at ~1 request/s. Every endpoint OK on at least 3 tries over 20 minutes.

## Scores

library 8, reliability 7, subtitles 10, dub 9, ease 7, novelty 9 → **overall 9**

**Recommendation: build-host.** Two servers per episode (own + beta), exact AniList mapping, ASS subs, 4K for some films. Build the beta
server first: it is the cleanest (fMP4, all audio tracks in one master).
