# CortexAnime (cortanime.eu): recon notes (2026-11-30)

**In plain English:** CortexAnime's player is a relay for MegaPlay. Its API even says so (`"server":"megaplay"`). Besides that it only offers Hungarian subtitle files (not fetched). Skip.

| what | found |
|---|---|
| protection | none met, `plain` (React app). robots.txt explicitly allows every crawler, ClaudeBot included |
| ids | AniList ids: `/anime/<anilistId>`, `/watch/<anilistId>/<ep>` |
| streams | `GET /api/stream/resolve?anilistId=&episode=&audio=sub\|dub&lang=eng\|hun\|fra&title=&malId=&titleRomaji=` → `{found, provider: "CortexDirect", server, type: "hls", streamUrl, tracks[], skip, audio}`; `streamUrl` and tracks are opaque `/api/hls-proxy?tk=` links (encrypted token) |
| Frieren 154587 | episodes 1 sub, 10 dub, 20 sub: all `server: megaplay`, subtitles in several languages. Episode 1 asked with `lang=hun` gave the same server |
| One Piece 21 | episode 1 sub: `server: megaplay` |
| stability | 6 of 6 answers `found: true`; the three timed ones took 4.5, 7.9 and 7.9 s |
| other | its script has fallbacks to `vibeplayer.site` (522 when tried for anineko.md) and `/api/onianime`; neither appeared in any answer. `/api/hu-subs/<id>/<ep>.vtt` and `/hu-subs/` are its Hungarian subtitles (not fetched) |
| adds | nothing for video. Segments not downloaded: the server field names MegaPlay |

**Recommendation: skip.**
