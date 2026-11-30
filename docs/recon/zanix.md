# Zanix (formerly 4animo): recon notes (2026-11-30)

**In plain English:** a polished site with a very large library and sub + dub. Its own video storage ("ZanixCloud": servers VidPlay and
Z-Cloud) sits behind a Cloudflare challenge that we don't touch. What we can reach without a solver is its third server, NovusCloud,
which just relays streams from hosts we already have or know (the same encodes as Re:Anime's FlixCloud, and what looks like megaplay). So
for us it is a mirror today, but an unusually simple one: AniList ID in, playable sub/dub/ASS out, with open CORS.

## Domains

| domain | status |
|---|---|
| `zanix.tr` | main site, PHP, Cloudflare, no challenge |
| `4animo.xyz` | redirects to `zanix.tr` |
| `zangetsu.cc` | no answer (2 tries) |
| `zanixcloud.blog` | own video host. `/` 200, **`/e/…` = Cloudflare managed challenge, 403 on plain and impersonate** (3 tries) |
| `cloud.zanix.tr`, `flixera.co` | same "ZanixCloud" app on `/` (200), embeds not tried |
| `novuscloud.buzz` | relay player, Cloudflare, no challenge |

## Site endpoints (`plain`)

| what | request | notes |
|---|---|---|
| search | `GET /ajax/search?keyword=<q>` | no headers; `response[]`: `id, slug, title, alternativeTitle, type, year, duration, jname_native` |
| episodes | `GET /ajax/episodes?animeId=<id>` | needs `PHPSESSID` + `X-Page-Token: <AJAX_TOKEN from the watch page, /watch/<slug>?ep=1>` + `X-Requested-With`; 403 without. All episodes in one response (One Piece 1180) with **`ani:"21/1"`, `mal:"21/1"` (AniList/MAL id + episode)**, `sub`, `dub`, `zanix.video_id.{sub,dub}` |
| servers | `GET /ajax/server?episodeId=…&sub=…&dub=…&ani=…&mal=…&ep=…` | same headers; s-1 VidPlay, s-2 Z-Cloud, s-3 R-Cloud, s-4 T-Cloud |

One token worked for other shows' episode lists for at least 10 minutes. Entries map 1:1 to AniList (Frieren `154587/1`, S2 `182255/1`, Your Name `21519/1`, SPY Part 2
`142838/1`, each numbered from 1).

## Servers

| server | embed | upstream | kind | state |
|---|---|---|---|---|
| s-1 VidPlay | `zanixcloud.blog/e/<video_id>` | zanix | host | **challenged**; video CDN host unknown, so whether the CDN is challenged too is not verified |
| s-2 Z-Cloud | `zanixcloud.blog/e/<episodeId>/<sub\|dub>` | zanix | host | **challenged** |
| s-3 R-Cloud | `novuscloud.buzz/embed/hd-1/ani/<anilistId>/<ep>/<sub\|dub>` | flixcloud (Re:Anime) | mirror | works |
| (unlisted) | `novuscloud.buzz/embed/hd-2/ani/…` | megaplay (inferred) | mirror | works |
| s-4 T-Cloud | `novuscloud.buzz/embed/ani/<anilistId>/<ep>/hsub` | allanime (the page calls it "mkissa") | mirror | 404 "Stream not found" in 2 of 2 tries |

Upstream evidence: HD-1 masters have the audio groups `NAME="Native" LANGUAGE="jpn"` / `eng`, "English (AI)" SRT tracks, WebP-typed AES-128 segments and the ladder of
FlixCloud. HD-2 is a single 1080p, 25 fps master with an I-frame playlist (megaplay's packager layout). The true hosts are encrypted inside the `t=` tokens, so both
are inferred, not seen.

### How to get a NovusCloud stream (no session, no zanix.tr needed)

1. `GET https://novuscloud.buzz/embed/<hd-1|hd-2>/ani/<anilistId>/<ep>/<sub|dub>` (no Referer needed). Take `var sourcesUrl = '/stream/getSources?t=…'` from the HTML.
2. `GET` that → `{sources:[{file:"/p?t=…",type:"hls"}], tracks:[{file:"/p/track.ass?t=…"|".srt", label, kind, format, default, fonts?}], intro, outro, server}`.
3. Everything (master, variants, audio, key, segments, subtitles) is a `/p?t=…` URL on `novuscloud.buzz`. The variant and audio playlists are AES-128 with an explicit IV (HD-1);
   HD-2 is clear MPEG-TS. No prefix bytes.

Each step answered 404/HTML errors for a short while when about 16 requests came within 20 s; fine at one request per 2 s.

## Verified segments

| stream | result |
|---|---|
| HD-1 Frieren ep 1 sub, 1080p | `image/webp` type, AES-128 decrypt with key+IV → TS at byte 0, h264 1920x1080 (audio in its own group) |
| HD-2 Frieren ep 1 sub | `video/mp2t`, TS at byte 0, h264 1080p + aac |
| HD-2 Frieren ep 1 dub | TS at byte 0, h264 1080p + aac (language not tagged) |
| HD-1 dub master | audio group `eng` "English" |

HD-1 answered for Frieren S2, Your Name, SPY Part 2, One Piece 1 and 1180, and the airing 209219 ep 1 and 9; Frieren S2 dub too. Qualities 1080p/720p/480p/360p depending on the show.
Subtitles **soft**: ASS (English full, signs) + SRT, up to 10 languages. Intro/outro included.

| request | bare | ours | Referer | CORS |
|---|---|---|---|---|
| master, segment, subtitle (`/p?t=…`) | 200 | 200 | 200 | `*` |

Same on plain and impersonate. Tokens still worked after 10 minutes; real expiry and IP lock not verified. All video bytes go through their
server, so it's as fast as they are.

## Library, ads, stability

`/az-list` has 198 pages; page 120 has about 50 entries besides the sidebar, so roughly 9,000-10,000 entries (estimate) (including specials, PVs, adult-flagged titles, so a filter is needed).
Pages carry a push/pop-under script (`profiton-zone`) on both site and player; the player blocks devtools. No effect on us. JSON endpoints stable over 3 rounds in 20 minutes.

## Scores (reachable part only)

| library | reliability | subtitles | dub | ease | novelty | overall |
|---|---|---|---|---|---|---|
| 9 | 5 | 8 | 8 | 8 | 2 | 5 |

**Recommendation: solver.** The novel part (own ZanixCloud storage) needs a solver. If a spare is wanted before that, NovusCloud HD-1/HD-2 is a build-mirror
that adds only a second route to flixcloud and megaplay streams, with open CORS and no FlixCloud crypto.
