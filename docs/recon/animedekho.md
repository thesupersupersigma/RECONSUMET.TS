# AnimeDekho: recon notes (2026-11-30)

**In plain English:** AnimeDekho is an Indian site for Hindi, Tamil and Telugu dubs of anime and cartoons. Its catalogue API is open, but the server list is only handed out
after an ad-link detour that must be repeated every 24 hours, so we can't see a single video without getting around that gate. Skip it.

## What works (plain tier)

- `animedekho.tv` (Cloudflare with its passive script, no challenge), 3/3 OK. `animedekho.com` answers 200, `animedekho.app` and `.co` don't resolve, `.net` resets, `toono.in` has a broken certificate.
- `GET /wp-json/dgt/v1/suggest?q=` → `{items:[{id, title, year, type, url, poster}]}`; `GET /wp-json/dgt/v1/episodes?series=<id>&season=<n>` → episodes
  `{id, season, episode, label, eng, hsub, air_date, url}`. Library: 673 series + 574 movies in its sitemaps, cartoons and live action included. No AniList/MAL ids (TMDB posters).
- Test shows: Frieren (id 3574, 28 eps in season 1), SPY x FAMILY (3599, 25 in season 1), Your Name and One Piece movies; `eng` is false on all 53 episodes checked (what exactly the flag means: not verified).
  One Piece itself and Frieren S2 not found. Airing: Blue Box S2.

## Why not

`POST /wp-json/dgt/v1/watch` `{post_id, episode_id}` answered `{"gated":true,"gate":"/?dgt_gate=1&…","hours":24}` on both shows tried ("Please skip the ad to watch or download"). We stopped there.
Servers behind it are named only in the page text (Vidstream, VidSrc, HubCloud, GDFLIX, OPlayer): **videos, CDN, qualities and subtitles not verified**, so is whether the video CDN is challenged.
The page recommends external players "for English audio" (multi-audio files). The footer links a sister adult site.

**Kind:** unknown.

## Scores

library 3, reliability 2, subtitles ?, dub 1 (Hindi focus), ease 1, novelty 1; overall 1.

**Recommendation: skip.**
