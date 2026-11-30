# Kisskh: recon notes (2026-11-30)

**In plain English:** an Asian-drama site with an anime section of about 2,100 Japanese titles on its own CDN: 720p,
hardsubbed. New episodes are its own encodes with a "KISSKH" logo; the back catalogue is mostly copies of old Gogoanime files. The API needs a small signed key that is simple to compute. Two problems: the site
hides some well-known shows from visitors in some countries ("Legal Issues!"), and one of its two API endpoints is sometimes
blocked by Cloudflare for legal reasons. It has no AniList IDs, no dub and 720p only: a working but modest backup.

## Domains

`kisskh.co` (main), `kisskh.la` (same API and same blocks), `kisskh.ovh` (200, not checked further). Cloudflare, no challenge. Angular app.

## Endpoints (`plain` tier; impersonate makes no difference)

| what | request | notes |
|---|---|---|
| search | `GET /api/DramaList/Search?q=<q>&type=3` | `type=3` = anime, `0` = everything. `[{id,title,episodesCount,label,thumbnail}]`. Needs `+` or `%20`; substring match ("Your Name." finds nothing called that exactly, "Your Name" does). **Geo-blocked shows are left out** |
| list | `GET /api/DramaList/List?page=N&type=3&sub=1&country=3&status=0&order=1&pageSize=20` | `country=3` = Japan, `order` 1 popular / 2 latest; `totalCount` 2117 (2553 all anime) |
| show | `GET /api/DramaList/Drama/<id>?isq=false` | `title, type, status, country, releaseDate` (upload-ish date, not reliable), `episodes:[{id,number,sub}]` newest first, all in one response (One Piece: 1180) |
| stream | `GET /api/DramaList/Episode/<epId>.png?err=false&ts=null&time=null&kkey=<key>` | JSON despite `.png`: `{Video, ThirdParty, Type}`; `Type 1` = HLS in `Video`, `Type 2` = third-party embed |
| subtitles | `GET /api/Sub/<epId>?kkey=<key>` | `[{src,label,land,default}]`; usually `[]` for anime |

No AniList/MAL ids. Titles are "English - Romaji", so title matching; year only sometimes in the title.

### kkey (read from `common.js`, reimplemented and verified live)

AES-128-CBC, PKCS#7 padding, output hex upper case.

- key `4f6bdaa39e2f8cb07f5e722d9edef314`, IV `01504af356e619cf2e42bba68c3f70f9` (hex; in the file as the first words of the expanded
  key schedule and the CBC start block)
- parts = `['', epId, '', 'mg3c3b04ba', '2.8.10', guid, '4830201', 'kisskh', 'kisskh', 'kisskh', 'kisskh', 'kisskh', 'kisskh', '00', '']`
  (the third part is JS `null`, which joins as an empty string)
