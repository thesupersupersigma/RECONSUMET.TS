# JJBA.lol: recon notes (2026-11-30)

**In plain English:** the site is up, but its robots.txt tells AI crawlers (Claude by name, including requests made for a user) to stay away, so we
looked at robots.txt and the home page only and stopped. Nothing suggests it has streams we lack.

| what | finding |
|---|---|
| alive | yes: robots.txt and home page 200 on the `plain` tier (one request each). Cloudflare, no challenge |
| robots.txt | `Disallow: /` for ClaudeBot, anthropic-ai, Claude-Web and Claude-User. Other crawlers are only kept out of `/z/` and `/settings` |
| what it is | a React single-page app (anime + manga), one pop-ad script, Histats counter |
| upstreams | **not verified.** The index (everythingmoe) says it uses AniGato's streams, and AniGato is MegaPlay + FlixCloud (`anigato.md`). `anigato.md` read the bundles earlier and found no stream endpoint |
| Frieren 154587 / One Piece 21 | not tested |
| stability | not measured (one request per page) |

JJBA and WeebTube have near-identical robots.txt and page templates (same `/z/` rule, same `layla.wtf` widget), so they look like one operator.

**Recommendation: skip** (robots.txt; no evidence of a new upstream). Nobody should add it later without re-reading robots.txt.
