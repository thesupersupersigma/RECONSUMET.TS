# Mgread: recon notes (2026-11-30)

**In plain English:** Mgread is a manga site that also has an anime section. Every page on it is behind Cloudflare, so search, shows and episodes could not be read.
But its **video server is not**: it is a Bunny Stream account on the site's own subdomain, without a challenge, open CORS, and it only checks the Referer.
So a solver would be needed for the page that names the video, and not for playback.

Measured on tsss-server (Linux, home connection).

## Protection and tier (website)

| request | plain | impersonate |
|---|---|---|
| `mgread.io/`, `/genre/anime/`, `/sitemap.xml`, `/sitemap_index.xml` | 403 "Attention Required!" (`cf-block`) | 403 "Just a moment…" (`cf-challenge`) |
| `mgread.io/robots.txt` | 200 (WordPress defaults, names `/sitemap.xml`) | 403 `cf-challenge` |
| `mg.mgread.io/` | 403 "Attention Required!" (curl) | not tried |
| `www.mgread.io` | does not resolve | |

3 rounds over 10 minutes, same answers each time. A browser-like fingerprint turns the block into a managed challenge, so the **solver** tier is the lowest that could work (not tried).

WordPress (robots.txt). The everythingmoe link is `/genre/anime/`. Search, show page, episode list, AniList/MAL ids, library size, sub/dub: **not verified**. All test shows: **not verified**.

## Video CDN (not challenged)

Host names come from public certificate logs and DNS; no video page was read, so which host serves which show is **not verified**.

| host | what it is | no Referer | `Referer: https://mgread.io/` | other site's Referer | CORS |
|---|---|---|---|---|---|
| `mg-anime.mgread.io` | CNAME to `vz-4b95ba57-304.b-cdn.net` (a **Bunny Stream** library) | 403 | **404** for a made-up id, so the Referer check passes | 403 | `*` |
| `ht-anime.mgread.io` | CNAME to `vz-1b5181fc-cf4.b-cdn.net` (second Bunny Stream library) | 403 | 403 (another Referer is expected, or the library is not for this site) | 403 | `*` |
| `cdn.mgread.io` | own nginx box, probably images | 403 on `/` | not tried | not tried | none seen |
| `as.`, `hx.`, `ht.`, `hrxx.`, `vixx.`, `like.` | in old certificates, no DNS today | | | | |

Tested with `GET /00000000-0000-0000-0000-000000000000/playlist.m3u8` (Bunny's URL layout), curl, two rounds 7 minutes apart with the same result. No Cloudflare in front, no cookie, no fingerprint check.

What an engineer should expect, from how Bunny Stream works (**not verified here**, we have no real id):

- master `https://mg-anime.mgread.io/<video guid>/playlist.m3u8`, variants `<height>p/video.m3u8`, plain `.ts` segments, MP4 fallback `play_<height>p.mp4` if enabled.
- The guid is random (UUID) and only the site's page names it: it can't be guessed from an AniList id.
- Whether the library also uses Bunny token authentication (expiring or IP-bound URLs): unknown. The 404 without any token suggests that it doesn't.
- The Referer check means no direct playback from our site: a relay adds `Referer: https://mgread.io/`.

No segment was downloaded: there is no real video id to ask for. `probe.ts` was therefore not run; the table above is its curl equivalent on a missing file.

## Kind

**host**, medium confidence: the video subdomain is the site's own and points at a Bunny Stream library, which matches the index's "Self-host, Hard-sub, reliable stream server". Not proven by a real episode.

## Other notes

- The index calls it "part of LikeManga". The sister sites were not checked.
- `ht-anime` might be a separate adult library. How much adult content the site carries is **not verified**: check that first if anyone opens it.

## Scores

| library | reliability | subtitles | dub | ease | novelty | overall |
|---|---|---|---|---|---|---|
| 4 (claim: medium-small) | 5 (CDN good, site challenged) | 2 (claim: hardsub) | unknown | 3 | 6 | 3 |

**Recommendation: solver**, low priority. First step there: one anime episode page, read the Bunny guid, then check for adult content and whether the URL is tokenized. It pays off only if library and adult-content checks pass,
because it's hardsub. One solved page per episode is enough; playback itself never needs the solver.
