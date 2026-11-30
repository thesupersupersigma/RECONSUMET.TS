# Animeya: recon notes (2026-11-30)

**In plain English:** Animeya is a small (1,233 shows) catalog keyed by AniList ID, with a clean open API that lists for every episode the embed links it collected from
other places: AllAnime's uploads (OK.ru, Mp4Upload, Uns, Byse), old GogoAnime file hosts (mostly dead), MegaPlay and VidNest. It hosts nothing. Worth something only as an easy way to reach AllAnime's OK.ru
copies (1080p, hard-subbed, plus dub) without AllAnime's own API.

Measured on tsss-server (Linux, home connection).

## Domains

`animeya.cc` and `www.animeya.cc` both 200 (Next.js on Cloudflare Workers, no challenge, plain tier). About 35 requests over 25 min: one 503 "error code: 1102" (worker
CPU limit; the retry worked), otherwise fine: retry once on 503. The alternative `anighar.cloud` from the index answers 502 (re-check).

## Endpoints (tRPC + superjson, plain tier, no headers or cookies)

`GET https://www.animeya.cc/api/trpc/<procedure>?input=<urlencoded JSON>`, input wrapped as `{"json": …}`, reply at `result.data.json`.

| what | procedure | input → reply |
|---|---|---|
| search | `media.getMediasWithPaginationAndFilters` | `{"page":1,"pageSize":20,"filters":{"search":"<q>"},"keys":["title","slug","format","idAnilist","idMal"]}` → `{medias:[{title:{romaji,english,native}, slug, format, idAnilist, idMal}], total, page, totalPages}` |
| episodes | `episode.getAllEpisodesByMediaSlugWithPagination` | `{"slug":"<slug>","page":1,"pageSize":100}` → `{eps:[{id, episodeNumber, title, isFiller}], epsCount}` |
| streams | `episode.getEpisodeFullById` | the episode id as a bare number (`{"json":24993}`) → `{…, players:[{id, name, type: EMBED\|PLAYLIST\|FILE, subType: HARD\|SOFT\|NONE (= dub), langue: ENG\|FR\|AR, url}], downloadLinks}` |

Slugs end in the AniList id (`one-piece-21`, `frieren-beyond-journeys-end-154587`). **AniList and MAL ids exposed**; entries follow AniList, offset 0.

Library: **1,233** shows (`total` of an unfiltered query).

## Servers per test show (episode 1 unless noted)

| show | episodes | links worth trying |
|---|---|---|
| One Piece 21 | 1180 | ep 1: OK.ru link blocked for copyright, MegaPlay embeds `s-2/2142`; ep 1150: OK.ru, Mp4Upload, MegaPlay playlists |
| Frieren 154587 | 28 | OK.ru sub + dub |
| Frieren S2 182255 | 10 | OK.ru sub + dub, Mp4Upload |
| Your Name 21519 | 1 | none of ours: VidNest (down), Filemoon, StreamWish, EarnVids (`ryderjet` → `callistanise.com`) |
| SPY x FAMILY Part 2 142838 | listed | OK.ru sub + dub, Mp4Upload |
| airing: Aoashi S2 191788 | 9 | OK.ru, Mp4Upload, Uns, Byse, sub and dub. Blue Box S2 189123 also has Animex/MegaPlay playlists |

(OK.ru was fetched for: One Piece 1 = blocked, Frieren sub/dub and Aoashi S2 sub/dub = played, Frieren S2 sub = page ok, file not fetched. The others listed above were not played.)

## Server by server

