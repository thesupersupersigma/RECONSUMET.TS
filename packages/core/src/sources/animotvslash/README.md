# Animotvslash — notes (2026-11-30)

**In plain English:** Animotvslash encodes and uploads its own copies of what has been airing since about early 2026.
We use only those: on its own proxy `ia.animotvslash.ru`, its Rumble account, and MP4s on `cdn4.videas.fr`. New
episodes have soft subtitles in up to dozens of languages, older ones burned-in English. The rest of the site (most of
it) is other sites' embeds, and this source returns nothing there. Full recon: `docs/recon/animotvslash.md`.

## What is used

| what | request | notes |
|---|---|---|
| search | `GET https://animotvslash.to/search/__data.json?q=` | SvelteKit/devalue data. A literal substring search over the titles, at most 24 hits, with the AniList id. `'` and `’` differ, so we search for what comes before one; "Space☆Dandy" misses the site's "Space Dandy". "(Dub)" shows are dropped: they would shadow the real show |
| show | `GET https://animotvslash.to/anime/<slug>/__data.json` | all episodes and their page slugs, cached 10 minutes. Genre `hentai` is refused |
| embeds | `GET https://animotvslash.org/<episode slug>/` | `<option value="base64(iframe)">`; label starts Sub / SoftSub / Dub |
| ANIMO-P | `GET https://player.animotv.ru/v/<id>.json` with the site's Referer, or the same JSON base64url-encoded in `player.animotv.ru/#…` (mid-2026, no request) | `title`, `master`, `alt[]`, `subs[]`, `skip` |
| other players | `GET https://animotvslash.org/{jw,plyr,vidstack}-player/i-<id>/` | `CFG.src`. Only asked when ANIMO-P gave no server |

Ids: show = slug, episode = `<slug>/<n>`. Listings never say `sub`/`dub`: the site's flags count other sites' embeds too.

**Never used:** `animotvslash.ru` (pages and `/api/`), anything behind a Cloudflare challenge or Turnstile, and every
third-party embed. `.to` itself asks for Turnstile before it shows embed links; `.org` prints them in its public pages.

## Video

| storage | upstream | notes |
|---|---|---|
| `ia.animotvslash.ru/s/…` ("Animo") | `animotv` | HLS, 1080/720/480p. 403 without the site's Referer. Segments are TS disguised as `.ico`, `.js`, `.css`: the relay's content-type rewrite is enough |
| `ia.animotvslash.ru/animo-audio-…` ("Animo 2") | `animotv` | the same files, proxied from archive.org, 1080p only |
| `rumble.com/hls-vod/…` ("Rumble") | `rumble` | HLS up to 1080p |
| `cdn4.videas.fr/….mp4` ("Videas") | `videas` | whole files, up to 1.6 GB; 206 with the site's Referer |

Every stream sends `Referer: https://animotvslash.org/` (the subtitles on `ia` need it too). No IP lock, signature or
expiry seen.

## Left out

- **`cdn.videas.fr` HLS: a decision for the project owner.** Videas answers 403 to this site's Referer, so it refuses the
  site on purpose. It answers 200 when no Referer is sent (the site's own player hides it that way). We don't drop the
  header to get past that block. Cost: it's the only own copy of much of Winter 2026. On episode 1 of the 78 shows on the
  site's Winter 2026 page, 49 have nothing else (Sentenced to Be a Hero, Hell's Paradise 2, Golden Kamuy Final,
  Fire Force 3 part 2, Medalist 2, Trigun Stargaze, You and I Are Polar Opposites, Fate/strange Fake, …), 9 play anyway.
- **Videos without sound.** Multi-audio SoftSub and Dub episodes (Blue Box 2, Tank Chair) keep their audio in separate
  `.bin` / `.m4a` files and need a synthesized master, which the relay can't make. Their hard-subbed copy and the
  separate dubbed Rumble file still play, but their soft subs are lost.
- **Wrong files.** One Piece episode 1's players hold episode 1159. The release title in the JSON (or the MP4's file
  name) must not name another episode; the JSON's `ep` repeats the page's number and proves nothing. The HTML players
  name no episode, so they are trusted only if every ANIMO-P JSON of that page could be read and agreed. Pages without
  any ANIMO-P (One Piece 1159-1180) can't be checked this way unless an MP4 carries a number.
- Dubs that the site files as a separate "(Dub)" show.

## Coverage

12 shows sampled per season, middle episode: Fall 2025 0 playable, Winter 2026 7 (later episodes moved to Rumble),
Spring 2026 8, Summer 2026 11, Fall 2026 11. Before that nothing, except some new movies and the newest One Piece episodes.
