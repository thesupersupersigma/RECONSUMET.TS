# MeguAnimes: how it works (2026-11-30)

**In plain English:** meguanime.com wraps other sites' servers, but it also keeps its own static video library (the
"vault"): about 5,170 shows filed under their AniList id, with sub and dub as separate files. We use only the vault. The
scraped servers behind `/api/*` are never called: they are other sites' streams with per-request canary segments inserted.

## Requests (all `plain`, no headers, no tokens)

| what | request | notes |
|---|---|---|
| manifest | `GET https://meguanime.com/api/vault-manifest` | 410 KB, `{ "<anilistId>": { "sub": [n], "dub": [n] } }`. Cached in memory for an hour |
| playlist | `GET https://lib.meguanime.com/lib/<anilistId>/<sub\|dub>/<n>/index.m3u8` | one media playlist, relative `.ts` segments, no encryption |
| subtitles | `GET …/<n>/subs.json` | `[{ code, label, file, default }]`, files in the same folder. **404 = hardsubbed** (sub): no subtitle is returned |

Our ids: show = AniList id, episode = `<anilistId>/<n>`. Episode numbers are the AniList entry's own (split cours and
seasons are separate entries), so the offset is always 0. The site searches AniList itself: `search` returns [], the
matcher uses `lookup`. The manifest has no titles, so shows are called `AniList <id>`.

## What to know

- Very long shows are mostly missing (One Piece: 7 episodes, Detective Conan: 7, Black Clover: 1) and some shows have gaps;
  NARUTO: Shippuuden is complete (500). Dubs can be missing or behind where other sites have them. Some entries are dub only.
- A new episode shows up at most an hour late, because of the manifest cache.
- The quality is not stated (no master playlist): mostly 1080p, older shows at source resolution, hence `auto`.
- No token, expiry or IP lock. Segments, playlists and VTT files answer with CORS `*`, so direct play works too.
- The library's server answers an occasional 502: the fetcher retries. A `subs.json` that keeps failing is an error, so
  an outage never passes for a hardsub.
- **Subtitle sync differs per file** (speech against cues, mid-episode): in sync for SPY x FAMILY Part 2 ep 1 and Vinland
  Saga ep 2, about right for Shippuuden 250, 0.5 s late for Shippuuden 100 and **3.6 s late for Shippuuden 500** (its cues
  run 43 s past the video, so they were timed for another cut). Inconclusive for Frieren S1/S2. The site gives nothing to
  detect or correct it with.
- It is a small hobby site and the open library could be closed at any time. Some files are re-cuts of other sites' videos.
