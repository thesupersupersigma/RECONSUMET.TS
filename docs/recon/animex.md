# AnimeX: recon notes (2026-11-30)

**In plain English:** AnimeX (and Anidap, which is the same backend with another skin) has clean, open JSON APIs: search, episode lists and streams are all
plain requests keyed to AniList/MAL ids. Most of its servers are other sites' streams (AnimePahe copies, MegaPlay, KickAssAnime, Zoko). The real find is its
own "ANMX" server, **Vidcloud** (`vidcloud.se` + `bcdn1-3.se`): 1080p/480p dual-audio encodes with full styled ASS subtitles and their fonts, addressable
directly by AniList id without AnimeX. Its one hurdle is a small encrypted request/response (ECDH + AES-GCM), which was reimplemented and run successfully.

Measured on tsss-server (Linux, home connection). Everything below answered the `plain` tier; impersonation changed nothing.

## Domains

| domain | status |
|---|---|
| `animex.one` | main site (SvelteKit), Cloudflare, no challenge on page loads |
| `anidap.lol` | same catalog, same API (`chad.anidap.lol` returned the same ids and the same `megavid.se` URL as `pp.animex.one`). Needs `Referer`/`Origin: https://anidap.lol`, otherwise 403 |
| `anistream.one` | 200, titled "Anistream"; same family per everythingmoe, backend not verified |
| `aniwave.at` | TLS certificate chain fails, HTTP/2 error: unusable |
| `vidcloud.se` | player host of the ANMX server; 200 without any Referer |

## Endpoints

| what | request | notes |
|---|---|---|
| search | `POST https://graphql.animex.one/graphql` `{query, variables}` with `catalogAnime(filter:{query:$q, includeAdult:false}, limit, offset){ totalCount items{ id anilistId malId titleRomaji titleEnglish format status episodeCount seasonYear subCount dubCount } }` | `id` is AnimeX's own slug (`frieren-beyond-journey-s-end-faato`) |
| AniList id -> slug + servers | `GET https://plyr.animex.one/e/<anilistId>/<ep>?lang=sub` | inline data: `servers:{subProviders,dubProviders}`, `id` (slug), `anilistId`, `malId` |
| recent | `GET https://graphql.animex.one/api/recent?page=1` | `id, anilistId, episode, isSub, isDub` |
| episodes | `GET https://pp.animex.one/rest/api/episodes?id=<slug>` | one array: `number, titles{}, hasSub, hasDub, isFiller, img`. Slug needed (a numeric AniList id gives 404) |
| servers | `GET https://pp.animex.one/rest/api/servers?id=<slug>&epNum=<n>` | `{subProviders:[{id,default,tip}], dubProviders}` |
| streams | `GET https://pp.animex.one/rest/api/sources?id=<slug>&epNum=<n>&type=sub\|dub&providerId=<id>` | `{sources:[{url,quality,type}], tracks:[{url,lang,label,kind,default}], chapters:[{title:"Intro"/"Outro",start,end}], headers:{Referer,…}}`. **`headers` is what the video needs** |
| ANMX episode | `GET https://plyr.animex.one/api/anmx/<anilistId>/<ep>` | `{episode:{episodeId,audioLayout:"sub"\|"dub"\|"both"}}` or **503** `{episode:null}` |
| downloads | `GET /api/episode-links/<id>/<ep>` | 502 in 4 tries over 30 min |

Entries follow AniList 1:1, offset always 0. Library (GraphQL counts): 20,763 entries listed, 11,968 with sub, 4,771 with dub.

## Servers

The player prefers `anmx, nero, zuna, yuki, loli, sora, uwu, beep`; the last three kinds not listed below were not offered on any show tested.

