# AnimeGG: recon notes (2026-11-30)

**In plain English:** AnimeGG is a long-running self-hosted site (its own `vidcache.net` servers) with a large
library, sub and dub, and up to four MP4 qualities. Search, show and episode pages are simple HTML on the plain tier with
no challenge. The video answers only with an animegg.org Referer, so it needs our relay. Everything is hardsub MP4.
Old shows are 360p/480p and some recent shows have missing episodes.

## Domain and protection

`www.animegg.org` (Cloudflare in front, no challenge). **plain** tier everywhere. 5/5 home-page loads fine.
One listing request (`/popular-series?limit=500`) timed out once and a similar one returned 4.7 MB: don't use it.
The HTML includes recaptcha's script, used for login only (not needed).

## Endpoints (plain, no headers)

| what | request | notes |
|---|---|---|
| search | `GET /search/?q=<q>` | `<a href="/series/<slug>" class="mse">` with `<h2>` title, `Episodes: n`, `Alt Titles : …` (often the Japanese title), `Status`. All results on one page. Matches alt titles ("your name" → `kimi-no-na-wa`) |
| quick search | `GET /search/auto/?q=<q>` | JSON `[{id, name, url:"/series/<slug>", thumbnailUrl}]`, best match first, about 6 rows |
| show | `GET /series/<slug>` | `Episodes: n`, `Status`, `Alternate Titles: a; b`, whole episode list on one page: `<a href="/<ep-slug>" class="anm_det_pop"><strong>Title N</strong></a>`, then `btn-subbed` / `btn-dubbed` / `btn-raw` spans per episode (the `<a href="…#subbed">` before a span says which) |
| episode | `GET /<ep-slug>` | `<a data-id='145710' data-mirror="Animegg" data-version="subbed\|dubbed">` per version |
| embed | `GET /embed/<data-id>` | `var videoSources = [{file: "/play/<n>/video.mp4?for=10<ms timestamp>", label: "1080p", bk: "<base64>", isBk: false}, …]` (one entry per quality) |

- No year, no AniList/MAL ids: matching relies on titles + episode count. **Titles are inconsistent** (romaji or English slug).
- `<ep-slug>` is usually `<slug>-episode-<n>` but not always (`/kimi-no-na-wa-episode-1-4242-3157-7223`), so take it from the show
  page.
- Some dubs are separate series (`spy-x-family-part-2-dub`, title identical to the sub entry, badge "SUBBED"). Treat a
  slug ending in `-dub` as dub.
- Some listed episodes have no version tabs at all (no `data-id`, only an `animegg-unavailable.jpg` image; recheck: Fate/kaleid 2wei ep 6, on the home page): no streams.
- Movies and specials are their own series. Duplicates exist (several slugs for one One Piece movie).

| test show | slug | episodes |
|---|---|---|
| One Piece | `one-piece` | 1167 listed (1161 sub, 590 dub), newest 1161 sub+dub (1180 aired) |
| Frieren | `sousou-no-frieren` | 25 of 28 (13-15 missing), 24 sub, 9 dub |
| Frieren S2 | `frieren-beyond-journeys-end-season-2` | 10, dub on all, **sub missing on ep 1** |
| Your Name | `kimi-no-na-wa` | 1 (360p stream labelled 480p) |
| SPY x FAMILY Part 2 | `spy-x-family-part-2` | 13 sub; `…-part-2-dub` lists 13, but the source lists of 1 and 13 are empty |
| airing (home page) | `white-cat-legend-season-3` | 7 (up to 15), `devils--crest` 3 (sub+dub) |

**Library:** one `/popular-series?…&start=500` answer listed 3,125 distinct series beyond the first 500, so at least 3,600; numeric
series ids run to about 11,750 (with gaps and separate dub entries).

## Video (upstream id `animegg`)

- Chain: `/play/<n>/video.mp4` → 302 `https://vidcache.net:8161/a<date><token>/video.mp4` → 302
  `https://sNNN.vidcache.net:8166/play/…/video.mp4?&cid=…` → **206 video/mp4**. The server needs **`Referer:
  https://www.animegg.org/`** on every hop after the first (without it: HTTP 500 with a JSON body). `for=` isn't needed and an
  old value works. A resolved vidcache link still worked 17 minutes later on the same IP; longer expiry and IP lock: not
  verified (links carry a date and a `cid`, so assume both; hand the `/play/` URL to the relay and let it follow redirects per request).
  Non-standard TLS ports 8161/8166: an egress firewall or allowlist must permit them.
- `bk` = base64 of a URL-encoded backup. Newer videos: `http://spiderdrone.cdn.oose.io:8585/<32 hex>` (plain HTTP, 206 with **or
  without** Referer; recheck: Black Clover S2 ep 9 480/720/1080p all ffprobe OK. That it is the same operator's CDN is likely, not proven).
  Older videos: an `mp4upload.com/embed-…` page the file was once mirrored to (upstream `mp4upload`, not animegg; Bocchi the Rock ep 7:
  "File was deleted"). Only use `bk` when it is an `oose.io` URL. The site's player uses it only after errors.
- MP4 h264 + AAC, moov first on all 9 files probed. **Some listed videos are empty**: SPY x FAMILY Part 2 dub eps 1 and 13 answer
  `var videoSources = [];` (the page still shows the episode): return no streams then.
  Qualities 360p/480p/720p/1080p depending on age:
  One Piece 1161 sub 1080p only (412 MB), dub 480/720/1080p; Frieren 1 sub and dub 360-1080p; SPY x FAMILY Part 2 480/720p; One Piece 1 dub
  360p.
- Verified by downloading the first 3 MB and ffprobe: One Piece 1161 sub (1920x1080, audio tag `jpn`) and dub (`eng`), One Piece
  1 sub+dub, Frieren 1 sub (`jpn`) + dub (`eng`), Frieren S2 1 dub (`eng`), Your Name, SPY x FAMILY Part 2 1, White Cat Legend S3 15 (`chi`).
- **Subs are burned in** (frames checked on One Piece 1161: CR-style English). No soft subs, no intro/outro data. The watermark is
  added by the web player, not in the video.
- The dub MP4 has an extra `bin_data` track (mp4 chapters): harmless.

**Direct playback** (Range-capable copy of the probe):

| request | bare | ours | site's Referer | CORS |
|---|---|---|---|---|
| `/play/…` and `sNNN.vidcache.net` MP4 | **500** | **500** | 206 | `*` |

→ Relay needed (Referer). Plain and impersonate behave the same.

## Kind: host

One server label, "Animegg"; files live on the operator's own vidcache/oose.io machines, with sizes and encodes of its own. (Several other
aggregators use AnimeGG as *their* upstream.)

## Scores

library 7 · reliability 7 (gaps, late episodes) · subtitles 3 (hardsub) · dub 7 · ease 8 · novelty 8 (own files, real dub MP4s).
Overall 7.

**Recommendation: build-host.** Good dub coverage and old shows AniZone lacks. Careful with matching: no years, mixed titles,
separate `-dub` series.
