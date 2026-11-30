# animeTVplus (animetvplus.xyz): recon notes (2026-11-30)

**Plain English:** A Crunchyroll look-alike site that keeps its **own copy of most of its library** ("Edge - our own server") at predictable
addresses built from the MyAnimeList ID, in 1080p with separate Japanese and English audio and **real fansub-grade ASS subtitles**. No protection, no headers, any website may load it.
Its catalog API also gives the AniList ID. The weak point: the hosts are free Cloudflare Workers with a daily request cap, so one host can stop answering
until midnight UTC (it happened during the test); the site itself then uses another host, and so must we.

## Domains

| domain | status |
|---|---|
| `animetvplus.xyz` | main, nginx (no Cloudflare), no challenge, `plain` |
| `animetvplus.com`, `animetvplus.site` | 301 -> `.xyz` |
| `catalog.animetvplus.site` | catalog API (fallback `edge-us.animetvplus.site`, same API per the site's JS, not verified) |
| `cdn.animetvplus.site`, `edge.animetvplus.{com,site,xyz}` | video + subtitles |
| `embed.animetvplus.site` | extra subtitle tracks, "Kaze" resolver |
| `sv1.animetvplus.site` ("Miko" hardsub) | connect timeout, 4 of 4 tries (2 in the re-check) |
| `animetvplus.xyz/dx/...` | same playlists again, segments straight from TikTok's image CDN (below) |

## Endpoints (all GET, `plain`, no headers)

| what | request | notes |
|---|---|---|
| search | `https://catalog.animetvplus.site/api/search?q=<q>&limit=5&page=1` | `items[]`: `mal_id`, **`anilist_id`**, `canonical_mal_id`, `canonical_title`, `english_title`, `romaji_title`, `native_title`, ... |
| episodes | `https://catalog.animetvplus.site/api/episodes/<mal>?v=v2-cache-guard[&page=N]` | 100 per page (`has_more`, `limit`, `num_episodes`); `ep`, `title`, `has_stream`. **Trap:** numbering can be the parent's (SPY Part 2, MAL 50602: `ep` 14-25, only 12 rows) while the video URL is per MAL entry (1-13). Do not use these numbers for streams, `has_stream` is also not a check |
| **video** | `https://<host>/v/<mal>/<ep>/<sub\|dub>.m3u8` | see below |
| **subtitles** | `https://cdn.animetvplus.site/<mal>/<ep>?tracks=all&format=ass` | `{anilist, title, tracks:[{label, role: full/signs/dubtitle, language, default, files:{ass,srt,vtt}}], fonts, chapters:{intro:{start,end},outro}, zip}`; 404 JSON `no subtitles stored` when none |
| subtitles, fallback | `https://embed.animetvplus.site/tracks/<mal>/<ep>` | `[{file (VTT), label, default, lang, role}]` |

Show id = MAL id. AniList<->MAL comes from our catalog or the search result. Availability of an episode/dub: `HEAD` the playlist (200/404; the site does the same).

## Edge server

Playlist names: on `cdn.animetvplus.site` use `.txt` (`/v/52991/1/sub.txt`, `video.txt`, `audio_sub.txt`), on `edge.animetvplus.{com,site,xyz}` use `.m3u8` (same bytes except the names). Segments keep
their names on all hosts. Two layouts:

1. **Split (newer/converted):** `sub.m3u8` is a master: `EXT-X-MEDIA TYPE=AUDIO` `audio_sub.m3u8` (jpn) or `audio_dub.m3u8` (eng) + `video.m3u8` (1080p; some also `video_720`, `video_480`). Segments `video/seg-av1-N.png`,
   `audio_sub/seg-av1-N.png`. Audio segments are ~115-138 s (4.7 MB) each.
2. **Muxed:** `sub.m3u8` is itself the media playlist, segments `sub/seg-av1-N.ts` (h264 + aac + timed_id3). Segments do not all start with SPS/PPS; play in order.

Segments: **0 prefix bytes, plain MPEG-TS** in all 9 episodes tested, despite the `.png` name and `image/png` type. The site's player also handles an XOR disguise; implement it:
`k = data[0] ^ 0x47; if (data.length > 188 && (data[188] ^ k) !== 0x47) k = 0xA5; if (k) data[i] ^= k`. Every file tested on `cdn`/`edge` had `k = 0`. No AES key.

**Third route, `/dx/` (found in the re-check, `player/dx.js`):** `https://animetvplus.xyz/dx/<mal>/<ep>/<sub\|dub\|video\|audio_sub\|audio_dub>.txt` gives the same playlists, but with absolute segment URLs on
`p16-`/`p19-ad-site-sign-sg.tiktokcdn.com` (PNG files in TikTok's ad image store, signed, expiry about a year away) and `EXT-X-BYTERANGE:<len>@2963`: **2,963 bytes of PNG precede the data, and the data is XORed with 0xFF**
(the algorithm above finds `k`). Downloaded and decoded: video and both audio segments of Vinland Saga 3 (byte-identical to the `edge` segment after decoding). It worked while `cdn` and `edge.animetvplus.xyz` were on 429/1027,
so it is a third fallback and it shows where the files are stored. Plain tier, no headers, CORS `*`.

| checked (download + ffprobe) | result |
|---|---|
| Frieren 52991/1 | 1080p h264 + aac `jpn`; dub audio aac `eng`; ep 28 too |
| One Piece 21/1180 | 1080p (master also 720/480); eps 1, 500, 1000, 1170: playlist 200 |
| Your Name 32281/1 | 1080p, clean picture, soft ASS available |
| SPY Part 2 50602/13 | muxed 1080p via `cdn` (`edge.*` answered 404 once and 502 twice for this playlist but served the segments) |
| Frieren S2 59978/1 and /10 | playlist 200 |
| random: 61039, 25907, 48508, 33204 | segment 200, 1080p |
| airing: One Piece 1180 and home page "latest" | 1180 OK, others not downloaded |

Subtitles: the Frieren track list had 3 (9volt full ASS, 1.6 MB; Signs & Songs; AI dubtitle SRT/VTT). Other shows 1-33 tracks (several languages). The API says `source:"reanime"`, i.e. the sub files are copied from Re:Anime's
release set, so the styled subs overlap what we already have; the videos are clean raws (looked at frames). Some shows have none in the API but a VTT at `embed.animetvplus.site/tracks`.

### Hosts and the daily cap

`cdn.animetvplus.site/v/...` and `edge.animetvplus.xyz` started answering **429 "error code: 1027"** (Cloudflare Workers free daily limit, resets 00:00 UTC) mid-test, after which `cdn.animetvplus.site` came back for cached playlists while `edge.animetvplus.com` and `.site`
worked throughout. The limit is the site's whole traffic, not our IP. `GET https://animetvplus.xyz/api/edge-pick` -> `{"pick":"<host>"}` is the site's own choice (it kept saying `cdn`).
Client rule, as their player does: try the picked host, then the others; on 429/502 move on. Return several streams (one per host) or pick one by probing.

Playback probe (`edge.animetvplus.com` master, segment; `cdn.animetvplus.site` ASS): **200 in all six combinations, CORS `*`**. Direct browser play possible. No token, no expiry, no IP lock, no Referer.

## Other servers (from the site's JS)

| server | upstream | state |
|---|---|---|
| Edge | `animetvplus` | verified, above |
| Megaplay | `megaplay` | `megaplay.buzz/stream/mal/<mal>/<ep>/<sub\|dub>` embed |
| Kaze | `uqload` / `flixcloud` | `GET embed.animetvplus.site/home/api/v1/resolve?mal=&ep=` -> `uqload.vc/embed-<code>.html`; **verified in the re-check** (Vinland Saga 3): plain GET of the embed -> P.A.C.K.E.R. script, unpack -> `https://strm10.uqload.vc/hls2/.../<code>_,l,n,h,.urlset/master.m3u8?t=…&e=14400` (4 h expiry), 360-1080p, ja + en audio groups, segment decodes (the first agent's timeouts did not repeat). The upload account belongs to the site as far as visible (resolver says `uqload` per episode); `flixcloud` is returned for others |
| Miko | unknown | host down |
| Vidmoly | `vidmoly` | `/lookup` 404 for Frieren and Vinland Saga |
| Byse, HD1 ("Kamuri edge"), Node, VidFlow | `byse`, others | not verified |

## Library, limits, stability

- 15 anime sitemaps x 500 -> **about 7,500 shows**. Random sample of 14 MAL ids (seeded) from sitemaps 1 and 5: **14/14** had an Edge sub playlist for ep 1, 5/14 a dub, 10/14 subtitle tracks. So most of the library really is self-hosted.
- Long runners are complete (One Piece 1-1180 spot checks).
- A short pause (~1 s) between requests; only the 1027 above. 3 rounds over ~30 min.
- Pop-up ad scripts on the site (`/__mp.js`, `/__sl.js`), irrelevant to us. Art comes from Crunchyroll's CDN.
- Run by a small team on free-tier services; `edge1-frankfut`, India and US boxes. Expect host changes: read `edge-pick` and keep the list in config.

## Kind: host

Own domains, own layout, `immutable` files with an identical etag on two hosts, `hosted_at` timestamps in `edge1-frankfut.animetvplus.site/idx/latest`, server label "Our own server" in the JS. The files are stored by the site (PNG-wrapped uploads in TikTok's ad image CDN, dated 2026-11-07 and 2026-11-17 in their URLs).

**But the split-layout files are copies of Re:Anime's:** the first video segment of Vinland Saga 3 from Edge, from `/dx/` and from Re:Anime's FlixCloud HD-1/HD-2 (after AES decryption) has the **same md5**
(2,900,652 bytes). The muxed layout (Violet Evergarden 33352/5, h264 + aac + timed_id3) matches the megaplay style; its origin was not compared. So Edge survives a Re:Anime outage, but where both have the
episode in the split layout it is the same file: give it a rank below Re:Anime, not an "independent copy".

## Relation to Anikura

The index hinted at AniHosts (linked in the footer, not at Anikura). **No shared code, hosts or ids with Anikura were found**; `anikura.md` covers that site.

## Scores

library 9, reliability 6 (free-tier caps), subtitles 9 (soft ASS), dub 6, ease 9, novelty 5 (subs overlap Re:Anime, and so does the split-layout video, byte for byte; only the hosting is independent). **Recommendation: build-host**: Edge server only, with host fallback.
