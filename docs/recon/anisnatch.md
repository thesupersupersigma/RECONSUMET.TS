# AniSnatch: recon notes (2026-11-30)

**In plain English:** AniSnatch is a big aggregator with its own "SnatchCDN" copy of AnimePahe's videos. Its API talks in a homemade scrambled format, which we
decoded, so search, episodes and the server list (with MAL and AniList ids) all work with plain requests. But every video on the site sits behind its own
"Checking your browser" page that fingerprints the visitor, so SnatchCDN and the other players cannot be reached without getting around a challenge, and we did not
try. The **download subdomain is not gated**, and gives per-episode file-host links by MAL id; of those, mp4upload plays (1080p hardsub + dub) **when the file still exists: on most finished shows we sampled it is deleted**.

Measured on tsss-server (Linux, home connection).

## Domains

`anisnatch.to`, `anisnatch.ru`, `anisnatch.cz` (full site, 200), `anisnatch.top` -> 301 `anisnatch.cz`, `anisnatch.site` (link hub, also lists `anisnatch.lol`, not opened),
`dl.anisnatch.ru` (downloads). Cloudflare, no Cloudflare challenge. All pages: `plain` tier. Three tries over about 30 min: all 200.

## API (plain tier)

`POST https://anisnatch.to/api/<name>/<unix time>`, `Content-Type: application/json`. Reimplemented and working:

- Page vars from `/home`: `meta[name=token]` (T), `version` (V, `1.4.8`), `serverTime` (S), `configToken` (base64). Keep the session cookie.
  `config = JSON(base64decode(configToken) XOR (T + V + S))` -> `{key, mark}`: `key` = 62-character alphabet (shuffled), `mark` = 8 marker bytes.
- `rot(s, n)`: n rounds; each round replaces every character that is in `key` by the one 5 places further (wrap around; others unchanged) and then **reverses the
  string**.
- `enc(x) = rot( rot(hex(base64(utf8 x)), a) + "strSMCconvert" + a , b)`, `a`, `b` random 1-10.
- Request body: cut `enc(JSON args)` into 25-character pieces, shuffle them: `{data: pieces, key: their original indexes, token: enc(String(now+500)),
  authenticator: String(sum of char codes of token)}`.
- Response: bytes after the first occurrence of `mark`, XOR with the `authenticator` string, gunzip, JSON.

| call | args | reply |
|---|---|---|
| `init` | `{token:""}` | `token` = snatchToken (used below), `proxys` s1-s5.megaup.store (relay hosts, 403 Cloudflare block on their root) |
| `quickSearch` / `search` | `{keyword}` / `{keyword,page}` | `id` = **MAL id**, `al` = **AniList id** (null for some), titles, `dub`, `lastep`; 50 per page |
| `filter` | `{query:"?streamable=1",page}` | `total` = **11,719** (library size) |
| `loadEPs` | `{id,token}` | all episodes in one reply (One Piece 1180), `sub`, `dub`, `filler`, titles |
| `loadSVs` | `{id,ep,token}` | `server:{sub:[],"soft-sub":[],dub:[]}` of `{title, server (upstream-label), source}` |

Player = `GET /video/<source>-<proxy ids>-<lang>`. `source` carries other sites' ids in clear: `ok/<ok.ru id>`, `yt-mp4/<AllAnime show id>-<ep>-<sub|dub>-hit`, `megaplay/<MegaPlay id>-<sub|dub>`, `aniara/<anify id>`
(recheck: the ok.ru video of Mob Psycho 100 ep 5 is blocked for copyright).

## Servers listed by `loadSVs` (names only: playback not reachable)

| title | label / upstream | group |
|---|---|---|
| SnatchCDN, Pika | own / own backup (AnimePahe reuploads per everythingmoe: not verified) | sub, dub |
| Vidwish, Megaplay, MyCloud | `anikoto-vidwish`, `anikoto-megaplay`: megaplay | soft-sub, dub |
| BCDN | `anikoto-bcdn`: vidcloud (see animex.md) | soft-sub, dub |
| AniYT, OkCDN, AllAnime, Ani4 | allanime | sub, dub |
| Vidplay | `aniwaves.ru` (echovideo) | sub, dub |
| AniBD | `anibd` | soft-sub |
| Onsen | `animeonsen` | soft-sub |
| AniAra | `anify` | sub |
| FlixCloud | `reanime` (we have it) | soft-sub, dub |
| Swift | Hindi dub | dub |

All test shows (One Piece 1/1150/1180, Frieren, Frieren S2, Your Name, SPY x FAMILY Part 2) have SnatchCDN sub, and dub except One Piece 1180 (undubbed).

## Protection: the player page

