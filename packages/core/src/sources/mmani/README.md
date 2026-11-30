# Mmani (`mmani`)

Formerly Anime Defenders / AniBD. Re-encodes mostly Blu-ray releases to 1080p and 720p at 60 fps, on its own storage, with one
soft English subtitle per episode. Keyed by AniList id, so matches are exact. Japanese audio only, no dubs.
Full notes: `docs/recon/mmani.md` (2026-11-30).

## Requests (all plain tier)

`/ajax.php` answers 403 ("Forbidden") without **both** `Referer: https://mmani.com/` and `X-KF-Req: <24 hex>`. The key is the last
argument of an inline script in the home page (`(window.fetch, "<key>")`). It is kept and read again after a 403.

| what | request | notes |
|---|---|---|
| search | `/ajax.php?search&keyword=<q>&page=<n>&limit=20` | matches `postname` (romaji) and **substrings of the AniList id**; 20 rows a page, no more |
| show | `/ajax.php?single&postid=<postid>` | titles, genres, season type, AniList id; 404 page if missing |
| episodes | `/ajax.php?episodes&epid=<AniList id>` | `[]` if it has none; the link ids can't be guessed |
| servers | `/ajax.php?eplink&data=<link>` | `R-HD`, `SR` (either may be missing), `SB` |
| player | the server's `link`, Referer `https://mmani.com/` | `window.PLAYER_CONFIG`: playlist (relative or absolute) and subtitle as JSON |
| playlist | `https://play.anien.top/hls/…/index.m3u8`, same Referer | plain media playlist; segments on `jsdelivrN.23t3k20.top` (`.jpg`, but MPEG-TS from byte 0) |

Our ids: show = the site's post id, episode = `<postid>/<number>`. The post id is used because nothing but the search finds
a show by its AniList id, and that needs up to 9 pages for two-digit ids. One-digit ids (33 pages) are left to the title search.

## Adult titles

Dropped by `lookup` and `search` and refused by `getShow` and `getStreams`: anything with "Hentai" in its genres or season type (29 of
1717 entries), plus 13 ids that AniList flags as adult and the site only tags `ANI16+` (`UNTAGGED_ADULT`; all 1717 ids were
compared with AniList on 2026-11-30, so an adult title added later without the tag gets through). `ANI16+` itself is mostly plain ecchi
(324 entries) and stays. The site's images are uncensored and not used.

## Watch out

- **Part of the library is dead.** The site is moving to new storage; what hasn't moved only has the old player
  (`playeng.animeapps.top`: `SB`, or an `SR` pointing there), which is never used. Examples on 2026-11-30: NARUTO 1, Tenki no Ko, Your Name, and One Piece
  700 and about 990 to 1150 (1000 included), while 1 to 950 and 1175 to 1180 play. Such episodes are still listed, so `getStreams` throws.
- `getStreams` checks each server's playlist and one segment from the middle and leaves out what doesn't answer. A lookup of one
  episode therefore takes about 8 requests and 4 to 6 seconds.
- **`play.anien.top` redirects to `cloud.google.com` when the Referer is missing or foreign**; the requests here follow no redirects.
- **Split seasons are often one entry** (AniList's first part). `MERGED` maps the later parts where the site's count is exactly
  the sum of AniList's. Others (Vanitas, Yuukoku no Moriarty, Shokugeki San no Sara, Prisma Illya) have extra rows and aren't mapped.
- A second row "01" whose link ends in `0sp` is episode 0 (Mushoku Tensei II). Rows named "OVA", "29 SP1", … are left out.
- The quality comes from the file id (`R-HD` is 1080p, `SR` usually 720p). 60 fps, up to 8 Mbit/s.
- Subtitles are converted from ASS: positions are lost and some files hold junk cues, e.g. drawing commands ("m 327 472 b …", 1782 of
  them in SAKAMOTO DAYS 12), karaoke syllables (86 ep 12) and `{translator notes}`.
- No expiry, no IP lock, no rate limit noticed at 1 request/s.
