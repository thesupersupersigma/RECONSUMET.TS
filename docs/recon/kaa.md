# KickAssAnime: recon notes (2026-11-30)

**In plain English:** KickAssAnime (`kaa.lt`) has a clean JSON API without any gate, and it runs its own player and
video CDN (`krussdomi.com`). New and popular shows come as 1080p (sometimes 4K) HLS with several audio tracks and soft
subtitles, so one stream serves both sub and dub. Two limits: about 40% of the older shows we sampled have a page but
**no video at all**, and English dubs of older shows are usually missing. The site does not expose AniList or MAL ids;
it splits shows the way AniList/MAL does (split cours are separate entries), so title matching works well. Everything
answers the `plain` tier; only one header (`Origin: https://krussdomi.com`) is needed for video.

Measured on tsss-server, home connection. No site JavaScript was run.

## Domains

| domain | status |
|---|---|
| `kaa.lt` | main, 200, Cloudflare, no challenge |
| `kaa.to` | 301 → `kaa.lt` |
| `kaas.ro` | **not a mirror** (corrected in the re-check): every path answers 200 with a ~1 kB `text/html` parking page, the API too |
| `kaa.mx` | 200 but the API answers 404 (not a usable mirror) |
| `kickassanime.mx`, `kickassanimes.ru` | 410 in the first recon; in the re-check `kickassanime.mx` was 200 with an ad parking page (also on `/api/…`) |
| `kickassanime.cx`, `kaa.rs`, `kaas.to`, `watchanime.io`, `kickass-anime.ro`, `kickass-anime.ru` | no connection |

## Endpoints (all `plain`, no required headers, `Access-Control-Allow-Origin: *`)

| what | request | notes |
|---|---|---|
| search | `POST https://kaa.lt/api/fsearch` `content-type: application/json`, body `{"query":"frieren","page":1}` | `{ maxPage, result: [{ slug, title (romaji), title_en, year, type, locales[], status, watch_uri, episode_count }] }`. `episode_count` is often 0 for shows with episodes, don't trust it. Exact hit first for all 4 test queries |
| show | `GET /api/show/<slug>` | adds `title_original`, `season`, `start_date`, `end_date`, `episode_duration`. **No AniList/MAL id** |
| episodes | `GET /api/show/<slug>/episodes?ep=<n>&lang=<locale>` | `{ pages: [{ number, from, to, eps[] }], result: [{ slug, title, episode_number, episode_string }] }`, 100 per page: the page containing `n`. Ask again with each `pages[].eps[0]`. Numbers can be fractional (One Piece 1100.5) |
| episode | `GET /api/show/<slug>/episode/ep-<episode_string>-<episode slug>` | `{ servers: [{ name, shortName, src }], language, next_ep_slug }` |
| player | `GET <src>` (Referer `https://kaa.lt/`) | HTML; see below |
| library | `GET /api/anime?page=<n>` | `maxPage` 106, 30 per page |
| recent | `GET /api/show/recent?type=all&page=1` | new episodes |

**Locales:** an episode has a different slug per audio locale (`ja-JP`, `en-US`, `es-ES`, `es-419`, `zh-CN`, `ko-KR`…).
Ask the episode list once per wanted locale. `language` in the answer says which one you got. Search `locales` says
which exist, but a locale can be listed and still have `servers: []`.

## Player page → streams

Any of the `src` pages is an Astro page with one `props="…"` attribute (HTML-escaped JSON, every value wrapped as
`[0, value]` or `[1, array]`). Unescape `&quot;` etc., then read:

- `manifest` = HLS master (or MPD for BirdStream). Forms seen: `https://hls…`, `//bl.krussdomi.com/…`, `https:////bl…`.
  Normalize: strip `^(https:)?/+`, prepend `https://`.
- `subtitles` = list of `{ language, name, src }` (CatStream adds `format`, `filename`, `source`); normalize `src` the same way.
- `chapters` was `null` on everything we opened, so no intro/outro times.

### Servers

| server | upstream | manifest | audio | subtitles | state |
|---|---|---|---|---|---|
| VidStreaming | `kaa` (own encode, own CDN) | `hls.krussdomi.com/manifest/<24hex>/master.m3u8` | **multi-audio** group `stereo`: `jpn` (DEFAULT) + `eng`, and up to 8 languages | `.vtt` on `subst.krussdomi.com`, 1 to 15 languages | works |
| CatStream | `bstation` (Bilibili rip, re-hosted by kaa: subtitle objects say `source: bilibili`) | `bl.krussdomi.com/playlist/<24hex>/master.m3u8` | `jpn` only, separate audio group | `.srt` on `subbl.krussdomi.com`, en/th/id/vi… | works; the only server on many older shows |
| BirdStream (`type=dash`) | `bstation` | `bl.krussdomi.com/mpd/<n>/master.mpd` | - | `.vtt` on `krussdomi.com/pinky-assets/subtitles/` | **dead: the MPD is 404** on both episodes tried, with every header set. Skip it |

- The sub and the dub episode share **one VidStreaming id and one master**: dub = pick audio `eng`. When the episode
  page is asked for `en-US` and has VidStreaming, still check that the master lists `LANGUAGE="eng"`. Older masters
  (One Piece 1100) have muxed audio and no audio group: Japanese only.
- One master (Frieren ep 1) lists each language twice (one set per quality), both in group `stereo`. Pick the last or
  first of the wanted language, either works.