| name | host | upstream | result |
|---|---|---|---|
| Ok | `ok.ru/videoembed/<id>` | `allanime` (file titles are `<AllAnime show id>_<ep>_<sub\|dub>`) | **works**, sub + dub verified |
| Mp4, Mp4upload | `mp4upload.com/embed-<code>.html` | `allanime` / gogo-era uploads | newer ones work (one verified), Frieren 1's "File was deleted" |
| Animex (Yuki), [DUB] | stored `fetch.nexabloom.top/…/master.m3u8?token=…` | `megaplay` | stored links (with a token) still answer for One Piece 1150; sub + dub segments verified (TS, 0 prefix bytes, 1080p). Referer `https://megaplay.buzz/` or 403. Re-check: **both stored links of Blue Box S2 ep 1 answer 404** (file moved), so stored playlists cannot be relied on |
| Animex (Zuna) | `hls.dramahot.top` | **`megaplay`** (corrected in the re-check: same host as AnimeX's zuna, which [animex.md](animex.md) matched byte for byte to MegaPlay) | 403 with 3 Referers |
| Animex (Nero) | `vault-69.aniwatchtv.site` | **`kwik`** (AnimePahe files, per [animex.md](animex.md); cannot be checked here, host is dead) | NXDOMAIN |
| Hi Multi | `megaplay.buzz/stream/s-2/<id>/<sub\|dub>` | `megaplay` | re-check: Naruto Shippuden ep 3 sub → `getSources` (encrypted `enc`, see [kotoplay.md](kotoplay.md)) → `fetch.nexabloom.top` → 1080p TS segment decoded, VTT tracks listed |
| Vidnest Multi, Pahe | `vidnest.fun/anime/<anilist>/<ep>/…`, `/animepahe/…` | `megaplay`, `kwik` | generated from the id for every episode; API hosts `new.vidnest.fun` down (522/523) all session, `promox.vidnest.fun` 403 (re-check), see [anigum.md](anigum.md) |
| Uni | `watchanime.uns.bio/#…`, `allanime.uns.bio/#…` | `allanime` | player page 200, stream not verified |
| Fm-Hls, FM | `bysekoze.com`, `filemoon.to` (Byse) | `allanime` | Byse (PoW/captcha front end on other sites), not pursued |
| EarnVids/EV, StreamHG/SHG/Sw | `smoothpre.com`, `ryderjet.com`, `swiftplayers.com`, `streamwish.to` | gogo-era uploads | smoothpre "expired or deleted", StreamHG/StreamWish = JS loader page; `ryderjet` → `callistanise.com` still serves a packed player (stream not verified) |
| SMUP/Sup | `strmup.cc/.to` | `allanime` | **scam redirect** to an ad host. Never use |
| French players | `vk.com`, `sendvid.com`, `s22.anime-sama.fr` | anime-sama | not English; `s22` does not resolve |

### OK.ru, for an extractor

1. `GET https://ok.ru/videoembed/<id>` with a **Chrome UA**.
2. `data-options="…"` attribute, HTML-unescape, JSON → `flashvars.metadata` (object, or a JSON string: parse again if so). No `data-options` = removed or blocked.
   In the re-check the same page was sometimes an empty 200 or a 707-byte `anonymVKIDAutologin` auto-submit form instead (3 of about 12 calls, on plain or curl: one empty, one form, one not looked at). Do not submit it: retry once.
3. `metadata.videos[]` = progressive MP4s (`mobile` 144p, `lowest` 240p, `low` 360p, `sd` 480p, `hd` 720p, `full` 1080p; some files only have `full`); `metadata.ondemandHls` (present on all 3 files of the re-check, where `hlsManifestUrl` was missing) or `metadata.hlsManifestUrl` = HLS master with the same qualities, variants and
   segments are paths relative to it. No subtitles. Title (`movie.title`) should be `<allanime id>_<ep>_<sub|dub>`: use it as a check on the audio.

Links carry `srcIp`, `srcAg=CHROME`, `expires` (24 h): **IP-locked and UA-locked**. `srcAg` is what OK.ru made of the UA that fetched the *embed page* (our plain tier = `UNKNOWN`, impersonate = `CHROME_MAC`, curl with a Linux Chrome UA = `CHROME`);
embed, playlists, segments and MP4 must all be fetched with the same tier/UA, a mix gives 400 on every one of them (re-check).

| request | bare (Chrome UA) | ours (foreign Origin + Referer) | `Origin`/`Referer` ok.ru | Firefox or curl UA | CORS |
|---|---|---|---|---|---|
| MP4 (`*.okcdn.ru`) | 206 | **400** | 206 | **400** | `https://ok.ru` only |
| HLS master, variant | 200 | 200 | not verified | not verified | none for us |
| HLS segment | 200 | **400** (first check); 200 in the re-check, plain and impersonate, same tier as the embed page | 200 (re-check) | not verified | none for us |

Verified: Frieren 1 sub and dub, Aoashi S2 1 sub and dub (first 1.5 MB, 1080p h264 + aac), HLS first segment (TS from byte 0, 0 prefix bytes). Re-check, other show (Reincarnated as a Sword S2 159042 ep 3, search → segment): sub and dub 1080p HLS segments and
the Mp4Upload file decode/probe fine; Blue Box S2 ep 3 OK.ru MP4 too.
Relay needed, on the resolving IP, with a Chrome UA and no foreign Origin/Referer.

### Mp4Upload

`GET https://www.mp4upload.com/embed-<code>.html`, regex `src: "(https://[^"]+\.mp4)"` in the `player.src({…})` block. MP4 `https://aN.mp4upload.com:183/d/<token>/video.mp4`:
Referer `https://www.mp4upload.com/` = 206 (1080p h264 + aac), other or none = 403. Port 183, valid certificate. CORS header not present.

## Subtitles

Hard-subbed (OK.ru, Mp4Upload); the only soft subs would come through MegaPlay embeds, the stored Yuki playlists list no subtitle files.

## Protections, ads

No challenge on site or on OK.ru/Mp4Upload. Site ads: none seen; embeds have pop-ups. Rate limit not hit at 1 request/s.

Kind: **mirror**. The site says it stores no files; every link belongs to another site's account, the AllAnime ids in OK.ru titles and the host names `allanime.uns.bio` and `watchanime.uns.bio` show where the list comes from.

## Scores (0-10)

library 3, reliability 5, subtitles 3, dub 6, ease 7, novelty 3 (OK.ru/AllAnime copies). Overall 4.

**Recommendation: build-mirror, low priority.** It adds AllAnime's OK.ru and Mp4Upload copies (sub hard-subbed and dub, up to 1080p) without AllAnime's own API. If AllAnime/MKissa itself gets built, or another source
already lists OK.ru, **skip** it.
