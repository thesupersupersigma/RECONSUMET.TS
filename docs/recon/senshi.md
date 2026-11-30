# Senshi: recon notes (2026-11-30)

**In plain English:** Senshi (senshi.live in v1, later senshi.to) has no working domain today. The site's own servers are
unreachable behind Cloudflare, the old domain is parked, and the old video host no longer answers. Nothing to build.

| domain | result |
|---|---|
| `senshi.to` | **523** (Cloudflare: origin unreachable) on 6 tries over about 20 min, plain and impersonate. Same in the index check. It is the domain on theindex.moe and everythingmoe |
| `senshi.wtf` | 523, 3 tries. Listed next to `senshi.to` on everythingmoe, so an official alias |
| `senshi.live` | v1's domain: **parked** (a domain-parking "Redirecting…" page, server openresty, certificate chain that does not verify). Not the site any more |
| `api.senshi.live` | same untrusted certificate, not usable |
| `ninstream.com` | v1's video CDN: TLS connection closed (one try) |
| `senshi.cc`, `.pro`, `.se` | unrelated company / empty WordPress / parked. `senshi.me`, `.io`: timeouts |

Search engines were not usable without a challenge (DuckDuckGo answered 202), so a newer domain could exist that we did
not find. everythingmoe's Senshi page (about May 2026 reviews) names only `senshi.to` and `senshi.wtf`; its reviews
describe the site as slow and unreliable after a rework.

Not verified (v1 hints only): JSON API `POST /anime/filter`, `GET /episodes/<id>`, `GET /episode-embeds/<id>/<n>`, ids equal to
MAL ids, hard-subbed 1080p plus dub, segments disguised as `.jpg`, Referer-locked CDN. Kind: **unknown** live; v1 and
theindex call it self-hosted. If it returns it is worth a fresh look (own CDN, MAL ids, sub + dub).

## Scores

| library | reliability | subtitles | dub | ease | novelty | overall |
|---|---|---|---|---|---|---|
| 0 | 0 | 0 | 0 | 0 | 0 | 0 |

**Recommendation: skip** for now. Re-check `senshi.to` and `senshi.wtf` later.
