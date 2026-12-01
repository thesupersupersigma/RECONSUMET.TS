# AnimeStream (`uniquestream`)

anime.uniquestream.net stores its own copies of licensed releases (Crunchyroll, Netflix, ADN …), re-encrypted on its own
CDN, with soft WebVTT subtitles in up to 18 languages and an English dub as a stream of its own. Open JSON API, plain
tier. Full notes: `docs/recon/uniquestream.md` (2026-11-30).

## Requests (`anime.uniquestream.net/api/v1`)

| what | request | notes |
|---|---|---|
| search | `GET /search?query=<q>&limit=20` | finds only text that stands in the (English) title exactly like that |
| series | `GET /series/<id>` | seasons with `episode_count` (specials included) and `mal_id` (a hint, often null or wrong) |
| episodes | `GET /season/<id>/episodes?page=<n>&limit=20&order_by=asc` | 20 at most |
| media | `GET /episode/<id>/media/hls/<locale>`, `GET /movie/<id>/media/hls/<locale>` | `ja-JP` or `en-US` |

Only these. The DASH/Widevine, download and admin routes of the same API are never called.

Our ids: `<series>.<season>` = one season, `<series>` = the seasons that make one show (or the only one), `movie.<id>`;
episode = `<show>/<n>`. The real episode id is looked up in `getStreams` (cached for an hour).

## Seasons and numbering

- Every season is numbered from 1, whatever the service calls its first episode (Jujutsu Kaisen S2 is 25-47).
- Seasons that continue each other's numbers **and** have no MAL id of their own, or run past 200 episodes, are one show
  (One Piece's sagas, Naruto, Bleach). Seasons with ids of their own stay apart (My Hero Academia, Attack on Titan).
- Split cours are merged here; the matcher finds the offset by adding up episode counts (SPY x FAMILY Part 2 = +12).
- Left out: clips, recaps (13.5), specials (`SP1`, `OVA2`), seasons that hold only other languages' dubs.
- A season that mixes numberings (SPY x FAMILY S3: 1-5, 43-50) is numbered by position.
- The API gives no years, so wrong entries with the right episode count are the main matching risk. The known ones are in
  `corrections`.
- A gap in the numbering ends a show: Detective Conan stops at 123 (the site goes on at 754).

## Watch out

- **IP lock:** playlists and keys answer only the IP address (and IP family) that resolved them, for about 10 hours.
- **Wrapped keys:** the relay unwraps them (`keyMediaId`, `extractors/uniquestream.ts`). Segments are named `.png`, no prefix.
- **`tier: 'impersonate'` makes it worse:** the CDN answers 403 to it. Plain, without any header.
- A missing locale falls back silently to another one, so `hls.locale` is checked. `audio_locales` listing `en-US` is no
  proof (One Piece 1156), so `dub` is `undefined` there and `false` when it isn't listed.
- Only playlists on `get*.mediacache.cc` are used. `yte.mediacache.cc` and the ids `vx_ wtv_ bs_ bl_ ao_ yt_` are live proxies
  of licensed services.
- Only Japanese originals and English dubs: most donghua (Chinese audio) list no episode with `sub`.
- A few older titles have no subtitle file: Your Name's Japanese stream has the English subtitles burned in.
- Subtitles are text only (no styling). `adn_` titles have French or German ones only.
- The first stream of a show after a restart looks its seasons up: 1 request per season (Naruto Shippuden about 18 s,
  One Piece 4 s; cached afterwards). A match takes 5-45 s, listing One Piece about 70 s.
