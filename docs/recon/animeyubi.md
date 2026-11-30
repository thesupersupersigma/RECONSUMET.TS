# Animeyubi: recon notes (2026-11-30)

**In plain English:** Animeyubi is a scraper site whose main library, "Pahe", is a copy of AnimePahe's episode list (6,495 shows) in an open JSON API: look a show up
by AniList id, get its episodes, get the kwik player links. AnimePahe itself is behind a Cloudflare challenge; this list is not, needs no Referer and no key, and it
shows the real episode numbers. With it we played AnimePahe's files (sub and dub, hardsub) on the plain tier. Its other sources are ones we already have.

**For the user to decide:** its robots.txt names no AI crawler, but has `disallow: /api/` for everyone (the API is what its own page calls).
Same question for any mirror of this kind; about 80 API requests were made here at 1/s.

Measured on tsss-server. Domain: `animeyubi.com` (Cloudflare, no challenge). Image URLs in the API mention an older `.ru` name: not visited.

## Endpoints (`https://animeyubi.com/api/v4`, all plain GET)

| what | request | notes |
|---|---|---|
| **AniList id → show** | `/pahe/anime/?anilist=154587,21,…` | `{count, next, results[]}`: `id` (our show id), `title`, `anilist_id` (string), `latest_episode {title, id}`. 15 per page (`&page=2`). **Only the first 50 ids are used, the rest are dropped without an error** (checked) |
| search | `/pahe/anime/?title=<q>` | same objects. `?search=` is ignored and returns the newest shows |
| show + episodes | `/pahe/anime/<id>/` | `sources[]` (ANILIST, MAL, ANIDB, KITSU, ANN ids), `title`, `jp_title`, `synonyms`, `episodes[] {id, title = number, created_at}`, all in one reply (One Piece 1180, 77 kB) |
| **videos** | `/pahe/episodes/<episode id>/` | `videos[] {title, id, video_type: "hls"\|"mp4", url, errors}`. Use `hls`: `url` = `https://kwik.cx/e/<id>`. `mp4` = `kwik.cx/f/` or `pahe.win` download pages (challenged on kwik, see animepahe.md): ignore. The reply repeats the whole show (One Piece 78 kB) |
| its own relays | `/video-proxies/?source=pahe`, then `/pahe/videos/<video id>/proxy_download/?v=<version>` → 302 to `proxy-x10.animeyubi.com/m3u8-proxy?…` | works (playlist 200), but is their bandwidth: not needed, do not use |
| other sources | `/{anikoto,hianime,anizone,animehub}/?q=`, `/<s>/anime/?anime=<slug>`, `/<s>/episode/?anime=<slug>&episode=<n>` | JSON, no AniList id on them |

Video title = `<group> · <quality> [BD] [eng]` (`SEV · 1080p BD eng`, also `Eng`): ends in `eng` (any case) = English dub, otherwise Japanese.
`errors: 1` links (One Piece 1, Cowboy Bebop, Mushishi) played fine; the site itself hides a video at 3 or more.
Ask for JSON explicitly (`Accept: application/json`): with a browser's `Accept` (impersonate tier) the API answers an HTML page of the same data. Plain is enough.

**Never call** `POST …/rescrape/`: it makes their server scrape AnimePahe. `rescrape-status` is not needed either.

## Episode numbers

One row list per AniList entry, but numbers continue from the prequel, as on AnimePahe: SPY x FAMILY Part 2 = 13-25, Frieren S2 = 29-38, Jujutsu Kaisen S2 = 25-47, Blue Box S2 = 26-33,
Gintama Shirogane = 342-353; Shippuuden restarts at 1. Since the whole list is visible: **offset = first row's number - 1** for a sequel (check it against the prequels' total, in case
first rows are missing). One-episode specials are numbered on too, and not always from the prequel total (recheck: Steins;Gate OVA 10863 = one row "25", special 21624 = one row "23"):
if the list has one row and AniList has one episode, take it whatever its number. This removes the numbering trap described in [animepahe.md](animepahe.md). The kwik page `<title>` confirms number, dub and resolution.

## Servers

