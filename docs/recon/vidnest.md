# VidNest: recon notes (2026-11-30)

**In plain English:** VidNest is an embed player addressed by AniList id (used by Shonen, AniMotvslash, Anigum, Animeya). It hosts nothing for anime: its three servers are only **EchoVideo** (AniWaves and
123AnimeHub) and **MegaPlay**, all already on our list. The API that was down or answering 403 in the earlier notes works today. Skip as a source. The one useful idea is that it finds an
EchoVideo stream directly from an AniList id.

| question | answer |
|---|---|
| alive / tier | `vidnest.fun` 200, **plain**. API `promox.vidnest.fun` 200 on **plain**; the old `new.vidnest.fun` is still down (522/523 in 3 of 3 tries) |
| robots.txt | `vidnest.fun`: no rules for anyone, only Cloudflare's content-signal notice |
| API call | `GET https://promox.vidnest.fun/<server>/<anilistId>/<ep>/<sub\|dub>?_n=<base64url of 16 random bytes>`. `_n` missing: 403 `missing or invalid nonce` (a likely reason for the 403 in animeya.md). Sent with Referer and Origin `https://vidnest.fun`; without them not tested |
| reply | `{d, n, v}`, decoded as in [anigum.md](anigum.md) (AES-256-GCM, key = SHA-256 of `<n>\|<fixed string>`): **reimplemented and run, works** |
| ads | popunder scripts on the page |

## Servers (what the decoded replies name)

| name on page | path | upstream | hosts in reply | sub / dub |
|---|---|---|---|---|
| Megaplay (a wrong label) | `animehub/<id>/<ep>/<a>` | **`echovideo`** (123AnimeHub, `play2.echovideo.ru` as Referer) | `eu-cdn1.dragonbyte.cc/cdn/...` | yes / yes |
| Aniwave | `aniwave_hls/<id>/<ep>/<a>` | **`echovideo`** (AniWaves Vidplay, `play.vhscdn.to`) | `ru-cdn1`, `ru-cdn2`, `ru-ri-cdn3.dragonbyte.cc/cdns/...`, `px.dpopdrop89.store` | yes / yes |
| Anitaku | `hianime/anime/<id>/<ep>/<a>/hd-2` | **`megaplay`** (its `tcdn` server) | `megap.shiora.top`, soft VTT on `*.distantdaydreams.org`, intro/outro times | yes / yes |
| AnimePahe page | `/animepahe/<id>/<ep>/<a>` | **not AnimePahe any more**: the page's bundle calls the same three APIs | same | |

`vidnest.fun` advertises a Hindi mode: for Frieren 1 and 2 the `animehub` "HINDI" reply is the **same file path as sub**, so there is no Hindi audio behind it. `aniwave_hls` relabels it "SUB".

## Tests

| request | result |
|---|---|
| Frieren 1 sub and dub, all 3 servers | 6/6 |
| One Piece 1100 sub, all 3 servers | 3/3 |
| Frieren S2 2 dub (`aniwave_hls`), SPY x FAMILY Part 2 ep 3 dub (`hianime`) | OK |
| SPY x FAMILY Part 2 ep 3 sub (`animehub`) | 502 error page |
| repeats 1 to 5 minutes apart | Frieren 1 dub on `animehub` and `aniwave_hls` answered again |

First segment, Frieren 1 dub, ffprobe: `animehub` and `aniwave_hls` both h264 1280x720 + aac, TS at byte 0, no key, 200 on bare / foreign / own Referer (`animehub` CORS `*`, `aniwave_hls` none). The segment has the same size (1 115 028 bytes) on both, which fits
"same encode". MegaPlay's segment was not fetched (documented in kotoplay.md).

**Scores:** library (its upstreams') 8, reliability 5 (down earlier today, hosts changed), subtitles 5, dub 8, ease 7, novelty 1; overall 2.

**Recommendation: skip.** Nothing behind it is new. If AniWaves title matching fails on a show, `aniwave_hls` is an optional exact-id backup, at the price of an API host that has already moved and a key read from its bundle. The movie/TV servers were not looked at.
