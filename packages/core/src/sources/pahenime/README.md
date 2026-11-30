# Pahenime: source notes (2026-11-30)

**In plain English:** Pahenime encodes shows itself (English subtitles and a small logo burnt in) and serves them from
its own servers, about half of them with an English dub. Finding a show is a title search, then every close result is
read to see which episodes it really holds: the AniList link on an entry is the site's guess, and folders often hold
more, fewer or other episodes than that AniList show. Entries whose numbering can't be proven are left out, so some
shows the site has are "not found" here rather than played wrongly. Site recon: `docs/recon/pahenime.md`.

## How it works

| step | request |
|---|---|
| search | `GET /api/search?q=` (10 results), then `GET /api/anime/<uuid>` for the close ones |
| newest episode | `GET /api/anime?page=1…7`, airing shows only |
| tracks, skip times | `GET /stream/metadata/<episode>`, `GET /api/episode/<episode>` |
| stream | `POST /stream/start/<episode>` with `X-Requested-With: XMLHttpRequest`, quality and audio index |

- The playlist has 8 bytes of PNG signature in front, the init and media segments 20 bytes of JPEG header
  (`skip: { playlist: 8, segment: 20 }`). One media playlist per quality and audio; we take 1080p, else 720p.
- Show id = `<uuid>`, or `<uuid>~<first>-<last>` for the part of an entry that is one AniList show (renumbered from 1).
  Episode id = `<show id>/<number>`; the site's 64-hex episode id is looked up in `getStreams`.

## Which entries are offered

- **Exact** (carries the AniList id): numbered from 1, no more episodes than AniList's count, and the season number in
  the folder name doesn't contradict the linked show.
- **Several AniList entries in one** ("SPY×FAMILY + Cour 2", 25 episodes linked to the 12-episode first cour): the first
  part is exact; the rest is offered as "Season N Part 2" if it is about one cour (at most two episodes more than the
  first part). Later parts in longer folders (Dr. STONE: SCIENCE FUTURE, 37 episodes) are not offered.
- **Continued numbering** (Kusuriya 3rd Season starts at 49): accepted only if the earlier seasons found in the same
  search add up to 48.
- **Dropped:** wrong links (the "Mob Psycho 100 II" entry holds season 3; "One Piece Season 09" is linked to a movie),
  a lone second cour under the first cour's id, finished shows exactly one episode short (a missing episode 0 would
  shift everything; Mushoku Tensei II is the known two-cour case), hentai (by genre).
- A one-episode entry's single row is episode 1 (`1989`, `Stampede`…). NCOP/NCED and fractional numbers are left out.

## Watch out

- **The episode list lags by up to a week** (newest episode missing in all 17 airing shows checked, entries updated up
  to six days ago; in the site's own pages too). The updates feed has the newest one, so airing shows read up to seven
  feed pages. If two episodes came out within the lag, the older one is missing for a while.
- **Slow:** a search takes 3-15 s (one request per close result, one per second). Responses are kept 20 minutes.
- `/stream/start` remuxes on demand: 2-4 s, about 20 s for a movie. Each call costs the site a remux, so only call it
  when someone watches. How long a prepared playlist stays is unknown; it carries no token, expiry or IP lock.
- Hardsub only, and **the dub has the full English dialogue subtitles burnt in too**. Audio is AAC or **Opus in fMP4**
  (Safari: recent versions only).
- One Piece has gaps (686 of 1180 episodes). `is_dual_audio` is per episode (One Piece: 462); the dub of the newest,
  feed-only episode is assumed absent.
- The CDN needs no headers and sends CORS `*`. The API answered 502 once in about 20 calls; a retry works.
