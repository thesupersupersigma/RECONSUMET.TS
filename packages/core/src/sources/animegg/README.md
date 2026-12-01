# AnimeGG: recon notes (2026-11-30)

**In plain English:** AnimeGG is an old, large, self-hosted site: sub and dub MP4s in up to four qualities on its own
servers. The pages are simple HTML without a challenge. The video needs an animegg.org Referer, so it goes through the
relay. Subtitles are burned in. The hard part is knowing which show is which: the site names no years and no ids, so
only an exact title is accepted (`strictTitles`).

## Endpoints (`www.animegg.org`, plain tier, no headers)

| what | request | notes |
|---|---|---|
| search | `GET /search/?q=<q>` | rows `<a href="/series/<slug>" class="mse">` with title, `Episodes: n`, `Alt Titles : …`; at most 100; literal substring search, so `searchText()` sends the words before any punctuation |
| show | `GET /series/<slug>` | all episodes on one page, with `btn-subbed` / `btn-dubbed` badges; a show that doesn't exist is a 200 with an empty page |
| episode | `GET /<page>` | `data-id`, `data-mirror`, `data-version` per version; `<page>` is not always `<slug>-episode-<n>`, so it comes from the show page |
| embed | `GET /embed/<data-id>` | `var videoSources = [{file: "/play/<n>/video.mp4?for=…", label, bk, isBk}]`, one entry per quality; `[]` for some listed episodes |

Our ids: show = slug, episode = `<slug>/<n>`. `getStreams` makes three requests (show, episode, embed).

## Which show is which

Matching by similar titles gave wrong shows here: without years, "Haikyuu!! To the Top" (13 + 12) adds up to season 1 (25), and a
search for "Bleach: …" ends at the 2004 show. So the source sets `strictTitles`, and the matcher wants a full main title. Around that:

- `search` returns the rows whose title, without season and part, is the query's. It reads their show pages, because the last episode's
  number is what the strict match needs: the count on the site misses gaps, and a page that keeps numbering from season 1
  ends too high and is refused.
- `spellings()`: "Season 2" / "2nd Season" / "Second Season", "x" / "×", and without the site's "(TV)", "(2019)" or (films) "Movie".
- Alternative titles are dropped when two rows share one, or when a sequel or remake lists the bare title of the first.
- `FOUND` / `NOT_HERE`: checked by hand. The rest of NOT_HERE are titles that only differ in punctuation ("New Game!" / "New Game!!").

Checked live on 2026-12-01: of 70 random shows that are certainly on the site, 57 matched the right one, 13 none, 0 a wrong one
(86 popular ones: 80, 6, 0), before films lost their "Movie". Not found: titles spelled differently ("Yuukoku no Moriarty Part 2" = "2nd Season") and
OVAs of one episode that don't say so (they look like films).

## Gaps and traps

- About 1,170 separate "-dub" series: most of their videos don't exist (15 series sampled: 7 had no
  video id or page, 5 an empty list, 3 a file; SPY x FAMILY Part 2 episodes 5 and 9 are empty). They are not used, so those shows have no dub here. On normal shows the badges were right in all 23 episodes sampled.
- Episodes can be missing in the middle (Frieren 13-15 and 21), or only sub or only dub (Frieren S2 ep 1 is dub only). Split releases
  exist: Re:Zero S3 has its first and second half as two shows.
- Double episodes ("277-278") are listed under their first number; the second is usually listed as well.
- `bk` (base64) is a backup: an mp4upload page (another site's copy), or a `cdn.oose.io` file. Neither is used: One Piece 1180's 1080p oose
  file has no moov atom.

## Video

`/play/<n>/video.mp4` → 302 `vidcache.net:8161` → 302 `sNNN.vidcache.net:8166` → MP4 (h264 + AAC). Without the Referer the last hops
answer 500. The redirects are signed and dated, so the stream is the `/play/` URL and the relay follows it on every request; it
isn't bound to the resolver's IP. An egress firewall must allow ports 8161 and 8166. Old shows are 360p.
