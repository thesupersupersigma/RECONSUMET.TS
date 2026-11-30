# Animotvslash: recon notes (2026-11-30)

**In plain English:** Animotvslash is two sites in one. For shows airing since autumn 2025 it encodes and uploads its
own files (hardsub, and for new episodes also soft subs with ASS + fonts, plus dubs) and stores them in three places: its own
proxy `ia.animotvslash.ru`, a Rumble account, and videas.fr. For everything else (about 97 % of its 79,000 episode
pages) it embeds megaplay, AnimePahe/kwik and other aggregators by AniList id. AniList ids are exposed everywhere, and the whole useful part
works on the plain tier if the right Referer is sent. The Rumble copies even play directly in a browser without a relay.

## Domains

| domain | status (plain / impersonate) |
|---|---|
| `animotvslash.org` | main site, WordPress ("animestream" theme). 200 / 200 |
| `animotvslash.to` | newer SvelteKit front-end over the same database, JSON data. 200. Same ids and slugs |
| `animotvslash.ru` | third front-end: `/home` = **cf-challenge**; `/watch/<anilist>/<ep>` and `/api/…` with a site Referer = 200 |
| `animotvslash.nl`, `animotvslash.net` | **cf-challenge** (.nl on both tiers, .net plain) |
| `animotv.ru` | list of official domains |
| `player.animotv.ru`, `ia.animotvslash.ru` | player + video: **403 `cf-block` without a site Referer**, 200 with one, both tiers. Not a challenge: plain hotlink protection |

"cf-block" 403s come at once for a missing Referer; they aren't rate limits (a request with Referer right after succeeded).
Turnstile: the `.to` front-end asks for Turnstile before revealing embed links (`watchCheck` site key in its data). `.org` doesn't: take the embeds
there. `.org` and `.ru` load popunder/ad scripts; irrelevant to us.

## Endpoints

| what | request | notes |
|---|---|---|
| search | `GET https://animotvslash.to/search/__data.json?q=<q>` | SvelteKit/devalue data: `nodes[2].data` is a flat array, values are indexes into it, element 0 is the root. `list.items[]`: `slug`, `title`, `jp` (romaji), `type`, `status`, `latest`, **`anilist`**, `counts {sub,dub,total}`; `list.page/pages/total` (how `pages` is filled looked off: 62/62; page 2 not tried) |
| show | `GET https://animotvslash.to/anime/<slug>/__data.json` | `s`: `title, jp, japanese` (synonyms), `anilist`, `season`, `episodes[]` (`slug`, `number`, `title`, `lang {sub,dub,raw}`, `tracks`). All episodes in one answer (One Piece 685 kB) |
| server list | `GET https://animotvslash.to/watch/<ep-slug>/__data.json` (10 kB) | `ep.servers[]`: `label`, `group` sub/softsub/dub, `kind` **`animo`** (own) / `embed`, `host`, `player` (`animo-p`, `jw_hls`, `plyr_hls`), `parts`. No URLs. Use it to see cheaply if an episode has own files |
| **embed links** | `GET https://animotvslash.org/<ep-slug>/` (350 kB; One Piece 2.1 MB) | `<option value="BASE64" data-index="n">Label</option>`; base64 → HTML with `<iframe src="…">`. Label prefix `Sub` / `SoftSub` / `Dub`, suffix = server |
| player JSON | `GET https://player.animotv.ru/v/<id>.json`, **`Referer: https://player.animotv.ru/`** (or the site) | for `https://player.animotv.ru/e/<id>` links (ANIMO-P), below |
| other own players | `GET https://animotvslash.org/{jw-player,plyr-player,vidstack-player}/i-<id>/`, **`Referer: https://animotvslash.org/`** | inline JS config: `src : "https:\/\/…"` (unescape `\/`). jw = Rumble (ANIMO-M), plyr = ia/videas HLS (ANIMO-H), vidstack = ia/videas (ANIMO-D/-O) |
| alternative search | `POST /wp-admin/admin-ajax.php` `action=ts_ac_do_search&ts_ac_query=<q>` or `GET /?s=<q>` on `.org` | no AniList id |
| counts | `GET /wp-json/wp/v2/anime?per_page=1` | `x-wp-total` |

Episode slugs vary (`frieren-…-episode-1-2`, numbers padded `01`): take them from the show data. On recent seasons the dub is sometimes a separate
show (`…-season-2-dub`), otherwise it's on the same page. On `.org` show pages the first `bx<id>` image isn't
the show's AniList id; use `.to`'s `anilist` field.

