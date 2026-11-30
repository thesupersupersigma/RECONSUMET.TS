# Anikuro (anikuro.to): recon notes (2026-11-30)

**In plain English:** the site answers only to callers that already hold an authorization token, even for the front page, and robots.txt asks AI crawlers to stay out. We did not go further.

Measured on tsss-server (Linux, home connection), light check. Nothing behind the front page was reachable or requested.

| check | result |
|---|---|
| home page | 401 with `www-authenticate: Bearer` and a 77-byte JSON error, "The required authorization heads were not present in the request" (index check + 1 try). Not a Cloudflare challenge |
| robots.txt | names ClaudeBot and other AI crawlers with `Disallow: /` (Cloudflare managed list, `ai-train=no`) |
| upstreams | not verified |
| Frieren (154587), One Piece (21) | not verified |

**Recommendation: skip** (needs authorization, robots.txt disallows us).
