# AniHQ: source notes (2026-11-30)

**In plain English:** AniHQ (anihq.cc) uploads its own 720p files, English subtitles burnt in, to shared video hosts: one
file for the sub and often one for the English dub. Its titles, years, counts and season/cour split are AniList's, so
shows match with offset 0. About half of its ~6,100 shows are placeholders without any video. Full recon:
`docs/recon/anihq.md`.

## How it works (everything on the plain tier)

| step | request |
|---|---|
| search | `GET /wp-json/kiranime/v1/anime/search?query=` (≤ 24 rows of HTML), then `/anime-show/<slug>/` for the close ones (≤ 8) |
| episode list | the newest episode's page (from the show page), which links all of them; a movie's has no list |
| servers | `GET /watch/…/`: `data-embed-id="<b64 label>:<b64 embed url>"`, label = `Stream-<n>` + `sub`/`dub` |
| VOE | `voe.sx/e/<id>` → domain of the day → obfuscated JSON config → HLS master (`extractors/voe.ts`) |
| MixDrop | `mixdrop.ag/e/<id>` → packed script → MP4 (`extractors/mixdrop.ts`) |

Our ids: show = slug as the site writes it (may hold `%e2%98%86`), episode = `<slug>/<number>`. An episode page's name does
not follow from them: WordPress adds `-2`, `-3` when titles collapse to the same slug (Gintama° 36 =
`gintama-episode-36-3`), so `getStreams` reads the list first. Pages are kept 10 minutes.

## Servers

- `Stream-N` doesn't name the host: they are told apart by the embed's hostname. VOE is on nearly every page, MixDrop on some.
- **VOE links carry the resolver's network and expire after 4 hours** (`ipLocked: true`): resolve where the relay runs.
- **MixDrop links answer only to the User-Agent that fetched the embed page** and refuse a foreign Referer: both requests send
  `RECONSUMET.TS`. They expire after about 4.8 hours. No CORS header.
- Uqload (about half the pages) was down (HTTP 522) all evening on 2026-11-30 and back the next day: expect outages.
- **Left out:** Stream-4/FileDitch (its file is a JavaScript verification page).
- Older shows are 360p-480p.

## Matching

- `search` reads the close rows' show pages (one per second, so a first search takes 2-10 s). Titles given: romaji,
  English, native. Not the synonyms: the seasons of a show share them ("SxF").
- The search drops short words and ranks badly: "K-ON!" returns 24 other shows. A full page without an exact title →
  the show page whose slug the title makes is tried too (`k-on`, `k-on-2`).
- Checked on about 50 sequels, split cours and movies (Attack on Titan, Gintama, Re:Zero, 86, Dr. STONE, Mushoku Tensei,
  Demon Slayer, Kusuriya): all right, offset 0. Of the shows named in its episode sitemap, about 40 list more episodes
  than AniList counts.
- **Placeholders** stay in the search results: they keep their AniList entry from being matched to a sibling. `getShow`
  then throws "has no videos" (neither the newest nor the first episode has one).
- **Old movies and specials cut into 2-4 videos** (Spirited Away, Howl, Perfect Blue) are refused by `getShow`. Episodes
  beyond the entry's count (Digimon Adventure 02: 67 of 50) are hidden: most likely another show's.
- `Hentai` (genre) is dropped.

## Watch out

- **Sub and dub are per episode and unknown until it is opened**: `sub`/`dub` are `undefined`. Some shows are dub only
  (K-ON!!, Dragon Ball Z), some episodes have nothing.
- Hardsub only; the dub has no subtitles.
- **robots.txt:** disallows `/?s=` and `/search/` for everyone (not used here: the JSON search isn't listed), and everything
  for a list of bots by name, among them `ClaudeBot`, `GPTBot`, `python-requests`, `node-fetch`, `axios` and `HeadlessChrome`.
  Requests go out with the fetch layer's default User-Agent, nothing is disguised. Whether to run this source is the
  operator's choice.
- 1 request per second per host; no rate limit met.