| test show | slug | episodes | own files? |
|---|---|---|---|
| One Piece (21) | `one-piece` | 1180 | newest yes; 1159 Rumble; 100/500/900/1100 embeds only |
| Frieren (154587) | `frieren-beyond-journeys-end` | 28 | no (mirrors) |
| Frieren S2 (182255) | `…-season-2`, `…-season-2-dub` (6 eps) | 10 | yes (videas), hardsub |
| Your Name (21519) | `your-name` | 1 | no (mirrors) |
| SPY x FAMILY Part 2 (142838) | `spy-x-family-cour-2` | 13 | no (mirrors) |
| airing: "…Reborn as a Goblin?" (209219) | `so-whats-wrong-with-getting-reborn-as-a-goblin` | 9 | yes, hard + soft |

**Library:** 6,328 shows / 78,917 episode pages (`x-wp-total`). **Own files:** 1 of 35 random episode pages had one; 14 of the 14
newest had `ia.animotvslash.ru`; of 21 random shows (with episodes) from Fall 2025 to Fall 2026, about 17 had own files on ep 1. So own encodes ≈ the simulcasts since
Oct 2025, about 250-300 shows (estimate), each season about 60-90 entries. Storage by age: Fall 2025 and Winter 2026 =
videas.fr, Spring and Summer 2026 = Rumble, since about Nov 2026 = ia + Rumble + ANIMO-P JSON with soft subs.

**Data errors:** One Piece **episode 1**'s ANIMO-P links (sub, soft, dub) really contain **episode 1159** (the JSON `title` says EP1159; confirmed by a
frame). The JSON `ep` field repeats the page's number, so it can't catch this; compare the number in `title` (`- 09`, `S01E10`, `EP1159`) with the wanted
episode and drop the server if they differ.

## Own servers

### ANIMO-P: player JSON → `ia.animotvslash.ru` (upstream `animotv`) + Rumble alternative

`GET /v/<id>.json` returns: `anilist`, `mal`, `ep`, `title`, `lang`, `master` (HLS), `alt[]` (Rumble HLS, then a second ia HLS),
`subs[] {url, lang (3-letter), label, default, forced}`, `fonts[] {names[], url}`, `skip` = `op=02:22-03:49;ed=21:51-23:17`
(intro/outro as mm:ss), `thumbs`, and sometimes `main_audio` + `audio_tracks[]`. No decryption.

- **Master** e.g. `https://ia.animotvslash.ru/s/s1/ss/<id>/hls/master.m3u8`: 1080p/720p/480p, unencrypted. Variant: `seg_0000.ico`, `seg_0001.js`,
  `.css`, `.woff2`, `.webp`… Extensions and MIME types are fakes: **the bytes are raw MPEG-TS from byte 0, 0 prefix bytes** (verified: sub
  and dub segments, h264 1920x1080 + AAC). Served `zstd` content-encoded when the client accepts it, so the relay must request `identity` or decode.
  MIME is `image/x-icon`, `text/css`…: rewrite to `video/mp2t`.
- `alt[1]` (and ANIMO-D) `https://ia.animotvslash.ru/animo-audio-<id>-v/hls/master.m3u8` is a proxy of the **archive.org item** `animo-audio-<id>-v`
  (1080p only, TS from byte 0). Recheck on Blue Box S2 ep 8: `https://archive.org/download/animo-audio-<id>-v/hls/1080/seg_0000.js` returned the
  byte-identical segment with no Referer (no CORS header, so relay only). Uploads are the operator's, storage is archive.org's.
- **Multi-audio soft-sub episodes can also be on the `/s/s1/ss/` layout** (recheck, Blue Box S2 ep 8 SoftSub/Dub): the master's TS segments are then
  **video only** too (`CODECS` lists only `avc1…`) and the audio is in the `.bin` files below. Don't decide by path: if the JSON has `main_audio`, build the
  synthetic audio group. There the `SoftSub` and `Dub` JSONs are the same file set; only `lang` (`sub`/`dub`) and the default subtitle track differ, and
  English is `audio_tracks[lang=eng]`.
