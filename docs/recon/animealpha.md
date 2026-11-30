# AnimeAlpha: recon notes (2026-11-30)

**In plain English:** AnimeAlpha (formerly AV1 EnCodes / av1please) is a small download-first site with AV1 encodes. Every page is behind an
Anubis proof-of-work check ("Making sure you're not a bot!"), on both fetch tiers, so nothing behind it could be looked at.

| check | result |
|---|---|
| `animealpha.cc/`, `/anime` | 307 → `/.within.website/?redir=…`, Anubis v1.28.2 challenge page (HTTP 200, so our classifier reads it as `ok`: match the title or the `.within.website` redirect) |
| tiers | plain and impersonate both get the challenge, 3 tries over 20 minutes (curl, plain, impersonate) |
| `av1please.com`, `av1encodes.com` | 301 → `animealpha.cc` |
| front | Cloudflare + nginx; the challenge is Anubis, not Cloudflare's |

Not solved, not bypassed. Search, show pages, episode lists, servers, IDs, subs, dub, library size and the video CDN: **not verified**.
Whether the **video CDN** is challenged too: **unknown** (no video URL is visible without passing the page).
The index says (claims only): self-hosted AV1 encodes, soft subs, small library, "preparation before every watch" (files are prepared on demand), download focus.
Kind: probably host, not verified. AV1 also needs AV1 decoding in the viewer's browser.

## Scores

library 2 (claim), reliability 3, subtitles 6 (claim), dub unknown, ease 2, novelty 4 → **overall 2**

**Recommendation: skip** (a solver-tier source at best; small library, on-demand preparation).
