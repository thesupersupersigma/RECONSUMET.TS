# MeguAnimes (meguanime.com): recon notes (2026-11-30)

**Plain English:** The index calls this a scraper, but behind the scraped servers it has its **own static video library**: 5,166 shows,
71,429 sub and 38,543 dub episodes, filed under the AniList ID, at a predictable address, in 1080p, with soft subtitles and no protection of
any kind. One JSON file lists everything it has. That makes it one of the easiest and largest sources seen. The scraped servers behind its API
should be left alone: they are other sites' streams, re-wrapped, with tracking watermarks inserted.

## Domains

| domain | status |
|---|---|
| `meguanime.com` | main, Cloudflare, no challenge, `plain` |
| `meguanime.org`, `meguanime.net`, `anisakura.xyz` | 200 (same backend not verified) |
| `lib.meguanime.com` | the video library (Cloudflare in front of Caddy), `plain`, no headers |
| `cdn.meguanime.com`, `cdn2.meguanime.com` | relays for scraped streams and (login-only) downloads, not used |

## Own library ("vault"): all we need

| what | request | notes |
|---|---|---|
| **manifest** | `GET https://meguanime.com/api/vault-manifest` | 410 KB JSON `{ "<anilistId>": { "sub":[eps], "dub":[eps] } }`, `max-age=120`. No headers needed. Cache it (an hour) |
| playlist | `GET https://lib.meguanime.com/lib/<anilistId>/<sub\|dub>/<ep>/index.m3u8` | single media playlist (no master); segments relative (`e<ep>_NNNN.ts`, a few `seg_NNNN.ts`) |
| subtitles | `GET .../lib/<anilistId>/<sub\|dub>/<ep>/subs.json` | `[{code,label,file:"en.vtt",default}]`, files relative to the same folder. **404 = the video is hardsubbed** |
| extra | `/api/langinfo?al=<id>` | sub/dub counts, for the scraped servers, not the vault |

Episode numbers are per AniList entry (split cours and seasons match: 142838 has 13, 182255 has 10), so offset is always 0 and the match exact.
**Search:** the site searches AniList itself (`graphql.anilist.co`, mirror `taizen.moe/api/graphql`), it has no search endpoint of its own. For our interface: show id = AniList id;
`search()` can return manifest entries matched through our own catalog, with `anilistId` set. MAL IDs are not needed (the home page JSON carries `malId`).

### Checked (download + ffprobe, all TS starting at byte 0, no encryption)

| show | result |
|---|---|
| Frieren 154587 sub 1 | 1080p h264 + aac, clean picture, 9 soft VTT languages (ar, en, fr, de, it, pt-br, ru, es, ...) |
| Frieren dub 1 | 1080p, 1 VTT (en) |
| Frieren S2 182255 sub 10 | 1080p, en VTT |
| Your Name 21519 sub 1 | 1080p, no subs.json -> **hardsub** (seen on a frame) |
| SPY Part 2 142838 sub 13 | 1080p (dub 13 playlist + en VTT: 200) |
| Steel Ball Run 210482 sub 10 (airing) | 1080p, many languages incl. "English (Signs & Songs)" |
| Cowboy Bebop 1 sub 1 | 1448x1080 (BD) |
| 12 random manifest entries | 12/12 playlist + segment 200; 1080p or source resolution (1440x1080, 1076x720, 640x480); all 12 had soft subs (1-18 languages) |
| One Piece 21 | only 7 sub episodes (10, 492, 1167-1169, 1179, 1180): very long shows are mostly **missing** |

Airing shows on the home page: 33 of 39 listed were in the vault, usually complete up to the latest episode, dubs a few behind.
Bitrate varies (about 1 Mbit/s for most, ~9 Mbit/s for BD entries).

Playback probe (`lib.meguanime.com` playlist, segment, VTT): **200 with no headers in all six combinations, CORS `*`**. Direct play in a browser is possible. No IP lock, no token, no expiry,
no key. Segments are `immutable`, last-modified 25 Oct 2026 on the one checked. Subtitles are WebVTT with short `mm:ss.mmm` timestamps and `<b>/<i>` tags.

## Scraped servers (do not build)

`/api/{stream,kiwi,kaa,miruro,anipm,anikoto,anibd,dub,anilight,reanime-embed,...}?al=<id>&ep=<n>&lang=sub|dub` return `{source, tracks, intro, outro}` where `source` is an opaque
`https://meguanime.com/api/pl/<token>`. Upstreams per their own names: megaplay (`stream`), anikoto, kaa, miruro, anipm, animegg, anibd, anilight, animesalt, reanime/flixcloud
(redirects to `flixcloud.cc/e/...`), zoko, vidnest, aniwaves. Every playlist that comes out has **per-request canary marks**: a fake
`megu-canary` subtitle (`MG-XXXXXXXX.vtt`) and **an inserted canary video segment as the first segment of every relayed playlist** (re-check on Vinland Saga: anikoto, kaa, anibd, zoko, kiwi, dub: the same 37,976-byte 720p TS, 2.021 s, `/api/pl/canary/ts/MG-....ts`; anipm: an fMP4 one). They can trace and show a message to whoever re-streams. `/api/anibd` took about
2 minutes to answer. vidnest, zoko, aniwaves, animegg, hindi: 404 for Frieren; zoko and animegg answer 200 for Vinland Saga.
The app also knows adult resolvers (hstream, hhaven, ...); the site is not mostly adult and the vault checks showed normal anime only.

No canary was seen in the vault's own playlists (checked: plain segment lists, nothing inserted).

**Independent re-check (Vinland Saga 101348 ep 2 sub + dub, Violet Evergarden 21827 ep 4 sub):** 3/3 segments decode at 1080p, subs.json + en.vtt 200, segment and VTT probe 200 in all six combinations with CORS `*`.
The Violet Evergarden segment 0 does not start with an SPS (ffmpeg warns, decodes). Dubs can be missing where others have one (Bocchi 130003: 12 sub, 0 dub).

## Servers

| server | host | upstream | verified |
|---|---|---|---|
| Vault | `lib.meguanime.com` | `meguanime` | yes, sub + dub segments |
| everything else | `meguanime.com/api/pl/...` | others' | playlists only |

## Limits, stability

- ~60 requests to `lib`: two **502** (one segment, one range request; the same files worked on retry) -> retry once. One segment 1-2 s on a cache miss.
- No rate limit hit at ~1 request/s. 4 rounds over ~40 min OK.
- Risk: it is a small hobby site and the open library could be closed at any time. Be gentle (cache the manifest).

## Kind: host

Files sit on its own domain under its own layout, with its own manifest. They are lossless re-cuts of other sites' videos, at least in part: the Vinland Saga 2 sub's first cuts (6.340, 6.340, 10.385 s) are
exactly megaplay's cuts joined (3.003 + 3.337, 3.212 + 3.128, 10.385; cut lists compared, pictures not). The dub's origin was not compared. The copies and the server are its own (`last-modified` 27 Oct 2026, Caddy), so the kind stays host, so it keeps working when those sites die.

## Scores

library 8 (5,166 shows; long-runners missing), reliability 7, subtitles 8 (soft VTT, many languages, no ASS), dub 9, ease 10, novelty 9. **Recommendation: build-host, top priority** (vault only).
