# AniChan: recon notes (2026-11-30)

**In plain English:** AniChan is a polished aggregator keyed by AniList ids. It has no videos of its own: every stream is
another site's playlist (MegaPlay/Anikoto, Zokoanime, KickAssAnime) passed through one proxy. Its server list sits behind
an anonymous session and an encrypted reply, with a Cloudflare Turnstile check that is switched off today but can be
switched on at any moment. Going to the upstreams directly is simpler and safer. Its useful find is **Zokoanime**, an
independent video host that can be read by AniList id with almost no work.

## Domains

`anichan.to` (Next.js, Cloudflare, no challenge, plain tier); stream proxy `c.toroplay.cymru`.

## Endpoints (all `plain`)

| what | request | notes |
|---|---|---|
| search | `GET /api/suggest?q=<q>` | AniList objects: `id` = **AniList id**, `idMal`, titles, format, episodes |
| episodes | `GET /api/watch/episodes?anilistId=<id>` | `{episodes: 1180, sources:[…], dubAvailable}`: only a count. Verified for 21, 154587, 182255, 21519, 142838, 101 |
| session | `POST /api/watch/session` `{"token":""}` | the web player's own anonymous start. Cookie `anichan_ws` (2 h) + nonce `n`. `GET /site-config` → `turnstileSiteKey: null` (Turnstile off today); with a key set, a solved token would be required and we would stop there |
| servers | `GET /api/watch/servers?anilistId=&ep=&category=sub\|dub&tier=fast\|rest` | 401 `{"detail":"session"}` without the cookie; without the `X-Wk` key id and a valid tier the list was empty |

With header `X-Wk: <key id from the JS>` the reply is `{v:1,i,d}`: AES-GCM, iv `i`, key = HMAC-SHA256(key = A xor B, message
= nonce `n`), where A and B are two base64 constants next to the key id in the site's shared JS chunk (`7621-….js` today).
The constants are tied to the site build, so this breaks on every redeploy. Not written down further: not worth building.

Show pages: `/anime/<anilistId>/<slug>`. Sitemaps list 8285 + 2716 show pages (catalogue, not all playable).

## Servers (decrypted lists for 21, 154587, 182255 sub+dub, 21519, 142838, 208025)

| name (label) | upstream id | real playlist host | Referer it uses |
|---|---|---|---|
| `megaplay_hd1` (HD-1) | megaplay | `megap.shiora.top` | `megaplay.buzz` |
| `megaplay_hd2` (HD-2) | megaplay | `ncdn.imgnex.top` | `megaplay.buzz` |
| `anikoto` (vidstream) | megaplay | `fetch.nexabloom.top` | `megaplay.buzz` |
| `aniwatchtv` (zoko) | **zoko** | `hls.dramahot.top`, segments `hls1.drama1.cfd` | `zokoanime.video` |
| `kaa` | kaa | `hls.krussdomi.com`, segments `st1.*.xyz` | `krussdomi.com` |

Streams: `c.toroplay.cymru/api/watch/m3u8?url=…&ref=…&e=…&s=…` (signed, about a month or more ahead), segments
`/assets/<base64 of url + ref>`, subtitles `/api/watch/vtt?…`. The proxy already removes the 252-byte prefix of HD-1.
Probe: 200 for bare / our site / its Referer, CORS `*` on playlist, segment and subtitle → playable directly.

**Verified (Frieren S2 ep 1 sub, through the proxy, ffprobe):** HD-1, HD-2 and vidstream: 752,376 bytes, MPEG-TS, 0 prefix,
h264 1080p + aac, same SHA-256 as MegaPlay's own segment (all three compared). zoko: TS, 0 prefix, 360p variant h264 + aac.
kaa: TS 1080p h264 + separate aac audio playlist (ja + en). Dub list returned the same servers; the dub segment was
downloaded from zoko (below), not through the proxy.

Subtitles: soft VTT (MegaPlay's languages; kaa up to 15 on Your Name; zoko English). For Your Name the MegaPlay and zoko
copies are marked `hard`.

## Zokoanime (`zokoanime.video`): the upstream worth having

Public embed API ("Embed Anime on Any Website", docs at `/docs`), plain tier, no key:

- `GET https://zokoanime.video/stream/ani/<anilistId>/<ep>/<sub|dub>` or `/stream/mal/<malId>/<ep>/<sub|dub>` →
  `window.__P="…"` → base64, XOR with `otaku-embed-v1` → JSON `src` (master), `subtitles[]`, `skip`, `edges.hosts`
  (interchangeable hosts). Verified for 182255 (ani), 59978, 50602 dub, 63509 ep 9 (airing), 32281.
- master `hls.dramahot.top/p/…/master.m3u8?v=…`: 360p, 720p, 1080p **of its own encode** (different path layout, size
  and segment length than MegaPlay, so a really independent copy, though it carries the same hard-subbed source for Your Name).
- segments `hls1.drama1.cfd/s/…/1080/seg_00000.ts.jpg`, plain MPEG-TS, **0 bytes** prefix. Frieren S2 ep 1 sub (1,707,792
  bytes) and dub (2,923,964 bytes) at 1080p checked with ffprobe: h264 + aac. No key.
- Probe: master/variant: bare 403, our site 403, `Referer: https://zokoanime.video/` 200, CORS `*`. Segment and VTT: bare 200,
  **our site 403** (foreign Referer refused), its Referer 200, CORS `*`. Needs a relay that sends the Referer (or
  no-referrer for segments, not verified in a browser).
- Subtitles: English VTT only in what we saw; dub tracks too. Loads an ad script on the embed page (never run).
- 3 tries: 200 in 0.4-0.6 s. Library size not verified.

## Ads, limits, stability

Ad scripts on the site (aclib, AdSense). No limit hit. 3 of 3 tries 200 in 0.25 s.

## Kind: mirror

Every stream URL names its upstream in the `url` parameter; no host of its own was seen.

## Scores

| library | reliability | subtitles | dub | ease | novelty |
|---|---|---|---|---|---|
| 8 | 4 | 7 | 8 | 3 | 2 |

**Recommendation: skip** (session + encrypted reply + a Turnstile switch, for streams we get directly). Build `megaplay`
(kotoplay.md), consider a `zoko` extractor/source from the section above, and see kaa.md for KickAssAnime.
