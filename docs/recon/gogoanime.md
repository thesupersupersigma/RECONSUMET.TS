# Gogoanime (gogoanimes.cv): recon notes (2026-11-30)

> **Brand clone.** The original Gogoanime is gone; this is a WordPress site using its name. Plain requests only were used,
> none of its scripts were run. Pages load ad/pop scripts (`dq.tootersdarwin.com` and others): never open them in a browser.

**In plain English:** v1's domain `gogoanimez.to` is alive and now redirects to `gogoanimes.cv`. The site hosts nothing:
every episode is an iframe to MegaPlay (`megaplay.buzz`), the host many clones share. It works over plain HTTP, sub and
dub, with soft subtitles, but the catalogue is small (about 690 shows; SPY x FAMILY is missing entirely). Its only real value
to us is what it teaches about MegaPlay, documented below; any bigger MegaPlay front end is a better source.

## Domains

| domain | status |
|---|---|
| `gogoanimez.to` (v1) | 301 → `gogoanimes.cv` |
| `gogoanimes.cv` | 200, Cloudflare, no challenge, `plain` tier |
| `gogoanime.com.by` | 200, only used for `streaming.php` |

## Endpoints

| what | request | notes |
|---|---|---|
| search | `GET /?s=<q>` | results `a[href^="/anime/<slug>/"][title]`. Loose full-text search, also matches synopses |
| show | `GET /anime/<slug>/` | range buttons carry `data-range-start`, `data-range-end`, `data-seri`; inline script has `nonce: '<hex>'`. **No AniList/MAL id** |
| episodes | `POST /wp-admin/admin-ajax.php` (form) `action=load_episode_range&range_start=&range_end=&seri_id=&nonce=` | `{ success, data: html }`, links `/<slug>-episode-<n>/`. 100 per range, verified on One Piece 1081-1180 |
| episode | `GET /<slug>-episode-<n>/` | one `data-video="<escaped iframe>"` per audio: `gogoanime.com.by/streaming.php?ep=<n>&type=sub\|dub` |
| wrapper | `GET streaming.php?…` | iframe `https://megaplay.buzz/stream/s-2/<n>/<sub\|dub>`; `<n>` = the same `ep` number, so this request can be skipped |

The REST API has no anime route (404). Other servers: none, MegaPlay only.

## MegaPlay (upstream `megaplay`), as it is today

**Changed since v1:** `getSources` no longer returns `sources.file` in the clear.

1. `GET https://megaplay.buzz/stream/s-2/<ep>/<sub|dub>` (Referer `https://gogoanime.com.by/`) → `data-id="<id>"` on `#megaplay-player` (`data-realid` = `<ep>`, `data-mediaid` = show).
2. `GET https://megaplay.buzz/stream/getSources?id=<id>` with `X-Requested-With: XMLHttpRequest` and Referer `https://megaplay.buzz/`.
   The page's own client rewrites this to `getSourcesNew`; both work and have the same shape:
   `{ tracks: [{ file, label, kind, default?, ass?, fonts?, styled? }], intro: {start,end}, outro: {start,end}, server, image, enc, t }`.
3. Decrypt `enc` (base64url): **AES-256-CBC**, key = ASCII `i?LMTAx0Q6,:}50U` **zero-padded to 32 bytes**, IV = ASCII
   `W0;27ToaUpl_P%'c` (16 bytes), PKCS#7 → JSON `{ "file": "https://fetch.nexabloom.top/anime/<32hex>/<32hex>/master.m3u8" }`.
   Both constants sit in `megaplay.buzz/lib/e1-player.min.js` as `SOURCE_ENC_KEY` / `SOURCE_ENC_IV` (read them from there if decryption fails).
4. The player also appends `?t=<type>&token=<…>` (an HMAC made in the browser, 90 s). **Not needed today:** the master answered
   200 without it on all 8 streams tried.
5. `tracks` with `kind: "captions"` are VTT files; the `thumbnails` one is the sprite sheet. The player also supports styled ASS (`ass`/`fonts`/`styled`)
   tracks; none of our samples had one (not verified).
6. Failover list: `GET /lib/check_domain.json` → `{ fallback, failed[] }`: if a CDN host is in `failed`, swap its hostname for `fallback`. (Segments live on rotating hosts.)

Master: 1080p only on older shows, 360/720/1080 on newer ones; audio muxed. Variant: no key; segment names rotate fake
extensions (`.jpg`, `.html`, …) on random hosts (`<rnd>.fluxnode.ink`, `rapidcore.casa`, `shadowcdn.lol`, `orbitcdn.monster`,
`novacdn.autos`…). **0 bytes of prefix:** MPEG-TS from byte 0. (The client code has a "strip 252 bytes" path, only for `?s=tcdn` TikTok-CDN embeds; not seen here.)

Probe (`--referer https://megaplay.buzz/`, plain = impersonate):

| request | host | bare | ours | MegaPlay's Referer + Origin | CORS |
|---|---|---|---|---|---|
| master, variant | `fetch.nexabloom.top` | 403 | 403 | 200 | `*` |
| segment | rotating hosts | 403 | 403 | 200 (Referer alone is enough) | `*` |
| subtitles | `<rnd>.distantdaydreams.org` | 403 | 403 | 200 | `*` |

The 403 is a Cloudflare firewall page, no challenge. No IP lock or expiry seen in the URLs.

## Test shows

| show | AniList | found | sub | dub | ffprobe |
|---|---|---|---|---|---|
| One Piece | 21 | `one-piece`, up to 1180 | ep 1 and 1180 | ep 1 | 1180: h264 1080p + aac |
| Frieren | 154587 | yes | 9 subtitle languages | yes | sub and dub segment ok |
| Frieren S2 | 182255 | yes | English | listed (not downloaded) | sub ok |
| Your Name | 21519 | yes | listed (not downloaded) | yes | dub ok |
| SPY x FAMILY P2 | 142838 | **no SPY x FAMILY at all** (search, direct slugs and sitemap) | - | - | - |
| airing: "Hello, I am a Witch…" ep 9 | - | same day | 9+ subtitle languages ("CR …") | - | ok |

## Library, limits, stability

- **Library:** ~690 shows (anime sitemap has 691 entries); 15 post sitemaps of episodes. The A-Z list has 50 per page.
  Has a hentai genre tag, but it is a normal anime catalogue.
- No rate limit seen. Pages are heavy (~145 KB). 4+ tries over 20 minutes all 200.

## KIND

**mirror** of `megaplay` (iframe to `megaplay.buzz`, segment hosts and path layout `/anime/<32hex>/<32hex>/` are MegaPlay's).

## Scores (0-10)

| library | reliability | subtitles | dub | ease | novelty | overall |
|---|---|---|---|---|---|---|
| 3 | 5 | 7 | 6 | 7 | 1 | **3** |

**Recommendation: skip.** Build MegaPlay as a shared extractor (section above) behind a bigger front end that exposes AniList/MAL ids.
