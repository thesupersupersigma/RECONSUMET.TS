# AnimeOnsen: recon notes (2026-11-30)

**In plain English:** AnimeOnsen is a small, tidy site that encodes its own videos and serves them from its own CDN with
real soft subtitles (styled ASS, usually 9 or 10 languages, English only on some, 34 on one movie). A clean JSON API covers everything and gives MyAnimeList ids. Two
catches: it is Japanese audio only (no dubs) at 720p only, and the video is MPEG-DASH, not HLS, so our relay has to
build the HLS playlist itself (simple and tested below). It is sub-only and has no One Piece.

Measured on tsss-server (Linux, home connection). Everything below was requested live unless it says "not verified".

## Domains

| domain | status |
|---|---|
| `www.animeonsen.xyz` | site, 200 on every try (5+ over about 25 min), Cloudflare, no challenge |
| `api.animeonsen.xyz` | JSON API and subtitles |
| `search.animeonsen.xyz` | Meilisearch |
| `cdn.animeonsen.xyz` | video |
| `v3-dev.animeonsen.xyz` (index "beta") | does not resolve |

## Protection and tier

**plain** everywhere, impersonate identical. Cloudflare firewall rule (not a challenge): `cdn.` and the subtitle endpoint answer
403 unless the Referer is **exactly on `https://www.animeonsen.xyz/`** (`https://animeonsen.xyz/` without `www` = 403). A
`Lavf/…` User-Agent also gets 403, so test with a browser UA. No rate limit seen at about 1 request/s.

## Access token (anonymous, what the page gives every visitor)

1. `GET https://www.animeonsen.xyz/` (GET, not HEAD) sets the cookie `ao.session`; it lives 7 days.
2. Token = URL-decode the cookie, base64-decode it, **add 1 to every char code**. The result is a JWT (RS256,
   `client_credentials`, 7 day expiry).
3. Send `Authorization: Bearer <token>` to `/v4/content/*`. Without it: 401 (then fetch a new cookie). Cache it, ask again on 401.

The old trick of calling the OAuth endpoint with a client secret is not needed.

## Endpoints

| what | request | notes |
|---|---|---|
| search | `POST https://search.animeonsen.xyz/indexes/content/search`, JSON `{"q":"frieren"}`, `Authorization: Bearer <search token>` | search token = `<meta name="ao-search-token">` on the home page (a public key, read it at run time). Hits: `content_id`, `content_title` (romaji), `content_title_en`, `content_title_jp`. Fuzzy: "one piece" returns "One Punch Man" |
| search (alternative) | `GET https://api.animeonsen.xyz/v4/search/<q>` with the session token | `{ result: [{ content_id, content_title, content_title_en }] }`, no second token. **No match = HTTP 404** with a JSON body, treat as an empty result |
| show | `GET /v4/content/<id>` | `content_title`, `content_title_en`, `is_movie`, `total_episodes`, `previous_season`, `next_season`, **`mal_id`** |
| show, long | `GET /v4/content/<id>/extensive` | adds `mal_data` (status, rating, genres, studios). No year field seen |
| episodes | `GET /v4/content/<id>/episodes` | `{ "1": { contentTitle_episode_en, contentTitle_episode_jp }, … }`. For the airing show it lists only released episodes (9), same as `total_episodes` |
| streams | `GET /v4/content/<id>/video/<n>` | `uri.stream` (MPD), `uri.subtitles` (`lang` → URL), `metadata.episode[1]`: `skipIntro_s`, `skipIntro_e`, `nextEpisode_s` (strings, seconds, may be empty) |
| catalog | `GET /v4/content/index?start=0&limit=2000` | the **whole** library in one request, newest first |

Our ids: show = `content_id` (16 chars), episode = `<content_id>/<n>`. `previous_season`/`next_season` link seasons.
**MAL id is on the show answer, not on search hits** (one extra request per candidate; AniList media carry `idMal`). No AniList id.

## Library

Index listing: **1155 entries, about 15,400 episodes** (sum of `total_episodes`). Longest: Black Clover (170). Added per
year: 261 in 2026, so it is alive. One entry per cour, like MAL.

