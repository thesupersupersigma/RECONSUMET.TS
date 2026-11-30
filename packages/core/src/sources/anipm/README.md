# ani.pm: source notes (2026-11-30)

**In plain English:** ani.pm (now `anipm.pk`) stores its own video in two libraries: "Beta" (clean encodes, every audio
language in one stream) and the normal "Ani.pm" server. Shows are keyed by AniList id, nothing is encrypted. The site
and its video servers refuse ordinary Node connections, so **everything, video segments included, goes through the
impersonate tier**: it can only play through the relay, and costs the relay more CPU than other sources.

Full recon: `docs/recon/anipm.md`. Our ids: show = `<anilistId>`, episode = `<anilistId>/<n>`, offset always 0.

## Requests

| what | request | robots.txt |
|---|---|---|
| search | `GET anipm.pk/api/anime/catalog?q=` (used instead of `/search`) | allowed |
| show, titles | `GET /api/anime/ani/<anilistId>?routes=e4` (404 = not there) | allowed |
| own inventory | `GET /api/anime/anipm-server/_packages?anilistId=` | **disallowed** |
| beta inventory | `GET /api/anime/beta-server/<anilistId>` | **disallowed** |
| beta player | `GET /api/anime/beta-server/<anilistId>/copy?ep=&lang=sub\|dub` | **disallowed** |
| own player | `GET /api/anime/playback-bootstrap/anilist/<anilistId>?ep=&lang=&core=0` then `/api/anime/settlar/session?selection=&provider=anipm&ep=&channel=` | **disallowed** |
| stream | `GET embed.settlar.io/api/embed/session?t=` (Referer = the player URL) | other host |

**robots.txt:** it disallows `/api/` for crawlers except a list (catalog, ani, …). The rows above marked disallowed are
the calls the site's own player makes to play one episode; there is no other way to get a stream. We call nothing
else there, only when someone opens a show or an episode, and at most 1 request per second per host. Show inventories are cached
for 10 minutes. A show costs 3 requests, an episode 5 (2 for Beta, 3 for Ani.pm).

## Servers

- **Beta** (`anipm-beta`, first): fMP4 HLS on `embed.settlar.io/backup/…`, 360p to 1080p, up to 14 audio tracks. Sub and dub are the same
  files with another default track, so the stream carries `audioLang` (`ja` / `en`, as the master's LANGUAGE says it).
  Which languages an episode has comes from the inventory (`episodeLangs`), with the site's own rule: sub =
  English subtitles + an audio that isn't English, dub = English audio.
- **Ani.pm** (`anipm`): TS HLS on `media.settlar.io`, `channel=sub` or `dub`, 1080p, sometimes 4K (Your Name). Intro/outro
  times come with it and are only given for this server: the two libraries are not cut the same. About half of the
  files are copies of megaplay's, stored on their own CDN: don't count them as independent of megaplay.
- **Ani.pm (hardsub)**: `channel=subhard` / `dubhard`, only when neither of the above plays.
- `getShow` lists only episodes these servers have; the API also lists ones that only other sites' servers have.
  A session that answers with another `provider` or another host is refused.

## Warnings

- Links last about 6 hours. `ipLocked` is set because we could not show that they are not bound to our IP.
- A foreign `Origin`/`Referer` gets 403; none, or embed.settlar.io's, gets 200.
- Subtitles are the VTT of each track. The own server also has styled ASS versions with fonts inside, left out because some
  are larger than the relay's 8 MiB limit (one is 14.6 MB) and HEAD doesn't tell the size.
- Some copied files start with a 182-byte first TS packet (6 bytes short); ffmpeg plays them.
- A Cloudflare challenge on the API, on impersonate too, ends the call with an error; nothing tries to get past it. It
  did not happen while building this.
- Adult titles: the API's `Hentai` genre is dropped from search.
