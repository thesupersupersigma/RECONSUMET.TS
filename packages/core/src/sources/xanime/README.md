# Xanime — notes (2026-11-30)

**In plain English:** Xanime copies episodes from other sites onto its own servers. It has one of the biggest libraries
(about 11,200 titles, sub and often dub) and an open API that finds a show by its AniList or MAL id. Video is plain HLS: no
crypto, no Referer check, not bound to an IP. Weak spots: many older sub copies have burned-in subtitles, quality varies per
copy, and a few copies are broken. Full recon: `docs/recon/xanime.md`.

## API: `POST https://xanime.me/z2/` (GraphQL, plain tier, no key)

| what | field |
|---|---|
| by id | `get_q27(select:{al_id:"…"})`, `get_q27(select:{mal_id:"…"})`: what the site's own list import uses |
| search | `get_q27(select:{word:"…"})`: every word must be in the **main** title (synonyms aren't searched) |
| show | `get_q02(id:"<ani_id>")` |
| episodes | `get_q01(select:{ani_id,init,size,page})`: `init` ≤ 60 = size of page 1, `size` ≤ 120 = size of the others |

Aliases work (`{p2:get_q01(…) p3:get_q01(…)}`), so a lookup by both ids or the 10 later pages of One Piece is one request.
`init:1,size:1,page:n` returns the n-th episode alone, with its sources.

Our ids: show = `ani_id`, episode = `<ani_id>/<number>`. Entries are numbered from 1, per AniList entry: over 20 checked, with
split cours (SPY x FAMILY, Re:ZERO, Mushoku Tensei, Attack on Titan, Bleach TYBW, Demon Slayer). Sometimes an id entry holds
the next cour too (Attack on Titan S3 = 22 episodes under part 1's id): offset 0 is right there as well.

## Matching

- `lookup` takes the AniList hit, else a MAL hit that carries no other AniList id.
- **Duplicates:** some shows exist again without any id. Frieren S2's id entry (94436) lacks episode 9 and has 10 only as dub;
  the one without ids (100016) has all 10, with soft subs. `lookup` takes such a duplicate only if each entry lists the other's main
  title, year and type are equal, and it has at least as many subs and dubs and more in total. One extra request.
- `search` leaves out entries with only a MAL id: `lookup` finds them exactly, a title comparison could only get them wrong.
- **Adult:** entries with `info_meta_rating_nsfw` are dropped. That flag covers MAL's "R+" too (High School DxD, Macross
  Plus Movie), about 9% of the library, so this source misses those. Duplicates without metadata are not always flagged.

## Copies (`src_name`, storage folder)

| name | folder | subtitles |
|---|---|---|
| `Vidplay` | `s3v` | none; burned in on sub (we add "(hardsub)") |
| `1` | `s1v` | soft VTT, 1 to 13 languages |
| `HD-1`, `Vidstream-2` | `s6v` | soft VTT, or ASS + VTT twins (we keep the ASS) |

Usually one sub and one dub copy per episode, and which kind varies per episode of the same show.

- **Broken copies:** some `s6v` copies have only their first segment, the rest is 404 on every host (One Piece 1 dub,
  Tensei Goblin 1: 2 of 15 `s6v` copies checked; 0 of 72 random `s1v`/`s3v` ones). `getStreams` therefore asks for a middle
  segment of `s6v` copies and leaves the copy out if it is missing (3 requests, about 2 s). `getShow` can't know, so such an episode
  is listed but has no server. A copy that stops later (Frieren S2 ep 9, lowest quality: last segment missing) isn't noticed.
- **Late audio:** some `Vidplay` sub copies (One Piece 500, 999, 1000, 1100) store the sound about 8 s after the matching
  picture in the file. Both tracks start and end together by timestamp, so a buffering player should stay in sync (not tried in a browser), but ffmpeg's default probing finds
  "0 channels" at the start (`-analyzeduration 60M` fixes it).
- Seen missing: Attack on Titan S2 ep 1 sub (dub only).

## Video

Hosts `xanivsrc1`…`7` and `10` `.org`, interchangeable. Master → `a-index-fN-v1-a1.ico` → `seg-N-….<css|png|js|…>`; endings
are decoys, segments are plain MPEG-TS, no key. CORS only allows the site, so it needs the relay, with no extra headers. URLs carry an
expiry (3 to 6 h) and a signature that the hosts don't check today; resolve again instead of relying on that.
