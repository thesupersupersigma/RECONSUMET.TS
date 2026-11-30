# LMANIME: recon notes (2026-11-30)

**In plain English:** LMANIME is a Chinese-animation (donghua) site only: no Frieren, no One Piece, no Japanese anime. Its group uploads its own English-subtitled
files to public video hosts, so it is a real upstream, but 7 of 8 donghua we sampled are also on KotoPlay/MegaPlay, with at least as many episodes wherever the counts could be compared, and its best hosts are
awkward. It adds backup copies of donghua, nothing else.

| what | finding |
|---|---|
| alive | yes: `lmanime.com` 200 on 3 of 3 tries (1 to 2 s; searches take 11 to 12 s), `plain` tier, no Cloudflare challenge. WordPress, "animestream" theme |
| robots.txt | no AI rules |
| library | 376 entries in `anime-sitemap.xml` (about 8,100 episode posts estimated from the sitemaps). Donghua only |
| search | `GET /?s=<q>`: "frieren" → "Not Found"; "one piece" → two unrelated donghua |
| episode page | `/<slug>-episode-<nn>/`, `select.mirror > option[value]` = `/<slug>/v/<n>/` (one full page, 340 kB, per server); the iframe sits in `#pembed` |
| ids | no AniList / MAL link on the pages read: title matching only |
| dub | Chinese audio. No English dub seen; "Portugués" servers are subtitles in Portuguese |

## Servers (Gu An ep 19 and Swallowed Star ep 251, the same 10 slots)

| label | host | upstream | result |
|---|---|---|---|
| English (v1) | `geo.dailymotion.com`, or Rumble / ok.ru per episode | `dailymotion` (own account, "lmanime") | metadata 200, 1048 s, auto-captions only (so hard subs, not verified by eye); its m3u8 answers **403** with no Referer, theirs and a foreign one. Not resolved |
| English Alt. (v2) | `ok.ru/videoembed/<id>` | own uploads on ok.ru | embed 200 with player options; file not fetched (how-to and CDN rules in `animeya.md`) |
| English Alt. (v3) | `morencius.com` (VidHide) | `vidhide` | packed player; not unpacked. Unreliable per `animotvslash.md` |
| English Alt. (v4) | `mp4upload.com` | `mp4upload` | **works**: direct MP4, 1920x1080 h264 + aac, 1048 s (ffprobe on the real file). Port 183. 403 bare or with a foreign Referer, 206 with `Referer: https://www.mp4upload.com/`. No CORS header |
| Multisub (v5) | Rumble | own uploads | `rumble.com` API answered a **Cloudflare challenge**: stopped there |
| Multisub Alt. (v6) | `morencius.com` | `vidhide` | same as v3 |
| Portugués (v7-v10) | ok.ru seen on v8 | own uploads | out of scope (Portuguese) |

Overlap check on KotoPlay's search for eight shows LMANIME lists (catalog presence only: no stream there was fetched), title / AniList id / episodes: Swallowed Star 117012 (26) and 2nd Season 134283 (187; LMANIME numbers the show through to 251, so not comparable), Sword of Coming 137672 (26, the same), Tales of Herding Gods 185721 (110, ahead of
LMANIME's 107), Perfect World 120218 (288; not compared), GuAn 206273 (19, the same), The Infinitors 141864 (16, the same), Golden Curse 215522 (16; LMANIME's home page showed 9).
Seven of eight titles found by exact name; the eighth ("Yashe") only gave "Silent House" 137663, not confirmed to be the same show.

## Scores

| library | reliability | subtitles | dub | ease of building | novelty | overall |
|---|---|---|---|---|---|---|
| 2 | 6 | 3 | 0 | 5 | 2 | **3** |

**Recommendation: skip.** If a donghua backup is ever wanted, `mp4upload` is the one server that is simple; titles would need matching by name.