| server | upstream | host | sub | dub | verified |
|---|---|---|---|---|---|
| **ANMX / Vidcloud** | `vidcloud` (own) | `s-9N.bcdn1/2/3.se`, subtitles `s.anicdn.se` | soft ASS + VTT | yes (audio track `en`, or separate stream) | segments, sub + dub |
| nero | `animepahe` files, re-hosted on `megavid` (same operator as vidcloud, judging by the path layout) | `s-91.megavid.se` | **hard** (frame shows subs and an "animepahe" watermark) | yes | segments, sub + dub |
| yuki | `megaplay` | `fetch.nexabloom.top`, segments `*.fluxnode.ink`, `*.rapidcore.casa` | soft VTT, 9 languages | yes | segments, sub + dub |
| zuna | **`megaplay`** (files re-hosted by `zokoanime`; recheck: first segment byte-identical to yuki's, md5, and same segment durations, on Mob Psycho 100 ep 5, SPY x FAMILY Part 2 ep 3, Dandadan ep 2, Apothecary S2 ep 3) | `hls.dramahot.top`, segments `hls1.drama1.cfd` | soft VTT (en), 360/720/1080 (some shows 1080 only) | not offered | segment, sub |
| sora | `kaa` (KickAssAnime) | `hls.krussdomi.com`, older shows `bl.krussdomi.com` with segments `bl1.advancedairesearchlab.xyz` and subtitles `subbl.krussdomi.com`; segments `st1.{advancedairesearchlab,habibikun,babybayw,narutokun}.xyz` | soft VTT, 8 languages; the API's `bl` track URLs are malformed (`https:///subbl.krussdomi.com/…_en.srt`: collapse the triple slash; the `.srt` body is WebVTT and starts with a `kaa.lt` watermark cue) | yes, multi-audio master (`jpn`, `eng`, `hin`, `tam`, `ger`, `spa`, `fra`, `por`) | segment, sub |
| KOTO (button on the site) | `megaplay` | `https://megaplay.buzz/stream/ani/<anilistId>/<ep>/<sub\|dub>` | soft | yes | embed page 200 (its `data-realid`, file hash and intro/outro match yuki); `getSources` now answers an encrypted `enc` field instead of `sources`, so use yuki |
| ZEN (button on the site, sub only) | not verified | iframe URL chosen at run time, not found in the API | - | - | no |

Segments are plain MPEG-TS in every one of them, only the extension/content type is fake (`.jpg/.png/.html/.css/.js/.txt`): **0 bytes precede the TS data**.
No encryption keys in any playlist.

| show (ep) | servers offered (sub / dub) | Vidcloud |
|---|---|---|
| One Piece 1 | nero yuki zuna sora / nero yuki sora | both |
| One Piece 1150 | nero yuki zuna / nero yuki | both |
| One Piece 1180 (latest) | not checked | sub |
| Frieren | nero yuki sora / same | both |
| Frieren S2 | nero yuki zuna sora / nero yuki sora | both |
| Your Name | nero yuki sora / same | both |
| SPY x FAMILY Part 2 | nero yuki zuna / nero yuki | both |
| Magical Girl Raising Project: restart ep 9 (airing, out today) | yuki / - | ep 9 missing, ep 1-8 there |

## Vidcloud (what an engineer needs)

`vidcloud.se` works on its own: no AnimeX request, no Referer.

1. **Episode id:** `GET https://vidcloud.se/s-1/<anilistId>/<ep>/sub` (`s-2/<malId>/…` for MAL ids). The HTML contains
   `window.__vct_e__={"route":…,"episode":{"episodeId":3731,"title":…,"previous":…,"next":{…}}}`, or `"error":"Episode not found"` / `"Anime not found"`.
   The site's `/api/anmx/` endpoint is unreliable: it answers 503 `{episode:null}` (repeatably) for Mob Psycho 100 ep 4/5 and Your Name although `vidcloud.se` has them
   (Mob Psycho is an own dual-audio encode, so it is not just rehosted copies): use `vidcloud.se`.
2. **Bootstrap:** `GET https://s.vidcloud.se/i/1448b` (`Origin`/`Referer` = `https://vidcloud.se`). The reply is a PNG; walk its chunks (length u32 BE, type,
   data, CRC, from byte 8) and take chunk **`pbCf`** = JSON `{v:2, epoch, time, expires, publicKey, challenge}` (base64url). `publicKey` = 65-byte P-256 point,
   `challenge` = 16 bytes.
3. **Key:** make an ephemeral P-256 key pair; `shared = ECDH(priv, publicKey)` (32 bytes);
   `prk = HMAC-SHA256(key=challenge, shared)`; `key = HMAC-SHA256(key=prk, "vhost/runtime/v2:POST:/i/1448x" + 0x01)` -> AES-256-GCM key.
4. **Request:** `aad = "VHR2" + [2, hasCap, 0, 0] + u64(hasCap ? 0 : epoch) + u16(len I) + I + u16(len H) + H` (big endian), where `I` = our raw public key
   (empty when a capability is reused) and `H` = base64url-decoded capability (empty on the first call).
   `plain = [1] + u64(episodeId) + u64(serverNow) + 16 random bytes + u16(len origin) + origin + (hasCap ? 16 zero bytes : challenge)`,
   `origin = "https://vidcloud.se"`, `serverNow = floor(now + (time - now at bootstrap))`.
   `POST https://s.vidcloud.se/i/1448x`, `Content-Type: application/octet-stream`, body `aad + iv(12) + AES-GCM(key, iv, aad, plain)`.
5. **Reply:** PNG again, chunk **`vpAg`** = `"VHS2"` + version byte 2 + iv(12) + ciphertext; AAD = its first 5 bytes. Decrypt with the same key. Then un-mask:
   `x = int32 BE of bytes 0-3 (or 0x9e3779b9 if 0)`; for each byte i from 4: `x ^= x<<13; x ^= x>>>17; x ^= x<<5; b[i] ^= x>>>24`. Bytes 4.. = JSON
   `{c: capability, x: expiry, p: [payload]}`. `c` and the same AES key can be reused until `x` (about 20 min): not verified, we always did a fresh exchange.
6. **Payload:** `p[0] = {source:[{src,label:"both"|"sub"|"dub"}], tracks:[{url (.ass), vtt_url, label, default}], font:[…ttf/otf], intro_start_ms, intro_end_ms,
   outro_start_ms, outro_end_ms}`. Do not trust the intro times blindly: Mob Psycho 100 ep 5 says 0-42 s, which is the cold open (MegaPlay and nero say 42-132 s). A track with label `chapter` and an empty `url` is the storyboard. Labels `English`, `English [CR]`, `English (Signs)`,
   `English (CC)`, `English (AI Dub)` (= dub transcript), plus `Arabic [CR]`, `Spanish …` etc. on newer shows (SPY x FAMILY Part 2 and one other had 10+).

The whole exchange worked every time (about 14 calls) except once: **429 `{"error":"too_many_requests","retry_after":48}`** after 10 exchanges within two minutes, 8 of them at 2 s spacing.
Stay at 1 exchange per ~8 s, or reuse the capability.

**Playlists:** `label:"both"` = own encode, master with 1080p + 480p variants and audio group `ja` (default) + `en`: dub = pick the `en` track (its first segment was
downloaded: AAC, language `eng`). `"sub"`/`"dub"` as two entries = muxed single-audio streams. Some of the latter look like MegaPlay copies (25 fps, same encoder
layout). H.264, 10 s segments, no key.

**CDN rules**

| request | needs |
|---|---|
| `master.txt?token=…` | Referer (or Origin) on their list (`vidcloud.se`, `plyr.animex.one` work) **and the same User-Agent as the exchange** (other UA: 403 `forbidden`). Token lives about 10 min (timestamp inside); still 200 after 6 min. IP binding: not verified (cannot test from a second IP; assume yes) |
| variant playlist `/i/<uuid>/p/…`, segments `/i/<uuid>/c/…` | only the Referer/Origin; no token, no UA check. Bare or foreign Referer: 403 |
| subtitles `s.anicdn.se` | Referer/Origin as above |
| fonts `fs.anicdn.se` | nothing |

Our proxy must resolve and fetch the master with one fixed User-Agent.

**Coverage sample** (16 finished AnimeX entries at popularity ranks 200-9000, episode 1): Vidcloud had 12. All 10 down to rank 3500 were there; below that 2 of 6. (For old and obscure shows the site itself often has only yuki.)

## Direct playback probe (bare / ours / source Referer, CORS)

| URL | bare | ours | source | CORS |
|---|---|---|---|---|
| bcdn master / variant / segment, `s.anicdn.se` subtitle | 403 | 403 | 200 | echoes the allowed origin only |
| `fs.anicdn.se` font | 200 | 200 | 200 | allowed origin only |
| megavid master, segment (Referer `animex.one`) | 403 | 403 | 200 | `https://animex.one` |
| nexabloom master, fluxnode segment, VTT (Referer `megaplay.buzz`) | 403 | 403 | 200 | `*` |
| krussdomi master, segment, VTT (Referer **and Origin** `krussdomi.com`; the API's `kaa.lt` header gives 403 on the segments) | 403 | 403 | 200 | `*` |
| dramahot master, VTT (Referer `zokoanime.video`) | 403 | 403 | 200 | `*` |
| drama1.cfd segment | 206 | 403 | 206 | `*` |

-> Everything needs a relay that sets the Referer. No fingerprint gate anywhere. Plain 403s come from Cloudflare WAF rules, not challenges.

## Ads, limits, stability

Popunder scripts on the page only (aclib); none of it touches the API. Turnstile is used on login/comments only, which we don't touch. Site and API answered every
time over about 35 min (more than 20 calls each), apart from `/api/episode-links` (always 502).

## Kind

`mixed`. Vidcloud/`bcdn*.se`/`anicdn.se`/`megavid.se` share one path layout (`/i/<uuid>/…/c/<base64>.<fake ext>`) and the player calls ANMX "Our server": one
operator's own CDN. Who owns it is not proven: AniSnatch lists a "BCDN" server it labels `anikoto-bcdn`, so AniKoto uses it too. Treat it as its own upstream id
`vidcloud` and implement it **once** as an extractor. nero is AnimePahe's video re-uploaded; yuki/koto/sora/zuna are other sites' servers.

## Scores (0-10)

| library | reliability | subtitles | dub | ease | novelty | overall |
|---|---|---|---|---|---|---|
| 8 | 8 | 9 | 9 | 7 | 8 | **8.5** |

**Recommendation: build-host.** Build Vidcloud as the host extractor (AniList id in, ASS + fonts + dual audio out), with AnimeX's JSON API for search/episodes and
nero (AnimePahe hardsub), yuki (MegaPlay), sora (KAA) and zuna (Zoko) as fallbacks from a single call. Anidap adds nothing: skip it as a separate source.

## Independent recheck (2026-11-30)

A second agent went from search to ffprobe on **Mob Psycho 100 ep 5** (AniList 21507, not used above), plain tier only: Vidcloud exchange written again from the steps
above (worked first time): 1080p H.264 sub segment and English 5.1 AAC dub segment, ASS + 9 fonts, other User-Agent on the master 403; nero sub + dub (1080p, animepahe watermark and
burned-in subs in the frame); yuki sub + dub; zuna sub; sora sub (dub: API 500 "no servers available"). All 0 prefix bytes. Kind `mixed` confirmed.
