# Animelon (animelon.com): recon notes (2026-11-30)

**In plain English:** Animelon (watch anime to learn Japanese, with Japanese / romaji / English subtitles) still serves its page, but its database is
down: every API call that needs data fails. Nothing can be listed or played today. Skip, look again some day.

| what | found |
|---|---|
| protection | none met, `plain` (AngularJS app). robots.txt allows crawling except `/admin/` and `/browserincompatible` |
| API | `GET /api/series/<English title>`, `/api/languagevideo/<id>`, `/api/languagevideo/findByVideo?videoId=` |
| state | all answer HTTP **200** with `{"status":false,"error":{"name":"MongoError","message":"Topology was destroyed"}}` (5 of 5 tries over a few minutes, Frieren and One Piece included) |
| Frieren 154587 / One Piece 21 | cannot be checked while the database is down |
| upstream | not seen. No video host appears in the main script |
| would add | Japanese-text subtitles, if it came back. Not tested |

**Recommendation: skip** (broken). Re-check is one request: `GET /api/series/One%20Piece` and look for `"status":true`.