| name | upstream | status |
|---|---|---|
| **Pahe** | **`kwik`** (AnimePahe) | works, below |
| AnimeKoto | `megaplay` (VidPlay, `0arx3.crystaldrift.world`, Referer `vidtube.site`) | have it |
| HiAni | `zoko` (`hls.dramahot.top`), the MegaPlay files | have it |
| AnimeZone | `anizone` (`seiryuu.vid-cdn.xyz`, ASS) | have it |
| AniHub | 123animehub.cc for the list; the Frieren videos carry `megaplay` subtitles | have it |
| Muse Asia, Muse PH, Ani-One | official YouTube channels | out of scope |

### kwik: verified

Extractor exactly as in [animepahe.md](animepahe.md) (kwik page with `Referer: https://kwik.cx/`, unpack the packed text, `uwu.m3u8`, AES-128, IV = media sequence, TS from byte 0). Checked again: without a
Referer kwik answers a Cloudflare **block** page ("Attention Required", no `cf-mitigated`), not a challenge.

First segment downloaded, decrypted, ffprobed (h264 + aac, TS offset 0 in all 11):

| show | episode | result |
|---|---|---|
| Frieren 154587 | 1 sub, 1 dub | 1920x1080, 1561 s |
| One Piece 21 | 1 sub, 1180 sub | 1920x1080, 1500 s / 1416 s |
| SPY x FAMILY Part 2 142838 | 13 (= first) dub | 1920x1080, 1452 s, file name says 13 and Eng_Dub |
| Your Name 21519 | dub | 1920x1080, 6396 s |
| Cowboy Bebop 1 | 1 dub | 1448x1080 |
| Shippuuden 1735 | 221 sub | 1920x1080, file name 221 |
| Mushishi 457 | 26 sub | 1920x1080 |
| airing 208025, 209219 | 9 sub | 1920x1080, 723 s / 1420 s |

Qualities usually 360/720/1080p as separate playlists, but old shows differ (recheck: Trigun only 544p DVD, Legend of the Galactic Heroes 88 only 720p): parse the number, do not expect a fixed set. Hardsub only. Playback: relay needed (`Referer: https://kwik.cx/`). API CORS: none for other origins (server-side only).

**Recheck (other shows, plain Node fetch, same algorithm):** Steins;Gate 9253 ep 5 sub and dub (different audio), Toradora 4224 ep 25 dub (all 1920x1080), Trigun 6 ep 3 dub (720x544),
Legend of the Galactic Heroes 820 ep 88 sub (960x720): all h264 + aac, TS from byte 0, kwik page title matches show, number and dub. With `Referer: https://animeyubi.com/` kwik
answers the same 403 block page as without one: only kwik's own Referer works.

## Coverage, stability

| | |
|---|---|
| library | 6,495 shows (`count`) |
| sample of 55 AniList ids (1990s to this season) | 54 found, only 1065 missing (also missing through the Animotvslash map; AnimePahe itself is challenged, not checkable). Recheck, 50 other ids: 48 found, missing 290 and 1564 |
| dub | Frieren 1 and 28, Frieren S2, SPY, Your Name, Bebop have it; not One Piece 1 and 1180, Mushishi 26, or the two airing shows |
| caveats | Hunter x Hunter 1999 has 62 rows; Mushishi and One Piece 1 have no 360p |
| freshness | episodes of 2026-11-30 13:06 UTC and the 29th were listed the same day |
| stability | 3 rounds over about 15 min, no error, 0.5-0.6 s, no rate limit at 1/s |

Better than the Animotvslash map: no Referer gate, no live title search (an id lookup), whole episode list, dub visible before asking, real numbers.
The risk is the same: it depends on a third site that depends on AnimePahe.

## Recommendation: **build-mirror** (the list for the `kwik` upstream)

Show id = pahe `id`, episode id = pahe episode id, server = `kwik` extractor. If it dies, the Animotvslash map is the fallback (pending the user's decision there).
Scores: library 8, reliability 7, subtitles 2, dub 7, ease 9, novelty 8. **Overall 7.**

Not verified: IP lock from a second address, how long a kwik link in the list stays valid, whether a dub added later shows up by itself.