`GET /video/snatch/…` and `/video/pika/…` (both tried, with and without the proxy/lang suffix) answer 200 with "Checking your browser": `assets/script/session.js` plus an inline script that collects
`navigator.webdriver`, screen/viewport, timezone, languages and a client nonce and posts a verification. That is a browser challenge, so we stopped there (no solver,
no reimplementation). Whether SnatchCDN's CDN itself is challenged: **not verified**.

## Downloads: `https://dl.anisnatch.ru/anime/<malId>/<ep>` (plain HTML, no session, no challenge)

Two sections, "Subtitled Releases" and "Dubbed Audio Releases", each a list of links:

| link | host | state |
|---|---|---|
| `/mp4/<id>` | **mp4upload** (`https://www.mp4upload.com/embed-<id>.html`), AllAnime's uploads | **works, plain**, verified sub + dub, but see "dead links" below; that AllAnime uploaded them: not verified |
| `/pahe/<code>` -> 302 `https://pahe.win/<code>` -> page with `https://kwik.cx/f/<id>` | AnimePahe files (release group, resolution, size, "eng" in the label) | `pahe.win` 200 plain (link is in the HTML); **kwik.cx 403 Cloudflare challenge on plain and impersonate** |
| `https://bysekoze.com/d/<id>` | Filemoon | not tested |
| `https://streamwish.to/<id>`, `https://watchanime.uns.bio/#<id>` | Streamwish, Uns | not tested |
| `streamsb.net`, `streamlare.com` | dead services (old links) | not tested |
| `https://flixcloud.cc/d/<id>` | Re:Anime | have it |
| `argon.razorshell.space/downlead/<id>` | Hindi | out of scope |
| `anidl.org/out/<id>` | AniDL files | not tested |

**mp4upload:** `GET /embed-<id>.html` (Referer mp4upload); the page has `src: "https://aN.mp4upload.com:183/d/<hash>/video.mp4"` in clear text, no unpacking.

| request | bare | ours | Referer `https://www.mp4upload.com/` | CORS |
|---|---|---|---|---|
| video (range) | 403 | 403 | 206 | none |

Frieren 1 sub: 334 MB, 1080p24 H.264 + AAC `jpn`; frames show burned-in English subtitles (**hardsub**). Dub (other id): 1080p, AAC `eng`. Link expiry and IP binding: not verified.

**Dead links (recheck):** the download page keeps listing deleted files; `embed-<id>.html` then is the 16-byte text `File was deleted` (status 200). Of 10 other shows: both files deleted on
Mob Psycho 100 ep 5, Dandadan 2, Steins;Gate 1, Cowboy Bebop 5, FMA Brotherhood 20, Naruto 100; no mp4upload link on Attack on Titan 10; only the dub alive on Apothecary S2 3; only one
link (sub, alive) on Bocchi 5; both alive on Vinland Saga 3. So a sub on **2 of 10**, against 100 % on the Frieren/One Piece style test shows: coverage is far below the 11,719 library.

| show | mp4upload sub | dub |
|---|---|---|
| One Piece 1, 1150 | yes | yes |
| One Piece 1180 | yes | (not dubbed) |
| Frieren, Frieren S2, SPY x FAMILY Part 2 | yes | yes |
| Your Name | **no** | **no** |

## Ads

Pop-unders (acscdn, several rotating ad hosts) on the site and on `dl.`; the download page itself warns about third-party redirects. Not relevant to the API.

## Kind

`mirror` (changed by the recheck from `mixed`): everything reachable is third-party file hosts (mp4upload). The site's own text says it scrapes or uses "public services" of AnimePahe, MKissa, KotoPlay,
Guts, Anify, AnimeOnsen, AnimeGG. Whether SnatchCDN is a host of its own is not verified (challenge page).

## Scores (0-10)

| library | reliability | subtitles | dub | ease | novelty | overall |
|---|---|---|---|---|---|---|
| 3 | 2 | 3 | 4 | 4 | 3 | **2.5** |

**Recommendation after the recheck: skip** (the mp4upload links are mostly dead; what is left is hardsub). First version said build-mirror (low priority): One GET to `dl.anisnatch.ru` by MAL id gives a 1080p hardsub and a dub mp4upload id: worth having only if AllAnime itself
stays unusable without a solver. SnatchCDN would need the `solver` route, and its scheme was not examined past the challenge page.

## Independent recheck (2026-11-30)

The scrambled API was written again from the description above and worked first time (`init`, `quickSearch`, `loadEPs`, `loadSVs`). **Vinland Saga ep 3** (MAL 37521): mp4upload sub and dub, 8 s cut
each, 1080p H.264 + AAC `jpn` / `eng`, burned-in English subs in the sub; Referer gate as in the table. `pahe.win` 200, `kwik.cx` Cloudflare challenge on plain and impersonate (confirmed).