- Second layout `/hf/ss/<id>/hls/…` (older, multi-audio episodes): fMP4, `#EXT-X-MAP` `init_1080.ico` + `seg_*.ico/.css/.js`, again 0 prefix bytes (verified), **video only**; 1080/720/540/360p.
  The audio is in `main_audio.url` (Japanese) and `audio_tracks[].url` (English…): a `.bin` file =
  **4096-byte header starting `ANIMO-AUDIO\n` (zero-padded), then one fMP4** with a `sidx`. Verified: `a2.bin` from byte 4096 is AAC
  48 kHz stereo, language `eng`. Algorithm (from the player's JS): range-read the head; if it starts with `ANIMO-AUDIO\n`, base = 4096, else
  0; walk boxes from base; init = [base, end of moov); parse `sidx` (timescale, first_offset, refs size+duration); write a byte-range playlist
  `#EXT-X-MAP:URI="<url>",BYTERANGE="<init len>@<base>"`, then per ref `#EXT-X-BYTERANGE:<size>@<offset>` starting at base + sidxEnd + first_offset. Then add
  `#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="ext-aud",…` per track to the master and `AUDIO="ext-aud"` to each variant. So our proxy has to synthesize
  a master for these; plain episodes don't need it.
- **Soft subs**: ASS (real fansub/CR styling) and SRT, often many languages: "Reborn as a Goblin" 9 = 1 English ASS + fonts;
  "Spare Me, Great Lord! 3" 11 lists 10 languages, "Tank Chair" 9 lists 17. URLs on `ia.animotvslash.ru/s/s3/…/1.ass` (Referer needed) or
  `cdn.jsdelivr.net/gh/…` (open). Verified: ASS downloaded, 300 Dialogue lines. Font file 200 with Referer.
- Dub: own JSON for `Dub - ANIMO-P` (Overgeared 10: separate 1080p HLS + `.ass` + `.srt`; segment verified). Audio language by ear: not verified; the English `.bin` track above is
  tagged `eng`.
- `SoftSub` JSON = clean video with subs outside; `Sub` JSON = hardsub video.

### Rumble (ANIMO-M, and `alt[0]` of ANIMO-P; upstream `rumble`, files uploaded by animotv)

`https://rumble.com/hls-vod/<id>/playlist.m3u8` → 1080/720/480/360p variants on `hugh.cdn.rumble.cloud/…haa.tar?r_file=chunklist.m3u8&…`
(unsigned), TS segments as byte ranges of a `.tar` via query params. Verified: 1080p segment of "Goblin" 9 (sub) and One Piece 1 dub link, TS from byte 0, h264+AAC. **No Referer, no IP lock seen, CORS `*`**: the only direct-playable server here.
For softsub episodes the Rumble copy of the SoftSub JSON plays with the same ASS files.

### videas.fr (ANIMO-H/-M of Fall 2025-Winter 2026, upstream `videas`)

`https://cdn.videas.fr/v-medias/…/playlist.m3u8` (360-1080p fMP4, verified 360p init + segment) and
`https://cdn4.videas.fr/<hex>/<name>-mp4-source.mp4` (the original 1080p MP4, e.g. 1.6 GB for Frieren S2 1). CORS `*`, no Referer needed; **it answers 403 if the
Referer is animotvslash.org** (they banned it), so send none. Hardsub.

### File hosts with their own uploads (labels Moon, VIDH, Moly, Wish, VIDA, TF, MP4, Hydrax; `SoftSub` and `Dub` versions too)

| label | host | upstream id | how | checked |
|---|---|---|---|---|
| VIDH | `morencius.com` (VidHide) | `vidhide` | p,a,c,k,e,d `links.hls2` m3u8 (signed: `t,s,e=129600,asn`; IP prefix/ASN in the link) | segment OK, TS 1080p from byte 0 (recheck: Black Clover S2 ep 9's file was already deleted, page 200 with "File is no longer available"; ep 8's page unpacks, but its `acek-cdn.com` master timed out 3/3 on both tiers: treat VIDH as unreliable) |
| Moly | `vidmoly.org` | `vidmoly` | m3u8 in plain page text (signed: `t,s,e,i,asn`), `prx-*.vmpx.online`, Referer vidmoly sent | segment OK, TS 1080p from byte 0 |
| MP4 | `www.mp4upload.com` | `mp4upload` | `player.src({src:"https://a3.mp4upload.com:183/…/video.mp4"})`; needs Referer `https://www.mp4upload.com/` (403 without), no CORS header | ffprobe OK, 1080p (moov can be at the end: a first-3-MB check is not enough; recheck Aoashi S2 ep 9) |
| VIDA | `vidara.to` | `vidara` | page POSTs `{filecode, device}` as JSON to its API; DDoS-Guard header, 200 | stream not verified |
| Moon | `bysezoxexe.com` (Byse) | `byse` | SPA shell | stream not verified |
| Wish | `hgcloud.to` (StreamWish) | `streamwish` | JS loader page | not verified |
| TF | `todayfiles-play.com` | `todayfiles` | loader page | not verified |
| Hydrax | `abyssplayer.com` | `abyss` | encrypted player | not verified |

## Mirror servers (most of the library, all keyed by AniList id)

| label | URL | upstream | status |
|---|---|---|---|
| HD0 | `animotvslash.ru/watch/<anilist>/<ep>?lang=sub\|dub&embed=1` | `flixcloud` (default server "Koto"), `megaplay` (Animo-SS), `kaa` (KAA), `aniwaves`, `mmani`, `xanime`, `animeheaven` (Heaven), `kwik` (Kiwi), `anipm` (APM) | Corrected by the recheck: an aggregator, `kwik` is only one of 11 choices. `GET https://animotvslash.ru/api/stream/sources/<server lowercase>?anilistId=&episode=&lang=` answered 200 JSON for koto, animo-ss, kaa, aniwaves, mmani, heaven (tokenized `stream.`/`edge2.animotvslash.ru/v/…` proxy URLs; koto's `embeds` are `flixcloud.cc`), 404 for xanime, 500 for apm. Kiwi: `GET https://animotvslash.ru/api/stream/watch?anilistId=&episode=&lang=` with a site Referer answered 200 JSON: AnimePahe's `kwik.cx/e/…` embeds (360/720/1080p). Its JS lists kwik, megaplay, vidwish, animegg, flixcloud, anizone, kaa as proxied upstreams. Stream not fetched |
| HD4 | `megaplay.buzz/stream/ani/<anilist>/<ep>/sub\|dub` | `megaplay` | embed page 200 on plain (`data-id` present); stream covered by other recon |
| HD2 / HD3 | `vidnest.fun/anime/…`, `vidnest.fun/animepahe/…` | `vidnest` / `kwik` | page 200, stream not verified |
| HD1 | `tryembed.us.cc/embed/anime/<anilist>/<ep>/sub` | `tryembed` | flaky: 200 then **410 Gone** on the second try; stream not verified |

Nothing here is worth mirroring through Animotvslash: megaplay and kwik are better taken from their own sites. Handy by-product:
`api/stream/watch` is an AniList id → kwik embed map.

## Direct playback

Range/size-tolerant copy of `tools/playback-check/probe.ts` (same header sets); plain and impersonate identical:

| request | host | bare | ours | site's Referer | CORS |
|---|---|---|---|---|---|
| master, variant, segment, ASS | `ia.animotvslash.ru` | **403** | **403** | 200 | `*` |
| master, variant, segment | `rumble.com`, `hugh.cdn.rumble.cloud` | 200 | 200 | 200 | `*` |
| HLS master | `cdn.videas.fr` | 200 | 200 | **403** | `*` |
| MP4 | `cdn4.videas.fr` | 206 | 206 | 206 | `*` |
| MP4 | `a3.mp4upload.com:183` | 403 | 403 | 206 | none |

`ia.animotvslash.ru` accepts a Referer of player.animotv.ru, animotvslash.org or .to. No AES keys anywhere; no cookies; own links unsigned,
no expiry seen over 25 minutes; not IP-locked as far as one IP can tell.

## Stability

`.to` home 4/4, player JSON 6+/6+ with Referer, ia and Rumble every time. `player.animotv.ru` and `ia` block requests without Referer at once. 1 request/s was fine for several
hundred requests.

## Kind: mixed

**Host** for simulcasts since Oct 2025 (own encodes titled `[Animotv.ru] …`, own player, own proxy CDN, own Rumble and videas.fr accounts);
**mirror** for the rest. Implement only the own servers: if `servers[].kind === "animo"` is absent for an episode, return no streams.

## Scores

library 4 (own files; 9 counting mirrors) · reliability 7 · subtitles 9 (ASS + fonts, many languages on new episodes) · dub 5 · ease 7 (two sites, devalue, base64; `.bin` audio
optional) · novelty 8. Overall 8.

**Recommendation: build-host**, limited to ANIMO-P + Rumble + videas: exact AniList ids, soft subs with fonts, skip times, and a direct-playable CDN for what is airing now.
