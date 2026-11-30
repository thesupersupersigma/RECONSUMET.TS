# AnimeVyre: recon notes (2026-11-30)

**In plain English:** AnimeVyre is a tidy, ad-free front end for AnimeX: its servers are AnimeX's Yuki, Sora, Zuna and Nero (MegaPlay, KickAssAnime, Zoko and
AnimePahe copies), passed through its own relay. Nothing of its own.

| what | finding |
|---|---|
| alive | yes, 3/3 loads 200 in 0.5-0.6 s. Cloudflare, no challenge, **plain** tier |
| robots.txt | `*`: `Disallow: /api/` (except images), `/relay/`, `/search/suggest`, stream and episode data paths. No AI bot named. Three API calls made, nothing under `/relay/` fetched |
| ids | **MAL ids**: `/anime/<malId>/<slug>/episode/<n>` |
| servers | `GET /api/stream/servers?malId=<id>&epNum=<n>` (200, 0.4 s) |
| stream | `GET /api/stream/resolve?malId=&epNum=&lang=sub\|dub&provider=<server>` → a signed `/relay/m3u8` URL (about 5 h), subtitles `/relay/segment`, chapters. The real host never appears |

| show | sub | dub |
|---|---|---|
| One Piece 1 (MAL 21) | yuki, sora, zuna, nero | yuki, sora, nero |
| Frieren 1 (MAL 52991) | yuki, sora, nero | yuki, sora, nero |

| server | upstream (see animex.md) |
|---|---|
| yuki | **megaplay** |
| sora | **kaa** |
| zuna | **zoko** |
| nero | **animepahe** copies on **megavid** |

The mapping is by AnimeX's server names; the two server lists are exactly the ones AnimeX gives for these shows. Supporting sign: Sora on Frieren came back with
eight soft subtitle languages (en, de, ar, fr, it, es, pt, ru). Segments were not downloaded.

**Adds:** nothing. Its relay would hide our Referer problem, but that is somebody else's bandwidth behind a robots.txt that closes it.

| library | reliability | subtitles | dub | ease | novelty |
|---|---|---|---|---|---|
| 7 | 7 | 7 | 6 | 6 | 0 |

**Recommendation: skip.**
