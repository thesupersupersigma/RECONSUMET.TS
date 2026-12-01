# KickAssAnime — source notes (2026-11-30)

**In plain English:** KickAssAnime (`kaa.lt`) has a clean JSON API and its own player and video CDN (`krussdomi.com`).
Newer shows come as one 1080p (sometimes 4K) HLS master with several audio tracks, so the same stream is sub and dub.
Many older shows have a page but no video. Full recon: `docs/recon/kaa.md`.

Ids: show = slug (`sousou-no-frieren-2d15`), episode = `<slug>/<number>`.

## Requests (all `plain`, 1 request/s per host)

| what | request |
|---|---|
| search | `POST https://kaa.lt/api/fsearch` `{"query","page":1}` |
| show | `GET /api/show/<slug>` (title, `locales`) |
| episodes | `GET /api/show/<slug>/episodes?ep=<n>&lang=<locale>`: all numbers in `pages[].eps` (an episode 0 is the string `"0"`), slugs and titles only for the 100 around `ep`. A locale the show lacks = empty `pages`, no fallback |
| episode | `GET /api/show/<slug>/episode/ep-<episode_string>-<slug>`: `servers[]`, can be empty |
| player | `GET https://krussdomi.com/cat-player/player?…` (Referer `https://kaa.lt/`): Astro `props` with `manifest` and `subtitles` |
| video, subtitles | `*.krussdomi.com`, segments on rotating hosts: need `Origin: https://krussdomi.com`. Unsigned, no expiry, no IP lock |

## Servers (both upstream `kaa`, stored on its CDN)

- **VidStreaming**: own encode; multi-audio group, `LANGUAGE` codes `jpn`, `eng`, `ger`, `chi`… The sub and the dub
  episode of a show point at the same master. Older masters have muxed audio (Japanese only): no `audioLang`, no dub.
- **CatStream**: stored Bilibili rip, `jpn` only. Often the only server of older shows.
- BirdStream (DASH) is left out: its manifests are all 404.

## Things to know

- **The dub (and even the sub) can be listed without any video** (`servers: []`), which only the episode itself says: so
  `sub`/`dub` are `undefined` when listed and `false` when not. Two requests, then "no sub/dub video".
- **Sub** = the original audio: `ja-JP`, else `zh-CN`, else `ko-KR` (donghua). **Dub** = `en-US` only.
- All subtitles are WebVTT, the CatStream `.srt` files too. The first 5 s carry a `kaa.lt` corner cue. A few movies and
  donghua have none.
- `getShow` takes 3 requests; titles are there for the first 100 episodes only. Half episodes (1100.5) are recaps.
- Movies are sometimes numbered "episode 0"; a show whose only episode is 0 is shown as episode 1.

## Matching

No AniList/MAL ids. Titles, years and the season/cour split follow **MAL**, so the offset is nearly always 0.

- `episode_count` is 0 for most shows since 2023; for finished ones `search` counts the episode list instead (one request
  each). Without it, a missing season 2 could be matched into season 1 with an offset. Movies always report 1 (the site
  counts language versions).
- Shows without video stay in the results on purpose: they keep their AniList entry from being matched to a sibling
  ("Frieren: ●● no Mahou" → the TV series). `getShow` then throws "has no episodes".
- "X (Uncensored)" is a second entry holding the video of an empty "X": the empty one is dropped. `Hentai` is dropped.
- `corrections` handle what the matcher can't: Attack on Titan Final Chapters is one entry of 2 (162314 = its ep 2);
  Mushoku Tensei II (146065) has an episode 0 that other sources (and MAL) don't count; Fate/UBW (19603) would match its second season (no match).
- Gintama° (20996) is not matched: MAL and AniList number its English seasons differently. Its entry
  (`gintama-season-4-9482`) had no video for ep 1 anyway.
