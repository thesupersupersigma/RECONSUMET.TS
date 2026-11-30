# AniNeko: recon notes (2026-11-30)

**In plain English:** anineko.to is down. Its server does not answer behind Cloudflare, and the same is true of the video
and subtitle hosts v1 used for it, so there is nothing to build on. Two other sites use the AniNeko name on other
domains. Neither is the old site and neither adds a video source of its own.

| host | what it is | result |
|---|---|---|
| `anineko.to`, `www.anineko.to` | the v1 site | **522** (origin timeout) on 6 tries over about 20 min, plain and impersonate. No challenge page: the server is unreachable |
| `vibeplayer.site` | v1 "HD-1" video | **522**, 4 tries. Affects every site that used vibeplayer |
| `bibiemb.xyz` | v1 "HD-2" | 522 (one try) |
| `cdn.anizara.store` | v1 soft-sub VTT files | 522 (one try) |
| `otakuhg.site`, `otakuvid.online` | v1 StreamHG / Earnvids embeds | 200 on `/` with the same 4.7 kB page; no embed id to test, not verified |

## Look-alikes (brand clones: plain requests only, scripts never run)

| domain | what it is |
|---|---|
| `anineko.cc` | WordPress clone (theme API path `wp-json/v1/aniwaves/…`). Same URL scheme: `/browse?keyword=`, `/watch/<slug>`, `/watch/<slug>/ep-N`. Episode pages carry `li.server-item[data-link-id]` = base64 of `https://megaplay.buzz/stream/s-2/<id>/<sub\|dub>` (HD-1 `?s=tcdn`, HD-2 `?s=bcdn`, Vidstream-1 under `/videojs/`, Vidstream-2 plain). So **all four servers are MegaPlay**: a pure mirror. `keyword=frieren` found nothing, so small library. Checked on `tougen-anki/ep-1` |
| `anineko.site` | Zoro-style clone "powered by KotoTV" (the AniKoto family). `/search?keyword=`, `/watch/<slug>`, show id in `data-id`; Frieren and Frieren S2 are there. Ad tags (`llvpn.com`). Episode API and servers not found in its page or the scripts read: not verified. A mirror at best |
| `anineko.org` | Russian-language site, unrelated |
| `anineko.com` | TLS handshake failure |

Warning: both clones load third-party ad/verification scripts and present themselves under the AniNeko name.

Not verified: search, episode list, servers, subs, AniList IDs of the real site (nothing is reachable). v1's notes
(a separate English `.vtt` in the `data-video` query) cannot be re-checked. Kind: **unknown** live. v1 saw five shared
embed hosts; vibeplayer, bibiemb and anizara failing the same way as the site at the same time hints (not proof) at one operator.

## Scores

| library | reliability | subtitles | dub | ease | novelty | overall |
|---|---|---|---|---|---|---|
| 0 | 0 | 0 | 0 | 0 | 0 | 0 |

**Recommendation: skip.** Re-check `anineko.to` and `vibeplayer.site` in a few weeks. If they come back it was v1's best soft-sub source.
