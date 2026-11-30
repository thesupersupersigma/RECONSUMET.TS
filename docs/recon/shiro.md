# Shiro (shiro.so): recon notes (2026-11-30)

**In plain English:** shiro.so is not a streaming site. It is the landing page of a Discord gaming/anime community with a bot. It has no
catalog, no episodes and no player. theindex lists it as a self-hosted streaming site, which is wrong today (it may have been one before:
not verified). The streaming site formerly called Shiro is now `anv.to`, see [anv.md](anv.md).

Measured on tsss-server (Linux, home connection).

| check | result |
|---|---|
| `GET https://shiro.so/` (4 tries over about 30 min) | 200, title "Shiro \| Late-Night Discord Community", Cloudflare, no challenge, plain tier |
| `/watch`, `/home`, `/anime`, `/search` | 404 "Not found \| Shiro" |
| its one script (159 kB) | no API route, no m3u8, no hls.js, no player |
| outgoing links | the Discord invite only |

Scores: library 0, reliability 0, subtitles 0, dub 0, ease 0, novelty 0. Overall 0.

**Recommendation: skip** (not a streaming site).
