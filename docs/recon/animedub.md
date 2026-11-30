# AnimeDUB: recon notes (2026-11-30)

**In plain English:** AnimeDUB (animedub.app) is a small site, about 100 shows, whose videos are multi-audio: Japanese, usually English, plus Hindi, Tamil, Telugu, up to 1080p with
English soft subtitles. It tells the AniList id of every show, and the player is easy to read. But the videos are not its own: the player ids are the very same ones that
AnimeSalt (`animesalt.cx`) embeds. Whoever wants this should build on AnimeSalt instead, or use AnimeDUB as a small exact-match mirror.

## Domain, protection, stability

`animedub.app` (Cloudflare, no challenge), **plain** tier, 4/4. `animedub.co` and `animedub.pro` have invalid certificates. Ads: one ad loader script. robots.txt: `*` allowed, AI training crawlers (ClaudeBot too) disallowed.
Kartoons (`kartoons.to`) is unrelated: see `kartoons.md`.

## Endpoints (plain, no headers)

| what | request | notes |
|---|---|---|
| search | `GET /api/search/anime?query=<q>&page=<n>` (page 4 of 4 tested; an empty query is a 400) | JSON `{data:[{id, title, anilistId, format, totalEpisodes, imageUrl}], currentPage, totalPages, totalResults}`, 30 per page. Substring of the English title |
| show + episode | `GET /series/<id>/<any slug>/<n>` | Next.js; JSON inside the `self.__next_f.push` chunks: `animeData` (with `anilistId`) and `episodeData:{number, name, servers:[{url, name}], server2}`, plus the list `episodesDetails:[{number, name}]` |

**AniList ids exposed** in search and on the page: no title matching needed. But a split cour may be merged: SPY x FAMILY (140960) has 25 episodes, so Part 2 (142838) = its episodes 13-25 (offset 12).

| test show | found |
|---|---|
| SPY x FAMILY / Part 2 | id 47, 25 eps merged |
| One Piece, Frieren, Frieren S2, Your Name | **not in the library** |
| Naruto | id 3, 220 eps |
| airing (home page) | Overgeared (212888) ep 8, A Wild Last Boss S2 (204389) ep 5 |

**Library:** searching "a" gives 97 results and "e" 89; show ids run to 108. About 100 shows.

## Is it a host?

**Mirror.** AnimeSalt's page for SPY x FAMILY episode 13 embeds `https://ravok.buzz/video/a3d68b46…`, the same 32-hex id AnimeDUB serves for that episode. Player titles differ in style
("[Toonworld4all] … ESub.mkv", "Spy x Family - Episode 13"), segments come from the shared `as-cdnNN.top` pool. Second check: Bartender 1, Solo Leveling 2, Naruto 2, Baki Hanma S2 1 and Black Butler S4 1 also have exactly the same ravok id on AnimeSalt (5/5). The ravok page itself whitelists several other embedding sites, so the player may be shared by more than AnimeSalt. Second links go to StreamRuby and one movie to `vidcloud.upns.ink`.
**Server names do not tell the host:** on most shows "Multi"/"Play" is ravok.buzz, but on the movie Solo Leveling -ReAwakening- "Multi" is StreamRuby and "Multi 2" is upns. Dispatch on the hostname.

## Server "Multi"/"Play": ravok.buzz (FirePlayer, upstream id `animesalt`)

1. Embed `https://ravok.buzz/video/<hash>`.
2. `POST https://ravok.buzz/player/index.php?data=<hash>&do=getVideo`, headers `X-Requested-With: XMLHttpRequest`, `Referer: https://ravok.buzz/video/<hash>`, body `hash=<hash>&r=`
   (form-urlencoded) → JSON (served as text/html) `{hls:true, securedLink:"https://ravok.buzz/cdn/hls/…/master.m3u8?md5=…&expires=…", videoSource, ck}`. Use `securedLink`. Expires in about 1 h 50.
   `ck` is not needed. An IP tie inside `md5=` is possible: not verified.
3. Master: 240p/360p/480p/720p/1080p and audio groups `jpn`, `eng`, `hin`, `tam`, `tel`, `mal` as available → `audioLang`. URIs are relative to ravok.buzz. 6/7 shows tried resolved here (the 7th, a movie, has only StreamRuby/upns); `eng` was missing only on the
   airing Wild Last Boss S2 (no English dub yet).
4. Segments: `https://as-cdn27…31.top/p/<token>.js|.css|.woff`, content type javascript/css/font, **plain MPEG-TS at byte 0 (no prefix)**, 2 s video and 10 s audio pieces, unencrypted.
5. Subtitles: in the embed page's `p,a,c,k,e,d` block (`GET /video/<hash>`, unpack), `"tracks":[{"kind":"captions","file":"https://as-cdnNN.top/p/….jpg","label":"English","language":"eng"}…]`
   (backslash-escaped). Body is **SRT or WebVTT** despite `.jpg`: sniff it. Mushoku S3, Overgeared have several English tracks (full, signs-only, SDH): the largest is the dialogue or SDH track.

| request | bare | ours | `ravok.buzz` Referer | CORS |
|---|---|---|---|---|
| master, variant (`ravok.buzz`) | 200 | 200 | 200 | none |
| segment (`as-cdnNN.top`) | 200 | **500** | 200 | `*` |
| subtitle (`as-cdnNN.top`) | 200 | **500** | 200 | `*` |

Same on both tiers. A relay without a foreign Referer is needed.

ffprobe: Mushoku S3 ep 1: 240p and 1080p h264 video segments, `jpn` and `eng` AAC audio segments, all OK. Second check: Bartender 1 (480p video, `jpn` and `eng` audio) and Black Butler S4 1 (1080p video) decode too. Other shows: master only.

## Other servers

**StreamRuby** (upstream id `streamruby`; verified on Black Butler S4 1, the movie only as far as the playlist URL). `/e/<id>` is a page that POSTs a form to `/dl`, but that is not needed:
`GET https://rubystm.com/embed-<id>.html` (id without `.html`, follow the redirect to `nuvorel.top`) has the setup unpacked in the page:
`sources: [{file:"https://<node>.streamruby.net/hls2/…_,l,n,h,.urlset/master.m3u8?t=…&e=32400&i=…"}]`. 360p/480p/720p, audio groups `hi ta te en ja` (so jpn + eng), TS from byte 0, expires in 9 h, CORS `*`,
any Referer. **The link is bound to the User-Agent that fetched the embed page** (other UA: 403). Both tiers. The uploader id differs between the two files tried.
IP lock not verified.

`vidcloud.upns.ink` (upstream id `upns`, client-side player): not verified.

## Scores

library 2, reliability 7, subtitles 7, dub 8 (where the show exists), ease 9, novelty 4; overall 4.5.

**Recommendation: build-mirror, low priority.** Adds: JP + EN multi-audio with soft subs and exact AniList ids for about 100 popular shows, Indian languages as a bonus. **Better: recon `animesalt.cx` first** (same videos, not yet in the source index under that name; its page passed on plain).
