# WCO (wcostream.tv): recon notes (2026-11-30)

**In plain English:** WCO is an old, big site (thousands of anime with separate sub and dub, plus cartoons) that hosts its own videos. The website is easy: it only blocks clients without a browser
fingerprint. But the videos are locked two ways: popular titles (Your Name, One Piece 1) are "for Premium users" (account + payment, out of scope), and the free ones are only given to a browser that has passed
an anti-adblock check, enforced by the server. Getting past that would mean faking "ads are shown", so we stopped there and could not check a single segment.

Measured on tsss-server (Linux, home connection).

## Domains

`www.wcostream.tv` (m. = mobile), `www.wco.tv`, `www.wcoflix.tv` (`wcofun.net` redirects to it), `www.wcoforever.net` (`.tv` redirects), `www.wcoanimedub.tv`, `www.wcoanimesub.tv`: all **403 cf-challenge on plain, 200 on
impersonate**. Official status page: `www.wcostatus.com` (plain 200). `wcopremium.tv` = paid site, not touched.
`watchcartoononline.cc` (plain 200): the index lists it as a mirror, but the official status page warns of fake WCO sites and its home list is years old with no player iframe on the episode page we opened. Avoid.
4 tries over ~15 min: always 200 (impersonate).

## Endpoints (impersonate tier)

| what | request | notes |
|---|---|---|
| search | `POST /search`, form `catara=<q>&konuara=series` (`episodes` for episodes), Referer the site | `a[href^="/anime/"]` links, fuzzy |
| full lists | `/subbed-anime-list`, `/dubbed-anime-list`, `/movie-list`, `/ova-list`, `/cartoon-list` | one HTML page each |
| show | `/anime/<slug>?season=all&lang=sub\|dub` | all episodes in one page: `a.dark-episode-item[data-season="s2-0"][data-lang="sub\|dub"]` with `/<slug>-season-2-episode-4-english-subbed`; no paging. One Piece page = 960 kB |
| episode | `/<episode-slug>` | iframe `embed.wcostream.com/inc/embed/index.php?file=…&pid=…&h=…&t=…&embed=neptun\|ndisk` (signed, expires); sister domains and `m.` write the same iframe through a scrambled array |
| latest | `/last-50-recent-release` | linked on the home page, not opened |

- The scrambled array on sister domains: `["<base64>", …]`; each item: base64-decode, drop non-digits, minus the constant in the page's `forEach`, = one character code. Implemented and checked.
- **No AniList/MAL ids.** Slugs carry -2-2 suffixes, English or romaji names, seasons as "season-2"; movies are episodes without a show (in `/movie-list`).
- A wrong slug is a 404 page.

## Library

4,020 subbed shows and 2,382 dubbed shows (distinct `/anime/…?lang=` links on the two list pages), about 6,100 links on the movie page (1,368 "english-subbed", 798 "english-dubbed"; the rest mostly cartoons). One show has both.

| test show | sub | dub | state |
|---|---|---|---|
| One Piece | 1,171 slugs, up to 1180 | 1,159 slugs, up to 1161 | ep 1 sub **Premium**, ep 1180 sub free |
| Frieren | **none** | 28 | dub ep 1 free page, one of its two players Premium |
| Frieren S2 | 9 on the page (ep 1 not at the usual slug) | 10 | ep 4 sub free |
| Your Name | "Kimi no Na wa" **Premium** | **Premium** | |
| SPY x FAMILY Part 2 | numbered on (13-25) in the same show | yes | ep 13 sub free |
| airing: Magical Girl Raising Project Restart 9 | free | - | |

Of 11 episode pages checked: 3 Premium, 8 free.

Sub = hardsub, per the index and the file names (a SubsPlease 1080p release name is in the embed URL); not verified by looking at a frame. Newest files are named `1080p`; the index says old anime are low resolution.

## Video servers (all `embed.wcostream.com`, upstream `wco`, host)

| name | URL | state |
|---|---|---|
| default player (`embed=neptun` or `ndisk`) | `embed.wcostream.com/inc/embed/index.php` (nginx, no Cloudflare) | 200 = 10 s "Announcement" page, then `video-js-old.php` (desktop) / `video-js.php` (mobile) |
| second player on some episodes | `vhs.wcostream.com/?uuid=…` | "This Player Is For Premium Users" |

Flow of the default player, read from `/inc/embed/pre-init.js`: random nonce `n` → two ad-block tests (bait element, bait script) → `POST /ad-verify {nonce, status:"clear"|"blocked", id:pid}` → the player URL with `&n=<nonce>`.
**The server enforces it:** the player URL without a verified nonce answers 403 with the "Adblock users…" page (tried once, plain URL from the page's own fallback). Sending `status:"clear"` without showing the
ads would be a forged attestation, i.e. getting around the check: **not done**. Everything behind it (getvid API, `neptun`/`ndisk` CDN, qualities, segments, Referer, expiry, CORS) is **not verified**.
Hosts `neptun.wcostream.com` and `ndisk.wcostream.com` answer 403 on `/` (no challenge page); `t01.wcostream.com` (an older CDN name) does not answer.
Video CDN challenged: not by Cloudflare, but gated by the ad check.

Kind: **host** (own `*.wcostream.com` file servers, file names = release files they uploaded; old `.flv` names).

## Scores

| library | reliability | subtitles | dub | ease | novelty | overall |
|---|---|---|---|---|---|---|
| 7 | 5 | 2 | 8 | 1 | 6 | 2 |

**Recommendation: skip.** Premium lock on famous titles + anti-adblock attestation. Not a solver case either: the solver would have to run their ad checks. Dub is the only thing that would have been interesting.
