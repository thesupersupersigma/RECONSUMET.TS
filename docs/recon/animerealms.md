# Anime Realms (animerealms.org): recon notes (2026-11-30)

**In plain English:** gone. The domain is parked: it serves an advertising redirect page (ParkLogic), not a streaming site.

Measured on tsss-server (Linux, home connection), light check. Nothing behind the front page was reachable or requested.

| check | result |
|---|---|
| plain, impersonate | certificate chain incomplete (Let's Encrypt "Root YE", the server does not send the cross-signed root). With that certificate added (verification kept on) it closes the connection without a reply, `www` over HTTP/1.1 and HTTP/2, 3 tries; plain HTTP: empty reply |
| `https://animerealms.org/`, 1 try | 200, 2.9 kB "Redirecting...": a ParkLogic parking page with an ad-blocker test and a visitor-data POST to `router.parklogic.com`, with no site content. Sent with a Firefox User-Agent, so the earlier empty replies may be a User-Agent filter (not verified). Not executed or followed |
| robots.txt | not readable |
| upstreams | none |
| Frieren (154587), One Piece (21) | no catalog any more |

**Recommendation: skip.** Dead; do not follow its redirect.
