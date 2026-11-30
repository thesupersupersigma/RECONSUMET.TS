# Sudatchi: recon notes (2026-11-30)

**In plain English:** Sudatchi is down, not protected. The 403 is Cloudflare's error 1014 "CNAME Cross-User Banned": its domain points at
a site in another Cloudflare account that no longer allows it. No visitor can open it, so there is nothing to build.

## What we checked

| try | result |
|---|---|
| `https://sudatchi.com/` (plain, 5 tries over ~25 minutes) | 403, Cloudflare error page 1014 |
| `https://sudatchi.com/` (impersonate, 3 header sets) | 403 |
| `https://www.sudatchi.com/` | 403 |
| `api.`, `beta.sudatchi.com`, `sudatchi.to` | do not resolve (guessed names) |

The name servers are still Cloudflare's, so the domain is registered and may come back if the owner fixes the DNS entry. There is no challenge or CAPTCHA on
the page; a solver would not help. Search, show pages, servers, video CDN: not reachable, not verified. The index describes it as 720p/1080p soft subs (8 languages) with English and Chinese dub: not verified.

## Kind: unknown (dead)

## Scores

| library | reliability | subtitles | dub | ease | novelty |
|---|---|---|---|---|---|
| 0 | 0 | 0 | 0 | 0 | 0 |

**Recommendation: skip.** Look again in a few months.
