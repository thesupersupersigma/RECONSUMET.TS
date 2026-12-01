# AnimeHeaven: source notes (2026-12-01)

**In plain English:** AnimeHeaven is an old-school PHP site that encodes release files itself: one 720p MP4 per episode,
English subtitles burnt in, Japanese audio only. No protection. It knows no AniList ids, so a show is found by title,
and each result's page is read for the romaji title, year and episode count. Old videos were deleted once and only
partly restored, so many shows have gaps or no video at all. Site recon: `docs/recon/animeheaven.md`.

## How it works

| step | request |
|---|---|
| search | `GET /search.php?s=<text>`, then `GET /anime.php?<id>` for at most 15 results |
| show | `GET /anime.php?<id>`: titles, year, count, and a 32-hex file key per episode |
| stream | `GET /gate.php` with `Cookie: key=<file key>`, then the first 64 bytes of each server's MP4 |

- Show id = the site's 5 characters, episode id = `<show id>/<number>`; the file key is looked up in `getStreams`.
- The site searches for the exact text inside its titles, so we send the longest piece without punctuation, season
  marker or sequel number ("Re:Zero … 2nd Season" → "Zero kara Hajimeru Isekai Seikatsu").
- The same file is offered by up to three servers (a per-show one, then `ct` and `ck`). Each server that answers 206 with
  an MP4 header is one entry, in the page's order. No server answers: an error, never a dead link.
- The gate page has a decoy `<video>` in a comment (`gif.mp4`, 3.7 s). Comments are cut and every URL must carry the
  requested file key.
- No headers, signature, expiry or IP lock seen. The file answers Range requests.

## Which season

- "Part II" is passed on as "Part 2"; "Title 2" / "Title II" also as "Title Season 2", the matcher's words.
- Type: MOVIE (tag or title), OVA/SPECIAL (title), TV for anything else with several episodes, else unknown. An entry
  with several movies is sent as TV, so that no single movie matches it by accident.
- The site hides some names ("Sorcery Fight" = Jujutsu Kaisen); the romaji line has the real one.
- `corrections` in `index.ts` hold what titles can't decide: movies sharing one entry, Mushoku Tensei II (whose
  "0.0" no other source counts, so it stays out), and shows whose numbering differs or that only look like a sibling. Checked by hand through the
  release file name (`Content-Disposition`), the duration and extracted frames. **A `showId: null` there stays until
  someone removes it, even if the site adds the show.**
- Sound comparison with AniZone (300 s of loudness) shows the same episode and Japanese audio for One Piece 1 and 130,
  SPY x FAMILY Part 2 (1, 13), Re:Zero S2 Part 2, Naruto 100, Fruits Basket 2019. AniZone's Mushoku Tensei II lacks
  episode 0, so its numbers equal the site's, not AniList's.
- 615 of about 1,600 entries (sequels, movies, whole franchises) were run against the matcher. An unaired sequel
  without a year on AniList can still match the first season until AniList gives it one.

## Watch out

- **Gaps:** One Piece 131-1032, Bleach from 97, Naruto Shippuden from 72, Hunter x Hunter from 76, and 45 of the 615
  entries have no video (`getShow` fails for those). Only listed episodes are returned.
- Left out: recaps ("7.5"), uncensored ("3un"), cinema recordings ("1tr"), raw and other-audio versions, and episodes past
  the site's own count (OVAs numbered after the last one). "8v2" replaces "8".
- A first search of a big franchise takes up to 16 s (one request per second). Pages are kept 10 minutes.
- Not every server has every file. Movies are up to 1.2 GB.
