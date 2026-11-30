# Anime Silo: recon notes (2026-11-30)

**In plain English:** Anime Silo's firewall refuses us outright. Every page is Cloudflare's "Sorry, you have been blocked", not a challenge, on both fetch tiers.
There is nothing to solve, and its robots.txt also asks AI agents to stay away, so we stopped early. Nothing is known about its videos.

Measured on tsss-server (Linux, home connection).

| check | result |
|---|---|
| `animesilo.cc/`, `/sitemap.xml`, `www.animesilo.cc/` | 403 "Attention Required! / Sorry, you have been blocked" (Cloudflare WAF rule, no `cf-mitigated` header); our classifier says `cf-block` |
| tiers | plain and impersonate get the same block. 4 tries over 10 minutes (curl, plain, impersonate, plain) |
| `animesilo.cc/robots.txt` | 200 on both tiers: Cloudflare's managed file, disallows ClaudeBot/anthropic-ai and many other bots, `Allow: /` for the rest |
| certificate log | only `animesilo.cc` and `*.animesilo.cc`: no video host visible |

What triggers the block is unknown (it could be country, network or client). A Cloudflare *block* offers no challenge, so a solver most likely gets the same page (not tried). The index's note "Cloudflare challenge" is wrong.

Search, show and episode endpoints, ids, library, servers, sub/dub, qualities: **not verified**. Whether the **video CDN** is challenged: **unknown**.
Index claims only: self-hosted, English sub and dub, 1080p/720p, ads. Kind: unknown (claim: host).

## Scores

| library | reliability | subtitles | dub | ease | novelty | overall |
|---|---|---|---|---|---|---|
| unknown | 1 | unknown | unknown (claim: yes) | 1 | unknown | 1 |

**Recommendation: skip.** Look again only if someone can open it normally and sees that it has something of its own.
