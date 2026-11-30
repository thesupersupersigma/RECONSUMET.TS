# AniGum: recon notes (2026-11-30)

**In plain English:** AniGum (backend name "AniRose") is a fan page on top of AniList/MAL data that resolves streams from other sites in the browser:
MegaPlay, VidNest and MegaVid. Some shows also have the site's own uploads on the Byse file host, but Byse demands a captcha before it plays, so those are out of
reach. Everything else is MegaPlay (which other sources already give) or was dead today. Nothing to build.

Measured on tsss-server (Linux, home connection).

## Domains

`anigum.com` (Vite SPA, Cloudflare, no challenge, plain tier, 200 on all 3 tries), API `anirose.space`, stream proxy `p.anirose.to` (wants a signed `token`, not tried).
The bundle also names `anigum.xyz/.site/.online`, `anirose.to/.site` (not verified). The index says an account is required; the calls below answered without one.
The index groups it with StreamX (`streamex.sh`), AniCine and AniKairo: different code was not compared (not verified).

## Endpoints (plain, `Origin`/`Referer` anigum.com sent)

| what | request | notes |
|---|---|---|
| browse | `GET https://anirose.space/api/filter?page=1` | AniList data keyed by **MAL id**, AniList covers |
| own servers | `GET https://anirose.space/api/custom/servers/<malId>/<ep>[?lang=sub\|dub]` | `[{provider, url, lang, episode, payload}]`, `[]` if none |
| TV shows | `GET https://anigum.com/customAnime/all-custom.json` | 2160 mostly western series/films (ids from 10,000,000), not anime |

The library is whatever AniList lists; what plays depends on the mirrors. No episode list of its own.

## Servers (order in the player, all tried on Frieren)

| server | how | upstream | state 2026-11-30 |
|---|---|---|---|
| Byse ("byse" dub, "byse-hardsub" sub) | `/api/custom/servers`, embed `bysewihe.com/e/<code>` | own Byse account (titles like "ao … dub") | **captcha**: `GET /api/videos/<code>/embed/settings` → `captcha_required:true`. Not attempted. Only 5 of 15 MAL ids had any (52991, 59978, 50602, 51009, 11061; none for One Piece or Your Name). Subtitles of some as `/api/subs/<id>.vtt` |
| megaplay-direct | `p.anirose.to/?mal=<id>&episode=<n>&lang=` | `megaplay` | not verified here (documented elsewhere) |
| vidnest | `new.vidnest.fun/hianime/anime/<id>/<ep>/<sub\|dub>[/hd-2]?_n=<nonce>` | `megaplay` | **down**: 522, 523, 522 over 10 min (origin not answering). Only the `vidnest.fun` page itself loads |
| megavid | `GET megavid.buzz/aniwave/<al\|mal>/<id>/<ep>/<sub\|dub>/source`, `megavid.buzz/mal/<malId>/<ep>/<sub>/source` | `animex` (proxying `yuki` = MegaPlay, `zuna`, `nero`) | the API answers (no Referer needed), but the playlist host `s-90.megavid.se` **does not exist in DNS** (NXDOMAIN, two resolvers, 5 of 5 replies) |
| animanga | `animex.animanga.fun/anime/<id>/<ep>/sub` | not known | 404 "no m3u8 in getSources" |
| AnigumV2 | `agum.player4me.xyz`, `anigum.uns.bio`, `anigum.p2pplay.pro` | own P2P player accounts | no episode we checked has one, and the admin panel has buttons that delete them |
| TV shows | `vsembed.ru`, `new.vidnest.fun/<16 names>` | various | not anime, not verified |

VidNest decryption, in case it comes back (read from the bundle, not run): send `_n` = base64url of 16 random bytes. Reply `{v:2, d, n}`: key = SHA-256 of `<n>|K3p8vQ2mX9rL5wZ0fN7bG1sH4tJ6dC9_y8S3wM1nQ5pL2`, `d` = base64url(12-byte IV + ciphertext + tag), AES-256-GCM → JSON. An older reply
`{encrypted, data}` is base64 with the alphabet `RB0fpH8ZEyVLkv7c2i6MAJ5u3IKFDxlS1NTsnGaqmXYdUrtzjwObCgQP94hoeW+/=`.

**No segment could be downloaded through this site** (Byse = captcha, VidNest = down, MegaVid = dead host). So no CDN probe, no ffprobe result, sub/dub/qualities not verified.

## Protections, ads

ShareThis and Google Tag Manager; Cloudflare JS detection only. Byse runs ads. Community/account features need a Firebase login (not used).

Kind: **mixed** (a small set of own Byse uploads, the rest mirrors).

## Scores (0-10)

library 5 (not verified), reliability 2, subtitles 3, dub 3, ease 2, novelty 1. Overall 1.

**Recommendation: skip.**
