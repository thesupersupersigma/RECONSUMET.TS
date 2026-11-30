# Anime-Dunya: recon notes (2026-11-30)

**In plain English:** Anime-Dunya answers our connection with its own "Access Blocked: Sorry, this service is not available in your country" page.
It is a country block, not a challenge, so neither impersonation nor a solver helps, and we don't route around it. Nothing behind it could be looked at.
The index also says the free tier stops at 480p and that new episodes and higher qualities need an account, so it would be a weak source anyway.

Measured on tsss-server (Linux, home connection, US).

## Protection and tier

| request | plain | impersonate |
|---|---|---|
| `anime-dunya.com/` | 403, custom "Access Blocked" page (Cloudflare edge, no `cf-mitigated`); our classifier says `forbidden` | same |
| `/robots.txt`, `/sitemap.xml` | 403 `forbidden` | same |
| `www.anime-dunya.com/` | 403 `cf-challenge` | 200, but it is an unrelated company's WordPress login page: not the site, looks like a DNS/Cloudflare mix-up. Never use `www.` |
| `cdn.anime-dunya.com/misc/logo_inverted.svg` (linked by the block page) | 200 | 200 |
| `cdn.anime-dunya.com/` | 403, `cf-mitigated: challenge` (curl) | not tried |

3 tries over 10 minutes (curl, then both tiers twice), always the country page. The index's note "Cloudflare challenge" is wrong for the apex domain.
Blocked countries according to everythingmoe: US, DE, UK, CA, AU, BR, JP (claim). That also makes the source useless for self-hosters in those countries.

## Video

Unknown. Whether the **video CDN** is blocked or challenged: **unknown**. `cdn.anime-dunya.com` hands a static image to the blocked country, but its root is challenged and
no video URL is visible to us, so this says nothing about playlists or segments. Search, show and episode endpoints, ids, library, servers, qualities: **not verified**.

Index claims only: self-hosted, reliable server, soft subs in about ten languages (eng, tur, ara, rus, spa, por, ind, vie, …), medium-small library, 480p without an account, MAL list sync.

Kind: unknown (claim: host).

## Scores

| library | reliability | subtitles | dub | ease | novelty | overall |
|---|---|---|---|---|---|---|
| 4 (claim) | 1 (blocked here) | 7 (claim) | unknown | 1 | 5 (claim) | 1 |

**Recommendation: skip.** Country-blocked, and 480p at most without a login.
