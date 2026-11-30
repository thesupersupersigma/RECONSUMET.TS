# Kartoons: recon notes (2026-11-30)

**In plain English:** Kartoons (kartoons.to) streams cartoons and anime, mostly Hindi dubs. Everything, even search and the show list, now needs an account, and registering/logging in needs a CAPTCHA. Skip it.

- `kartoons.to` alive (Cloudflare, plain 200; `kartoons.me` redirects there, `watch.kartoons.me` doesn't resolve). A React shell; the API is `https://api.kartoons.to/api`.
- `GET /shows/`, `/movies/`, `/search/suggestions?q=`: **401** `{"code":"LOGIN_REQUIRED","message":"Authentication required. Please sign in to continue."}` on 8/8 tries over about 25 minutes. We made no account.
- From its JS (read only): links come from `GET /shows/episode/<id>/links` / `/movies/<id>/links` with a Bearer token, an "ad token", queue and proof-of-work headers; the link URLs are AES-256-CBC encrypted. Login uses Turnstile.
- Video hosts, CDN challenge, library size, subtitles, qualities: **not verified**. Test shows: not checkable.

**Kind:** unknown. Scores: overall 0. **Recommendation: skip** (login wall, Hindi focus).
