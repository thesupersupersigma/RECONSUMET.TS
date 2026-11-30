# Foreign-language sites, second batch: light recon (2026-11-30)

**In plain English:** twelve more sites from the index's "Foreign Streaming Sites" list. None offers video for an English audience:
the ones we could look at are Polish, French, Chinese, Arabic, Albanian or Spanish. One is no longer a streaming site
(okanime), one showed no player (shikimori) and three answer a Cloudflare block or challenge and were left alone.
The only surprise is Lycoris Cafe, which ships **English ASS subtitles** and keys everything by AniList id, but its video has Polish
subtitles burned in, so the English track would sit on top of them. **All twelve: skip.**

Measured on tsss-server with curl (`plain` tier), 3-25 requests per site. No site JavaScript was run. Nothing uses MegaPlay, Re:Anime,
KAA, FlixCloud or Vidcloud.

| site | alive / protection | language | English sub | English dub | Frieren (154587) | One Piece (21) | video hosts | one of ours? |
|---|---|---|---|---|---|---|---|---|
| docchi | 200, Cloudflare, slow (3-5 s) | Polish sub | no | no | yes | yes (`one-piece-21`, ep 1180) | Frieren: voe, FileMoon (`bysesukior.com`), vidara, mega, Google Drive, VK. One Piece: `nanasubs.com.pl` | voe, vidara |
| lycoris | 200, Cloudflare | Polish, **burned in** | **ASS files (EN + PL), but the video is PL hardsub** | no | **no** | **no** | own uploads on `pixeldrain.com` / `od.lk` (OpenDrive), some `rumble.com` copies | no |
| okanime | 200, **not a streaming site any more**: an anime quiz page that covers every path, robots.txt included | – | – | – | – | – | – | – |
| sekai | 200, no Cloudflare | French, **burned in** (two Frieren frames seen) | no | no | 38 (S1 + S2 numbered on) | 1152 (`lastOP`) | own: `<n>.mugiwara.one` MP4 | no |
| senfun | 200, Cloudflare | Chinese sub (per the index) | no | no | 28 | 1180 | 23 HLS links per episode, all third-party VOD hosts of the Chinese "resource sites" (`gsuus`, `bfvvs`, `bfikuncdn`, `jisuzyv`, `modujx10`, `xluuss`, `ffzy-plays` …) | no |
| shahiid-anime | 200, Cloudflare | Arabic sub, Arabic dub | no | no | sub (20 on page 1) + dub listing | yes, paged, not counted | megamax (`share4max.com` / `megamax.me`), voe, ok.ru, dood, sendvid, mp4upload, mega, videa | voe |
| shikimori | 200, no challenge | Russian | no | no | database page, **no player or episode links for a logged-out visitor** | same | none seen | – |
| shqipcinema | 200, Cloudflare | Albanian sub and dub | no | no | yes | 1180 | FileMoon family (`bysedikamoum.com`), `abyssplayer.com` | abyss |
| tioanime | 200, Cloudflare; its PHP prints "No space left on device" warnings. Links an adult sister site (not visited) | Spanish sub | no | no | 28 | 1180 | voe, mixdrop, VidGuard (`vgfplay.com`), ok.ru, mega, YourUpload, Netu (`hqq.tv`) | voe, mixdrop |
| jkanime | **403 Cloudflare challenge** ("Just a moment...") on robots.txt; stopped there | Spanish | not checked | not checked | not checked | not checked | not checked | – |
| animefire | **403 Cloudflare block** ("Attention Required! You are unable to access") on robots.txt; the index says it needs a Brazilian connection; stopped there | Portuguese | not checked | not checked | not checked | not checked | not checked | – |
| ogladajanime | **403 Cloudflare challenge** on robots.txt; stopped there | Polish | not checked | not checked | not checked | not checked | not checked | – |

"No" for English = none on the pages, APIs or files we looked at, not a check of the whole library.

