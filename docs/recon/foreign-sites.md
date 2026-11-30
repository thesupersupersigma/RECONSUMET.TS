# Foreign-language sites: light recon (2026-11-30)

**In plain English:** ten sites from the index's "Foreign Streaming Sites" list, none of them in English. We saw no English subtitles
or English dub on any of the nine that could be looked at; the tenth, `anime-odcinki.pl`, forbids AI crawlers and was not looked into.
Several host their own video and are easy to read (AniLibria, AnimeVost, AnimeSub.lt, AnimeWorld), but for an English sub/dub
library they add nothing. **All ten: skip.** If other languages are ever wanted, the order is at the bottom.

Measured on tsss-server with curl (`plain` tier), about 2-12 requests per site. No challenge was met anywhere, so the
impersonate tier was not needed. No site JavaScript was run.

| site | alive / domain now | language | English sub | English dub | Frieren (154587) | One Piece (21) | video hosts | one of ours? |
|---|---|---|---|---|---|---|---|---|
| anilibria | 200, legacy front page (Cloudflare). Now "AniLiberty", API on `anilibria.top` | Russian voice-over | no | no | 28 | 42 (remade from the start) | own: `cache.libria.fun` HLS 480/720/1080 | no |
| anidub | 200 (nginx). An aggregator: lists AniLibria, SHIZA, Dream Cast and others beside AniDub; no proof it is the AniDub studio | Russian dubs | no | no | page yes, episodes not counted | page yes, not counted | shared player `cdnvideohub.com` | no |
| anime-odcinki | 200 (Cloudflare) | Polish | not checked | not checked | not checked | not checked | not checked | **robots.txt disallows ClaudeBot/CCBot: stopped after the home page** |
| anime4up | 302 → `anime4up.bond` (portal) → `w1.anime4up.rest` | Arabic | no | no | yes | yes | megamax, "anime4up1/2" (own name, host not resolved), uqload, mp4upload; downloads mega.nz, file-upload, upbaam | uqload only |
| animeszone | **dead**: "This domain is for sale" page on every path, robots.txt too | (Portuguese) | – | – | – | – | – | – |
| animesaturn | 301 → `www.animesaturn.net` (Cloudflare). Pages link an adult sister site (not visited) | Italian sub, Italian dub | no | no | sub + Italian dub | sub + Italian dub (dub up to 952) | own: `play.saturncdn.net` | no |
| animesub | 200 (nginx) | Lithuanian sub | no | no | 28 | 434 entries (newest 432) | own: `s3.storage.animesub.lt` MP4 | no |
| animevost | 200 (Cloudflare) | Russian voice-over | no | no | 28 | 1180 | own: `video.animetop.info` MP4 480/720 | no |
| animeworld | 301 → `www.animeworld.ac` (Cloudflare) | Italian sub, Italian dub | no | no | sub (not counted) + Italian dub 28 | sub 1180 + Italian dub | one server, "AnimeWorld Server" (hostname only behind `/api`, see below) | not resolved |
| anitube | 200 (Cloudflare) | Ukrainian dub and sub | no | no | yes, 7 dub teams, 3 sub teams | page yes, not counted | `moonanime.net`, `ashdi.vip`, `fenixplay.xyz`, `tortuga.tw`, `monstro.online`, mp4upload | no |

"No" for English = no English audio or subtitle entry on the pages, APIs or files we looked at, not a check of the whole library.

Nothing uses MegaPlay, Re:Anime, KAA, FlixCloud, Vidcloud or any other host from our build list, except one uqload copy on anime4up.

## Details worth keeping

| site | how it works |
|---|---|
| anilibria | Open JSON: `GET anilibria.top/api/v1/app/search/releases?query=` gives **MAL ids**; `GET /api/v1/anime/releases/<id>` → `episodes[]` with `hls_480/720/1080`. The 480 playlist opened in ffprobe without a Referer: H.264 480 + **one** AAC track (no second Japanese track), no subtitle track. `anilibria.tv/robots.txt` disallows most paths for everybody |
| animevost | `POST api.animevost.org/v1/search` (`name=`), `POST /v1/playlist` (`id=`) → direct MP4 links. Plain HTTP, no Referer, CORS `*`. ffprobe of Frieren 1 (`std`): H.264 480 + one AAC track, no subtitle track |
| animesub | WordPress JSON `wp-json/wp/v2/anime?search=` / `?parent=<show>`, then `GET api.animesub.lt/api/episodes/<id>/source` → MP4. ffprobe of a current episode (Dragon Ball Super Beerus 8): H.264 720 + one AAC track, no subtitle track. 15,314 posts (shows and episodes together) |
| animesaturn | `/filter?key=`, show page → `/anime/<slug>/ep-<n>`, player under `/embed`, which robots.txt disallows for everybody: not followed |
| animeworld | `/search?keyword=`; the show page carries **AniList and MAL links** (154587 on Frieren); stream link under `/api`, which robots.txt disallows for everybody: not followed |
| anitube | `GET /engine/ajax/playlists.php?news_id=&xfield=playlist&user_hash=` (hash from the same page + its session cookie) lists every team and player. Robots disallows search; shows found through the sitemap |
| anidub | DataLife Engine; sitemap of 8061 pages; search and query strings disallowed by robots.txt, shows found through the sitemap |
| anime4up | `/?search_param=animes&s=`, `/episode/…`; servers are opaque `data-watch` hashes resolved by an ajax call (not followed) |

**Stability:** three front-page loads per live site (one first visit, two later, a second apart): all 200 except where the table shows
a redirect (`w1.anime4up.rest` sends its bare front page on with a 301; its inner pages answered 200). 0.2-1.4 s. anime-odcinki: one load only.

## Recommendation

**skip, all ten.** Reason per site: wrong language for an English sub/dub API (eight), domain dead (animeszone), crawlers
disallowed (anime-odcinki). If the project ever adds other languages, the cheapest are AniLibria (Russian, MAL ids, HLS up to
1080p) and AnimeVost (Russian, One Piece complete), then AnimeSub.lt (Lithuanian).

**Not checked:** subtitles burned into the picture (no frames were looked at), AniTube's and anime4up's player pages, full library sizes.
