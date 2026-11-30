# AnimeX (`animex`)

Open GraphQL/JSON APIs keyed by AniList ID, and an own video server ("ANMX" = Vidcloud): 1080p/480p, often Japanese and
English audio in one master, full ASS subtitles. Full notes: `docs/recon/animex.md` (2026-11-30). Plain tier everywhere.
The other servers on the site (nero, yuki, zuna, sora, KOTO, ZEN) are other sites' streams and are left out.

## Requests

| what | request |
|---|---|
| search | `POST graphql.animex.one/graphql` `catalogAnime(filter:{query, includeAdult:false})` |
| lookup | same, `anime(anilistId)` → slug, `isAdult`, genres; then Vidcloud's page for episode 1 |
| episodes | `GET pp.animex.one/rest/api/episodes?id=<slug>`, newest ones checked on Vidcloud |
| Vidcloud episode id | `GET vidcloud.se/s-1/<anilistId>/<ep>/sub` → inline JSON, or 404 with `ANIME_NOT_FOUND` / `EPISODE_NOT_FOUND` |
| streams | `GET s.vidcloud.se/i/1448b`, then `POST /i/1448x` (ECDH + AES-GCM: `extractors/vidcloud.ts`) |

Our ids: show = `<anilistId>`, episode = `<anilistId>/<episode>`. Entries follow AniList, so the match is exact and the offset 0.

## The exchange: details the recon left open

- `time`, `expires` and the capability's `x` are unix **seconds**. The server refuses a wrong time with 401.
- The capability works: with it, one POST per episode for 20 minutes. A fresh bootstrap gives the next one.
- Rate limit: 100 points a minute; a bootstrap costs 5, an exchange 10 (`x-ratelimit-*` headers), then 429 with `retry_after`.
  The host rule allows one request per 8 s, so **the first stream after a pause takes about 8 s** and simultaneous requests
  queue 8 s apart. The timeout there is 60 s, waiting included.

## Watch out

- **`ipLocked: true`**: the master's token may be bound to the IP that did the exchange. It could not be ruled out (only one IP
  to test from), so a relay on another IP doesn't get these streams.
- **One User-Agent**: the master answers 403 unless the User-Agent is the exchange's, so it is in the stream headers.
  Playlists, segments and subtitles need the Referer only.
- The master's token lives about 10 minutes: load it soon, don't keep stream results longer.
- AnimeX's `hasSub`/`hasDub` count every server. `false` is passed on, `true` becomes "unknown"; a dub Vidcloud lacks throws.
- Vidcloud is behind on some airing shows and has gaps: SPY x FAMILY (140960) lacks episodes 1 and 2, Attack on Titan (16498) and
  Jujutsu Kaisen 0 (131573) are missing. Missing shows are not found; missing newest episodes are not listed; other gaps are listed
  but throw.
- Some AnimeX lists run on past the entry (100784 lists 26 of 12): cut at the episode count when the last three are missing.
- Two video layouts: own encodes (`both`, or `sub` only) and, for some episodes, separate muxed `sub` and `dub` streams at 25 fps that
  look like MegaPlay copies.
- Subtitles are ASS; when the main one is over 8 MiB (Frieren S2: 14 MB; the relay's limit) all tracks of that episode are VTT, and
  fansub VTTs may open with a "your player doesn't support" note. Fonts (`fs.anicdn.se`) are not passed on: no field for them.
- Intro/outro marks are sometimes wrong: Mob Psycho 100 ep 5 gives its 42 s cold open as the intro. Marks shorter than 60 s or
  longer than 120 s are dropped; a wrong mark of normal length would still get through.
- Adult entries (`isAdult`, Hentai) are dropped in search, lookup and getShow.
- `vidcloud.se` pages carry Cloudflare's passive detection script. It is never run, and nothing asked for it.
