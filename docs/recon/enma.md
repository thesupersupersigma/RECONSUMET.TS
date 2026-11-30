# Enma: light recon (2026-11-30)

**In plain English:** Enma is a nice-looking front end that plays other sites' embed players: MegaPlay, the NovusCloud relay
(which itself relays Re:Anime and MegaPlay, see `zanix.md`) and TryEmbed. Its API is encrypted on top. Nothing to gain. Skip.

| | |
|---|---|
| domain | `www.enma.lol` (React app) + `api.enma.lol`. Cloudflare, no challenge, `plain` tier. robots.txt allows bots (crawl-delay 1). Other names per everythingmoe: `anipub.xyz`, `aniwatch.fit` and a brand clone (not visited) |
| API | `GET api.enma.lol/api/search/suggest?keyword=`, `/episodes/<id>`, `/servers/<id>?ep=`, `/stream?id=<id>?ep=<n>&server=<name>&type=sub\|dub\|hsub`. Needs `Origin: https://www.enma.lol` (403 "Origin not allowed" without) |
| encryption | replies are base64 ciphertext, decrypted in the browser by a WebAssembly module inside the app bundle. Not run and not reversed (no site code is executed) |
| servers | shown as ENMA-1, 2, 3 for sub, dub, hsub. The player page listens to exactly three embed hosts: `megaplay.buzz`, `novuscloud.buzz`, `tryembed.us.cc`. Read from the code; which show gets which was not seen |
| upstreams | `megaplay`; `novuscloud.buzz` = flixcloud (hd-1), megaplay (hd-2), allanime; `tryembed.us.cc` = see below |
| shows | Frieren / One Piece: the search API answers, but the ids are inside the ciphertext, so **not confirmed** |
| stability | site 200 × 3, API 200 × 3 |

`tryembed.us.cc`: an embed service addressed by AniList or MAL id (`/embed/anime/<anilist>/<ep>/sub|dub`,
`/embed/anime/mal/<mal>/…`). The embed pages for Frieren 1 sub and One Piece 1 dub answered 200 once each; the page gets
its stream from a `/api/bootstrap` call and relays files through `/p/<token>`. **What is behind it is unknown.** Its
robots.txt disallows ClaudeBot (noticed only after 4 requests, then stopped). animotvslash.md saw it answer 410.

**Recommendation: skip.**