- `guid` = `62f176f3bb1b5b8e70e39932ad34a0c7` for the stream, `VgV52sWhwvBSf8BsM3BRY9weWiiCbtGp` for subtitles
- `h = 0; for each char c of parts.join('|'): h = (h << 5) - h + c` with JS number semantics (only the shift is 32-bit; don't add `| 0`)
- insert `h` at index 1, join with `|` again, encrypt.

The guids/version live in lazy chunk 502 (`viGuid`, `subGuid`, `appVer`, `platformVer`); re-read that chunk if keys stop working.
The site's other crypto (`a1` in `scripts.js`: AES key `8056483646328763`, IV `6852612370185273`, plus `a2`, `a3`) decrypts some
subtitle files line by line; the files seen here were plain SRT, so it's not needed for them.

## Blocks (not bypassed)

- `GET /api/DramaList/Drama/8262` (The Apothecary Diaries) → 400 `{"message":"Legal Issues!","domain":"kisskh.co","country":"US"}`
  (same on `.la`). Search left out **Frieren, Frieren S2, SPY x FAMILY, Jujutsu Kaisen** altogether. Which titles are missing
  depends on the country of whoever hosts RECONSUMΣT.
- `/api/Sub/116127` gave Cloudflare **HTTP 451** ("legal order … United Kingdom") twice although we aren't there: the request was
  answered by a UK Cloudflare location. Treat a 451 on `Sub` as "no subtitles", don't fail the stream.

## Servers

| server | host | upstream | kind | how |
|---|---|---|---|---|
| main | playlists `hlsNN.cdnvideo11.shop`, `tmp.cdnvideo11.shop` (new episodes); segments `hlsNN.newvideostream{5,6}.site`, `tmp.freelove1.site` | kisskh | host | `Video` field, HLS media playlist, absolute segment URLs, no key |
| third party | `awish.pro/e/<id>` (formerly StreamWish), older episodes | streamwish | **dead** | `ThirdParty` field. Recheck: `awish.pro` now serves a generic redirect page (Cowboy server, JWT in the URL, "Redirecting" or "Loading…", typical domain parking), no player, on 3 of 3 ids. Don't build it |

**Why "host":** everything comes from its own CDN, the same one that carries its dramas (`*.cdnvideo11.shop`). Two kinds of files on it:

- `tmp` (new and recently added episodes) and some others (`hls09`): own encodes, "KISSKH" logo, named after the show and episode
  (`/tmp/<Show-Name>-Ep8/index.m3u8`).
- `hls10` (back catalogue): **copies of Gogoanime/GogoCDN encodes**, no KISSKH logo (Vinland Saga S2 ep 3, Dandadan ep 4). Path
  `/hls10/<32 hex>/ep.<n>.<unix time>.m3u8` with the upload time of the original, exactly GogoCDN's
  `/streamhls/<32 hex>/ep.<n>.<unix time>.m3u8` (see v1's `docs/providers/gogoanime.md`). GogoCDN itself is gone
  (`vipanicdn.net` doesn't resolve), so these are stored copies and not a proxy. 7 of 9 anime sampled in the recheck are of this kind.

Segments are MPEG-TS from byte 0 (**no prefix**), but named `.PNG`/`.jpg` and sent as `image/png`. ffprobe: One Piece ep 1 (hls09), ep 1180 (tmp), Your
Name (hls10) and A Certain Dark Item ep 8 (airing, tmp): all h264 1280x720 + aac. One quality only. The `?v=` on playlists isn't needed. No expiry seen.

- **Subtitles:** English hardsub in both new episodes checked with frames (One Piece 1180, A Certain Dark Item 8). Your Name is the older kind:
  soft SRT (English, Indonesian, Malay, Thai, Khmer) on `sub.cdnvideo11.shop`. Whether older episodes with no English track
  are always hardsubbed: not verified.
- **Dub:** not per episode; a few separate entries carry "(Dub)" in the title (e.g. "Arcane Season 2 (Dub)", audio not verified).

| request | bare | ours | kisskh Referer | CORS |
|---|---|---|---|---|
| playlists (`*.cdnvideo11.shop`) | 200 | 200 | 200 | `*` |
| segments (`newvideostream6.site`) | 200 | 200 | 200 | `*` |
| segments (`tmp.freelove1.site`) | 200 | 200 | 200 | echoes only `https://kisskh.co`, otherwise none → relay |
| subtitles (`sub.cdnvideo11.shop`) | 200 | 200 | 200 | `*` |

Plain = impersonate everywhere. No cookies, no IP lock on the HLS streams. **`Type 0` exists too** (seen on an old drama, not on the anime sampled): a
plain MP4 on `hls03.videocdndelivery05.site` with `?ip=…&verify=…`, which is **IP-locked and carries the resolver's public IP in the URL** (don't log it).

## Test shows

One Piece yes (1180/1180), Your Name yes, Frieren / Frieren S2 / SPY x FAMILY Part 2 not offered to us, airing yes (about 30 current shows
on the latest page). Split cours are often separate entries (Attack on Titan Season 3 Part 1/2, Final Season Part 2), but not always
("Dandadan" 24, "Apothecary Diaries" 57).

## Library, ads, stability

2117 Japanese + about 430 other (mostly Chinese) anime. Ads via the site's own player page only. About 60 requests over 20 minutes
without limits; the same stream URL came back every time (4 tries).

## Scores

| library | reliability | subtitles | dub | ease | novelty | overall |
|---|---|---|---|---|---|---|
| 5 | 5 | 4 (hard) | 0 | 7 | 8 | 5 |

**Recommendation: build-host, low priority** (720p, hardsub, geo-hidden titles, title matching).

## Recheck (second agent, same day, independent)

kkey reimplemented from `common.js` from scratch: same key, IV, parts, works. Reproduced on Vinland Saga S2 ep 3 (`hls10`), Dandadan ep 4
(`hls10`) and Nia Liston ep 8 (airing, `tmp`): MPEG-TS at byte 0, h264 1280x720 + aac, decodes. Dandadan ep 4 has English burnt in and `/api/Sub` is
`[]`, so the old Gogoanime copies are hardsubbed too. Segment probe on `newvideostream6.site`: 200 everywhere, CORS `*`. Kind: **host**
(re-uploader), with the copy caveat above; as backup content it overlaps with whatever else still carries Gogoanime's encodes.