- Variant playlists are plain (no key, no map). Segments are `//st1.<host>/<id>/<rendition>/NNN.jpg` (VidStreaming) or
  `//bl1.<host>/…` (CatStream), protocol-relative. Hosts rotate per segment over four domains:
  `advancedairesearchlab.xyz`, `habibikun.xyz`, `babybayw.xyz`, `narutokun.xyz`.
- **0 bytes of prefix:** `.jpg` is only a name and content type; the body is plain MPEG-TS from byte 0.
- Links are unsigned, no expiry, not IP-locked, no cookies. Segment responses: `max-age=2592000`.
- Subtitles are real VTT/SRT; the VTT starts with a 5 s `kaa.lt` watermark cue in the corner. No ASS.

## Test shows

| show | AniList | found as | sub servers | dub (`en-US`) | qualities |
|---|---|---|---|---|---|
| One Piece | 21 | `one-piece-0948`, 12 pages, up to 1180 | ep 1 CatStream; ep 1100 VidStreaming | ep 1 listed, **no servers** | 360/720/1080 |
| Frieren | 154587 | `sousou-no-frieren-2d15`, 28 | VidStreaming (9 subs) | yes + de/es/fr/pt/hi/ta audio | 720/1080 |
| Frieren S2 | 182255 | `frieren-beyond-journeys-end-season-2-7dcd`, 10 | VidStreaming, CatStream | yes | 360/720/1080 |
| Your Name | 21519 | `your-name-467f` | VidStreaming (15 subs) | yes | 360/720/1080/**2160** |
| SPY x FAMILY P2 | 142838 | `spy-x-family-part-2-c1fd`, 13 | VidStreaming | yes | 360/720/1080 |
| airing: Tank Chair ep 9 | - | `tank-chair-4f01` | VidStreaming | yes, 8 audio languages, same day | 360/720/1080 |

First segments downloaded and checked with ffprobe: VidStreaming video for all five shows above plus One Piece 1100
(h264 720p to 2160p, mpegts), Frieren `jpn` and `eng` audio segments (aac stereo), CatStream video + audio. All at
offset 0. Video and audio are separate streams (the audio group must be loaded too).

## What the CDN needs (`tools/playback-check/probe.ts`, plain = impersonate everywhere)

| request | host | bare | ours | `Origin`/Referer krussdomi.com | CORS |
|---|---|---|---|---|---|
| master + variant | `hls.krussdomi.com`, `bl.krussdomi.com` | 403 | 403 | 200 (Referer **or** Origin, `kaa.lt` also accepted) | `*` |
| segments | `st1./bl1.habibikun.xyz` | 200 | 200 | 200 | `*` |
| segments | `st1./bl1.` the other three hosts | 403 | 403 | 200, but only with **`Origin: https://krussdomi.com`** (Referer alone 403, `Origin: https://kaa.lt` 403) | `*` |
| subtitles | `subst.`, `subbl.krussdomi.com`, `krussdomi.com/pinky-assets` | 403 | 403 | 200 | `*` |

The 403 is a Cloudflare firewall page (no challenge). → Everything goes through the relay with
`Origin: https://krussdomi.com` + `Referer: https://krussdomi.com/`.

## Library, ads, limits, stability

- **Library:** 3 171 listed shows (105 × 30 + 21 from `/api/anime`). Playable is fewer: of 14 Japanese shows sampled from
  pages 5/30/55/80/105, **8 had a working server, 6 had `servers: []`** (TV shows from 2010 to 2020 mostly). So roughly
  1 700 to 1 900 playable (wide error bar, small sample). In the sample every en-US locale of an older show was empty.
- Includes Chinese donghua (`zh-CN`) and a few borderline "uncensored" ONAs; not an adult site.
- Ads: Google IMA in the player, not visible to us. No redirect trap on the API path.
- Rate limits: none seen at ~1 request/s. Stability: every API/master try over ~15 minutes answered (5+ spread tries).

## KIND

**host.** Own ids, own player, own CDN hostnames; VidStreaming encodes are its own (multi-audio sets, 4K movie).
CatStream is a copy of Bilibili (Bstation) releases, but stored on the same kaa CDN.

**Re-check (independent, other shows):** Mob Psycho 100 ep 1 (CatStream), Gachiakuta ep 5 and Vinland Saga S2 ep 2
(VidStreaming) went from search to segments that ffmpeg decodes (1080p h264; jpn and eng AAC for VidStreaming). The
CatStream bitstream carries the encoder string `BILIAVC-VOD`, VidStreaming carries `Lavc60 / VAAPI` (kaa's own hardware
encode). CatStream is a **stored** copy, not a live proxy: `Last-Modified` of its segment is the same day as the ObjectId timestamp in
its path (2025-02-01). So `bstation` is where the rip was made, while the bytes are served by kaa: other sites that show
"KickAssAnime Cat" (e.g. Miruro) must map to the same upstream id, or duplicates are not dropped. BirdStream's MPD was 404
on a third episode too (Dandadan 4). More empty dubs: Mob Psycho 100 ep 1, Kaguya-sama S1 ep 3 and S3 ep 4 list `en-US`
but answer `servers: []` (sub: CatStream only); Gintama season 2 ep 1 has no server at all.

## Scores (0-10)

| library | reliability | subtitles | dub | ease | novelty | overall |
|---|---|---|---|---|---|---|
| 6 | 8 | 8 (soft, many languages, no ASS) | 7 (recent shows; weak on old ones) | 9 | 8 | **8** |

**Recommendation: build-host.** Treat `servers: []` as "no such episode" quickly, ignore BirdStream, one master for
sub + dub via `audioLang`.
