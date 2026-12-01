# KissKH: recon notes (2026-12-01)

**In plain English:** an Asian-drama site with about 2,500 anime on its own CDN: 720p, English subtitles burnt in. It gives
no AniList ids, years or formats, so matching is by exact title only. Some well-known shows (Frieren, SPY x FAMILY,
Jujutsu Kaisen) are hidden in some countries; those are treated as not there. No dubs. Full recon: `docs/recon/kisskh.md`.

| what | request (plain tier) | notes |
|---|---|---|
| search | `GET kisskh.co/api/DramaList/Search?q=<q>&type=3` | `type=3` = anime; fuzzy, and leaves hidden shows out |
| show | `GET /api/DramaList/Drama/<id>?isq=false` | `type` must be "Anime"; 400 "Legal Issues!" = hidden here |
| video | `GET /api/DramaList/Episode/<epId>.png?err=false&ts=null&time=null&kkey=<key>` | `Type` 1 = own CDN, anything else is refused (`awish.pro` embeds are dead) |
| subtitles | `GET /api/Sub/<epId>?kkey=<key>` | only asked for when the video has none burnt in |

- **Rate limit:** 429 above about 30 requests a minute, so 1 request per 2 s. A match takes 1 to 4 searches plus a show
  request per candidate (2 to 10 s). Show replies are kept for 10 minutes: new episodes can appear that much later.
- Show id = the site's id, episode id = `<show id>/<number>`. The site's own episode id is looked up in the show reply.
- `kkey` is AES-128-CBC over a hash of fixed parts and the episode id. If it stops working, re-read the recon's key section.

## Matching

- A row counts only if one of its titles is the query, apart from season, part, year, spaces and "wo"/"o". Season and
  part must be named on both sides or on neither.
- Titles are "English - Romaji", and each half can contain " - " too: `titlesOf` tries the splits, but never a lone
  first part of three.
- Year: from the title, else the show's `releaseDate`. Below id 4000 that date is one import day in 2021, so there is
  none; `YEARS` has it for the shows that a sequel or remake would otherwise be taken for. A late upload has the upload
  year: such a show is missed rather than matched wrongly. A future remake of an undated old show needs a new line there.
- All 2,553 rows were matched offline against the whole catalog; what came out twice is in `YEARS` or `corrections`.
- The episode count includes an episode 0 and half episodes; the numbers themselves are right. Merged seasons (Dandadan,
  Jigokuraku, Kaiju No. 8) get their offset from the matcher.
- "(Dub)" entries (23 shows) are left out: their audio was not checked, and they are separate shows.

## Video and subtitles

- `hlsNN/<32 hex>/ep.<n>.<time>.m3u8`: stored copies of old Gogoanime files, always with English burnt in. The subtitle
  files listed for some of them belong to other releases and would show twice: not used.
- `tmp/` and `hlsNN/<name>/index.m3u8`: own encodes with a "KISSKH" logo. No subtitles listed = burnt in. Otherwise the
  files under `sub.cdnvideoNN.shop/auto-upload/<show>/<episode>/` (plain SRT) go with the video; checked against the sound
  of three shows, 0.0 to 0.2 s off. An episode that only has other or encrypted (`.txt1`) files is refused, because its
  video has no subtitles at all. So is one whose subtitle call is blocked (451).
- `master/<id>.m3u8` (some newer Chinese shows): a master up to 1080p, fMP4, stored here but taken from a donghua site
  (its logo is in the picture), English burnt in.
- No IP lock or expiry seen, no Referer needed. Segments are MPEG-TS named `.png`/`.jpg`, hosts rotate; only
  `*.cdnvideoNN.shop` playlists are accepted.