**robots.txt:** none of the readable ones names an AI crawler. lycoris and tioanime carry Cloudflare's content-signal text without any rule
or signal. shikimori disallows `/api/*` and everything with a query string for everybody: only two plain anime pages were read.

**Stability:** three front-page loads each for the nine answering sites, all 200 (0.3-1.5 s; docchi 3.1-3.6 s). The index reports docchi banning United States addresses;
not a problem from this machine.

## Lycoris Cafe, looked at closer (it has English subtitle files)

| what | finding |
|---|---|
| search / list | `GET /api/search?page=&pageSize=&search=` JSON. **231 shows**, show id = **AniList id**: 78 from 2026, 107 from 2025, 44 from 2024, one movie. No Frieren, One Piece or old shows. Groups: lycoris.cafe 199, frixy_subs 18, pan_kuciek 14 |
| show + episodes | `GET /api/anime/<anilistId>`: `episodes[]` with `id`, `number`, `subtitles:{EN,PL}` (direct ASS links), `availableVideoSources` (`primary`, `secondary`, sometimes `rumble`). In all 12 shows sampled every episode had an EN file |
| video | `GET /api/watch/getVideoLink?id=<episode id>`: text ending in `LC`; cut that, reverse it, subtract 7 from every character, base64-decode: JSON `{FHD,HD,SD}`, each `"<pixeldrain> or <od.lk>"`. 0.5 s or 2.9 s. `&source=secondary` gives the same pixeldrain files |
| file | MP4 1080p H.264 + one Japanese AAC track, no subtitle track (ffprobe, 2 files) |
| picture | frames of 3 shows from 2 groups (178025 ep 1, 184951 ep 12, 205909 newest): **Polish dialogue burned in on all three, signs too on the first two** |
| CDN | pixeldrain and OpenDrive: 206 bare, with our Referer/Origin and with theirs; pixeldrain sends CORS `*`, OpenDrive echoes the origin. It could be played directly, without a relay |
| EN subtitle | valid ASS, 303 lines in the first file (titled `[Erai-raws] English (US)`), 335 in the second. Usable on its own only as a subtitle source, e.g. to add styled English text for 2024-2026 shows, if that is ever wanted |

No unburned file was found in `primary` or `secondary`. The one Rumble link was resolved but its frames were not looked at.

## Other details worth keeping

| site | how it works |
|---|---|
| docchi | `docchi.pl/api/search/search?string=` (MAL ids), `api.docchi.pl/v1/series/find/<slug>`, `/v1/episodes/find/<slug>/<n>` → `player` + `player_hosting`. "Does not store any files" |
| sekai | one page per show; the MP4 URL pattern is in its inline script. 1080p Frieren 1 = 548 MB; H.264 + Japanese AAC (ffprobe); 206 without a Referer, CORS only for `sekai.one` |
| senfun | `GET /_senfun_plays/<show>/<ep>` → `video_plays[]` of m3u8 links. First host answered 444, the `bfikuncdn` one opened in ffprobe: 1080p, one audio track |
| tioanime | `/directorio?q=`, `var episodes` on the show page, `var videos` on `/ver/<slug>-<n>` |
| shqipcinema | Kiranime WordPress theme; `data-embed-id` = base64 server name and URL |
| shahiid-anime | WordPress; servers as `data-server-id`, the first one in an iframe; the rest not resolved |

## Recommendation

**skip, all twelve.** Wrong language (docchi, lycoris, sekai, senfun, shahiid, shqipcinema, tioanime), nothing to play (okanime, shikimori),
challenged or blocked and foreign anyway, so not worth a place on the solver list (jkanime, animefire, ogladajanime). If French is ever wanted,
Sekai is easy to read and hosts its own files; for Polish it is Lycoris Cafe.

**Not checked:** the embeds themselves, burned-in subtitles elsewhere than sekai and lycoris, full library sizes, the impersonate tier on the three 403 sites.
