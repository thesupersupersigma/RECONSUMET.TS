# 2Dhive: recon notes (2026-11-30)

**In plain English:** 2Dhive is a clean catalog site (MAL ids everywhere, no login) whose own player, **BabaStream**, is gated by a
CAPTCHA: the resolve call answers "verify" until the visitor solves a "Cap" proof-of-work challenge. We stopped there, so its own videos are
unreachable for us today. The other two servers are MegaPlay (a shared upstream other sites already give us) and "Wavy", a proxy over a
FileMoon-style host whose playlist URL is not tied to the episode: the server remembers the last page you opened, so two
viewers behind one relay would get each other's show. Not buildable safely.

## Domains

`2dhive.com` (everythingmoe #34), Cloudflare, no challenge on the website. Player hosts: `babastream.top`, `wavy.babastream.top`. Footer partner link: `animealpha.cc`.
Popunder ads (PopAds / ExoClick / aclib) on every page. Referred traffic from 2dhive.com skips BabaStream's own ad script.

## Site (tier `plain`)

| what | request | notes |
|---|---|---|
| search | `GET /api/search?q=<q>` | `results[]`: `id` (**MAL id**), `title`, `type`, `episodes`, `status`, `year`; the AniList id is in the cover URL (`bx154587-…`) |
| show | `GET /anime?anime=<malId>` | HTML; `numberOfEpisodes` in JSON-LD |
| episode count | `GET /api/anime/episodes?id=<malId>` | `{"episodes":1180}` |
| episode page | `GET /episode?anime=<malId>&ep_num=<n>` | Astro island `EpisodePlayer`, three fixed iframe URLs (below) |

Library: the catalog is AniList/MAL metadata (genre counts up to 6,886 in one genre, ~1,633 tagged hentai: adult material is a minority section), which
says nothing about what actually plays. No stream availability flag anywhere.

## Servers

| server | URL | upstream | state |
|---|---|---|---|
| BabaStream (default) | `https://babastream.top/embed/<mal>/<ep>/<sub\|dub>` | `babastream` (own) | **CAPTCHA-gated** |
| Megaplay | `https://megaplay.buzz/stream/mal/<mal>/<ep>/<sub\|dub>` | `megaplay` | plain embed, duplicate |
| Wavy | `https://wavy.babastream.top/<mal>/<ep>/<sub\|dub>` | `filemoon` (sprintcdn) | works, unsafe |

### BabaStream

Embed page (plain, 200) holds `var CFG = {mal, ep, sub, sid, pk, cap, guard…}`. `POST /api/resolve` with `{s: sid, d: base64(iv12 ‖ AES-256-GCM(pk, {"ts":ms}))}`;
the reply `d` decrypts the same way. We made that call for 6 shows without a CAPTCHA token: always `{"t":"error","m":"verify"}`. The page then
solves a Cap proof-of-work at `hostinger.babastream.top/…` and posts the token to `/api/cap-verify`. **Not attempted** (rule: no CAPTCHA solving).
The embed also refuses to run outside an iframe and redirects to an ad when it thinks devtools are open (client side only).

What the player code shows behind it: `t: "direct"` (an MP4 on `*.fbcdn.net` (Meta AI uploads) or Alibaba OSS, "served straight from the CDN, never proxied"), `"hls"` (with `tracks[]`) or `"iframe"`. Soft subs for the MP4s are hidden
inside the file: `free` boxes near the end, magic `SRTHIDE1` (box size u32 + "free" + magic; version byte 3 at +8, flags at +9 with bit 1 = default track, name length u16 at +18, name at +20, then SRT text), read with Range requests.
Whether the video CDN itself is challenged: **unknown** (no URL obtained). Everything in this paragraph is from reading code, not verified.

### Wavy

Page 200 with the right title, or 404 "Not Available" (Frieren S2 and Overgeared ep 10 are missing). The player always loads `/stream.m3u8`: no id, no cookie (none is set), no Referer needed. It answers for
whatever page was last opened: a different TLS client on our IP, without cookies, got the same show. After a 404 page it still serves
the previous show (seen: One Piece after the Frieren S2 page), and once it served a file that matched none of the pages we had opened. So the state is keyed by client IP at best. A relay that serves
several people could hand out the wrong show and could not tell.
Chain: `/stream.m3u8` → `/v/<base64url of the sprintcdn media playlist>` → `/s/<base64url of the segment>`; origin `edgeN-<city>-sprintcdn.{r66nv9ed,owphbf24}.com/hls2/…` (FileMoon/Byse CDN, sequential recent file ids; who owns the account is not verified).
720p, hardsub (no tracks). Segments: MPEG-TS from byte 0, h264 1280x720 + aac (One Piece 1 and Death Note 1 downloaded). Dub: page and master answered for Frieren 1 dub, segment not downloaded.
Once the cached Frieren 1 playlist had expired at the origin and the proxy returned the origin's 404 HTML turned into fake segment URLs with status 200.
Probe on `/v/…`: 200 for bare, ours and source, CORS `*`, plain and impersonate alike. Not IP-locked to us (the proxy fetches it).

| test show | Wavy page | BabaStream |
|---|---|---|
| One Piece 1, 1180 | 200 | CAPTCHA (1; 1180 not tried) |
| Frieren 1 (sub, dub), 2, 3, 10 | 200 | CAPTCHA (1) |
| Frieren S2 1 | 404 | CAPTCHA |
| Your Name | 200 | CAPTCHA |
| SPY x FAMILY Part 2 1 | 200 | CAPTCHA |
| Overgeared 10 (airing, home page) | 404 | CAPTCHA |

## Kind: mixed

BabaStream looks self-uploaded (Meta/Alibaba files, own sub container): host, not verified from a segment. Megaplay: mirror. Wavy: proxy over a shared file host.

## Stability

Site and API 200 on every try across the hour. Wavy pages take 2.5 to 8 s.

## Scores

| library | reliability | subtitles | dub | ease of building | novelty | overall |
|---|---|---|---|---|---|---|
| 5 | 3 | 4 | 4 | 2 | 6 | **3** |

**Recommendation: solver** (for BabaStream only, and the gate is a Cap proof-of-work CAPTCHA, not Cloudflare, so the Cloudflare solver would not
cover it without extra work and a decision by the user). Without that: skip.
