# Otakubinge: recon notes (2026-11-30)

**In plain English:** Otakubinge is a large scraper with unusually many languages (dubs in English, French, German, Spanish, Italian, Portuguese, Russian),
but every video is handed out through its own proxy, so the real host is hidden, and the playlist refused us. Its robots.txt also closes the API to
all crawlers, and its player carries automation checks. We stopped there.

| what | finding |
|---|---|
| alive | yes, 3/3 loads 200 in 1-2 s. Cloudflare, no challenge, **plain** tier |
| robots.txt | `*`: `Disallow: /api/`, `/media/`, `/cx…`. No AI bot named. One API call made, no more |
| size (its own `/status.json`) | 58,434 titles (may include manga; not verified), 161,166 episodes, 99.8 % uptime in 30 days |
| Frieren / One Piece | both have pages (`/watch/anime/sousou-no-frieren`, `/watch/anime/one-piece/watch/<n>`). One Piece 1 streams seen in the API; Frieren streams not checked |
| ids | own numeric ids (One Piece 601) and slugs, no AniList id seen |
| episodes + streams | `GET /api/media/content/anime/<id>/episodes?limit=1&title_language=en` (page by `cursor`): `groups[].variants[]` with `language`, `is_dub`, `quality`, `is_hls`, `subs` (soft/burned), `proxy_url`, `subtitles[]`; `skip_markers` |
| One Piece 1 | 16 variants. English sub 480p soft **ASS** (English, Spanish [CR]); English sub mp4 burned; English dub x2 (one with 32 VTT tracks, one 1080p); sub in ru, it, pt, de, id, es; dub in ru, pt, de, it, fr, es |
| upstreams | **unknown**. `proxy_url` is an opaque path (`/w/…` HLS, `/v/…` file), source ids are hashes; some variants carry a `brand_mask` (a box to blur another site's watermark) |
| playlist | `/w/…` on otakubinge.com with its Referer: **403 `{"error_code":"denied"}`** (1 try). The player keeps a session and renews stream references; not imitated |
| bot check | the player has code that looks for automation (webdriver, Playwright…) and reports "tamper". The API said `hardening.enabled: false` today |

**Adds:** nothing provable. The non-English dubs are the only thing we lack, and they come from sites it hides.

| library | reliability | subtitles | dub | ease | novelty |
|---|---|---|---|---|---|
| 8 | 5 | 6 | 8 | 2 | 2 |

**Recommendation: skip.** Not verified: which sites it scrapes, what a full browser session would get.
