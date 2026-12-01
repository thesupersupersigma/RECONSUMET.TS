# AnimeNoSub — notes (2026-12-01)

**In plain English:** AnimeNoSub is a WordPress site that uploads its own copies of simulcasts to file hosts. We use
only the ones on Vidmoly: burned-in English subtitles, 720p to 1080p, sub and (for some shows) dub. Good for 2023 and
newer; most older pages only have dead hosts. Everything is open to plain requests. Full recon:
`docs/recon/animenosub.md`.

## What is used

| what | request | notes |
|---|---|---|
| search | `GET /?s=<query>` | first page (10 rows), then the page of every usable row, because only that has the other titles and the year: up to 10 s uncached |
| show | `GET /anime/<slug>/` | all episodes in one page, cached 10 minutes. Slugs may be percent-encoded (`ranma-%c2%bd-2024`) |
| servers | `GET /<episode slug>/` | `select.mirror > option`, base64 of an iframe. Chosen by host, never by label |
| Vidmoly | `GET https://vidmoly.{biz,net,org}/embed-<code>.html` | HLS master in plain text, then one request to see that it answers |

Ids: show = slug, episode = `<slug>/<n>`. The site never says which AniList entry a show is: titles, type, year and the
planned episode count go to the matcher. Listings never say `sub`/`dub`, which needs the episode page.

- A sequel's "other titles" often hold the bare franchise title: dropped. A sequel is only offered for a query without
  season if what comes before it is there too, otherwise season 2 would match a season 1 the site doesn't have.
- BD entries are skipped if the normal one exists. Genres `hentai`, `erotica` and `live-action` are refused.
- Seasons, parts and cours are shows of their own that start at episode 1. Only whole episode numbers are kept.
- Dubs: a `DUB` option on the same page, or a separate show with the same title + "DUB", found with one more search.
  Dub-only shows (Blue Eye Samurai, Castlevania) and dubs under another title are not found. RAW options are never used.

## Warnings

- **`ipLocked`**: the URL names the resolver's network (`asn=`) and lasts 12 hours. Whether it is enforced elsewhere is
  untested. No Referer needed.
- **One server only.** Some Vidmoly storage boxes are down now and then: the page is fine, but the master never answers.
  The extractor asks for the master (10 s limit), so such a file is an error, not a stream that hangs.
- Re:ZERO season 1 is only there as the Director's Cut (13 double-length episodes): mapped to "not here".

## Left out

- **Vidara**: only segment 0 has the H.264 SPS/PPS. On 4 of 4 files, segments from later in the episode don't decode
  alone, so resuming mid-episode would fail. A check that opens the stream from the start (ffmpeg with `-ss`) reads
  segment 0 first and misses this. Its URL also carries the server's IP.
- MegaPlay (another source's), Vtube (almost all dead), Byse (captcha), upn, Netu, StreamSB, StreamWish, Streamtape.
