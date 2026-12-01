# AnimeOnsen: notes (2026-11-30)

**In plain English:** AnimeOnsen encodes its own videos (Japanese audio, 720p) and serves them from its own CDN with
real soft subtitles, usually in 9 or 10 languages. It has a JSON API with MyAnimeList ids, about 1150 shows, and no
dubs. The video is MPEG-DASH; the relay turns the manifest into HLS. Full recon: `docs/recon/animeonsen.md`.

## Requests

| what | request | tier |
|---|---|---|
| session | `GET https://www.animeonsen.xyz/` → cookie `ao.session` (every visitor gets one, 7 days) | impersonate: with a non-browser User-Agent the page comes without the cookie |
| search | `GET api.animeonsen.xyz/v4/search/<q>` (no match = 404 with JSON; `/` can't be in a query) | plain |
| show | `GET /v4/content/<id>` (`mal_id`, `is_movie`, MAL genre ids), `/v4/content/<id>/episodes` | plain |
| episode | `GET /v4/content/<id>/video/<n>` (an episode that doesn't exist answers 200 with `episode[1] = null`) | plain |

The API wants `Authorization: Bearer <token>`: the cookie, URL-decoded, base64-decoded, every byte + 1. It is kept in
memory, shared by all requests, and replaced after a 401. It is not a secret of ours, but never log it.

Ids: show = `content_id`, episode = `<content_id>/<n>`. `total_episodes` is sometimes wrong (16 for a show with 24);
the episode list is right.

## Matching

- The API can't be asked for a MAL id (neither can the catalog index or the search index), and knows no years. So `search`
  fetches the entry of each close hit (8 at most, cached for an hour) and returns its MAL id: the matcher takes that or
  nothing. By title alone, an offline simulation gave hundreds of wrong matches ("Berserk" → "Boushoku no Berserk").
- One entry per MAL entry. `corrections` has the ones that differ from AniList, found by comparing episode counts with
  the offline database (all but 11 entries, whose titles it doesn't have; equal counts can still hide a shift): My Hero Academia 2 (+1), Attack on Titan Final Chapters, and four shows cut up differently.

## Video

`https://cdn.animeonsen.xyz/video/mp4-dash/<id>/<n>/manifest.mpd`: static, no token, no expiry, no IP lock, 5 s CMAF
segments. H.264 720p and one Japanese AAC track. Manifest, segments and subtitles need the Referer
`https://www.animeonsen.xyz/` (exactly that host; also the subtitles on `api.`), and a `Lavf/…` User-Agent is refused.

Subtitles are ASS with a BOM, served as `application/wasm`. Older shows have English only. Nearly all have an intro
start and end; for the ending only the start is known, so there is no `outro`.

ffmpeg 4.4 can't seek in fMP4 HLS (0 frames, also in playlists it wrote itself). That isn't the stream: a playlist that
starts in the middle decodes fine, and the segments carry the right timestamps.