| test show | result |
|---|---|
| One Piece (21) | **absent** |
| Frieren (154587) | 28 episodes, MAL 52991, 9 subtitle languages |
| Frieren S2 (182255) | 10 episodes, MAL 59978, 10 languages |
| Your Name (21519) | yes, MAL 32281, English only |
| SPY x FAMILY Part 2 (142838) | 13 episodes, own entry, MAL 50602, 9 languages |
| airing: Magic Repo Man (home page) | 9 episodes, ep 9 streams, MAL 62922, 9 languages |

## Video (one server)

| | |
|---|---|
| URL | `https://cdn.animeonsen.xyz/video/mp4-dash/<content_id>/<n>/manifest.mpd` (static, no token, no expiry, **not IP-locked**) |
| video | H.264 1280x720, one representation (6 of 6 shows) |
| audio | AAC, one `jpn` track (6 of 6 shows). **No dub** |
| subtitles | **soft ASS** (`[Script Info] Title: [Erai-raws] English (US)`): `https://api.animeonsen.xyz/v4/subtitles/<id>/<lang>/<n>`; langs `en-US`, `es-LA`, `es-ES`, `pt-BR`, `fr-FR`, `de-DE`, `it-IT`, `ru-RU`, `ar-ME`, `id-ID`, `pl-PL` and more (Versailles no Bara has 34 codes such as `ja-JP`, `ko-KR`, `zh-CN`), so do not hardcode the list. Served as `application/wasm` although it is ASS text. Not every file is from Erai-raws (Soul Eater: `Title: Default file`). Needs the Referer, not the token. Starts with a UTF-8 BOM |
| chapters | intro start/end and next-episode time |

`data_type` was `dataType1` on all shows checked (the player has another branch that plays `uri.stream` as a plain file;
not seen). `bandwidth` values in some MPDs are nonsense (8591), ignore them.

### DASH to HLS (tested)

The MPD is static `SegmentTemplate` + `SegmentTimeline`, segments are separate CMAF files. Nothing has to be remuxed:

1. For each `Representation` `R` (0 = video, 1 = audio) write a media playlist: `#EXT-X-VERSION:7`,
   `#EXT-X-MAP:URI="<base>/stream_init<R>.m4s"`, then per segment `#EXTINF:<d / timescale>` + `<base>/<R>-seg_<n, 8 digits, from 1>.m4s`.
   `<S d r>` means `r + 1` segments of length `d`. End with `#EXT-X-ENDLIST`.
2. Master: `EXT-X-MEDIA TYPE=AUDIO,LANGUAGE="ja",DEFAULT=YES,URI=<audio>` and one `EXT-X-STREAM-INF` with
   `CODECS="avc1.4d401f,mp4a.40.2"` (copy from the MPD).

Checked: for Frieren ep 1 this gives 312 + 312 segments and 1559.9 s, equal to the MPD's `PT25M59.9S`. A master + playlists built
this way over the first 3 segments decode in ffmpeg (360 video frames, 15.05 s, audio and video in step). The relay (or the source)
must serve these generated playlists, which no current source needs.

### Segments downloaded (ffprobe)

| file | result |
|---|---|
| Frieren ep 1 video init + seg 1 | h264 1280x720, 5.005 s, 120 packets |
| Frieren ep 1 audio init + seg 1 | aac 44.1 kHz, 4.99 s |
| airing show ep 9 video | h264 1280x720, 5.005 s |

Plain fMP4, `video/mp4`, **0 prefix bytes**, not encrypted. Range requests work (206).

## Direct playback probe

| request | bare | ours | source Referer | CORS |
|---|---|---|---|---|
| manifest, init, segment (`cdn.`) | **403** | **403** | 200 | `*` |
| subtitle (`api.`) | **403** | **403** | 200 | `*` |

Same on plain and impersonate. **Needs the relay** (Referer). The video CDN is not challenged, it only has the Referer rule.

## Ads, traps

None seen. The watch page only calls `console.clear()`. No pop-ups in the player code.

## Kind

**host.** One CDN on its own domain, one uniform encode (720p, 5 s CMAF) for every show, paths keyed by the site's own content ids. The
subtitles mostly come from Erai-raws releases, so the videos are its own encodes of fansub releases. Upstream id `animeonsen`.

## Scores

| library | reliability | subtitles | dub | ease | novelty | overall |
|---|---|---|---|---|---|---|
| 4 | 9 | 9 | 0 | 6 (DASH) | 8 | 7 |

**Recommendation: build-host.** Independent, stable, best-in-class soft subs, MAL ids. Costs one shared piece of work: a
static DASH to HLS playlist generator in the relay.
