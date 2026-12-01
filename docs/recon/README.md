# Recon summary: sources wave (2026-11-30)

**In plain English:** we checked the streaming sites in the source index (70 in full, 89 lightly; licensed services, torrents, downloads and apps left out). 23 sources host their own video, play on plain or TLS-impersonating requests, and held up when a second, independent agent re-checked them, so they are the build list. Almost every "aggregator" turned out to be a front end for one of those hosts (mostly MegaPlay), so only 2 mirrors add something. The rest are dead, behind a challenge, or add nothing. The details are in one file per site in this folder.

Checked from tsss-server (Linux, home connection). "Verified" = search (or id lookup) to a first segment that `ffprobe` decodes, done by two independent agents on different shows. Kind is from where the segments really come from, not from what the index claims.

## Hosts (build list, ranked)

| # | source | domain | upstream id | subs | dub | ids | tier | score | adds |
|---|---|---|---|---|---|---|---|---|---|
| 1 | kotoplay | kotoplay.to | megaplay | both | yes | AL+MAL | plain | 9 | Whole HiAnime library plus new uploads; exact AniList match; soft VTT, styled ASS with fonts on newer shows; sub and dub |
| 2 | xanime | xanime.me | xanime | both | yes | AL+MAL | plain | 9 | Broad sub+dub library including old shows, independent of live upstreams |
| 3 | miruro | www.miruro.cx | miruro (icarus only) | both | yes | AL+MAL | plain | 9 | own icarus storage (1080p, up to 29 soft subs, multi-audio) plus resolved KickAssAnime, megaplay and AniWaves in one call |
| 4 | anipm | anipm.pk | anipm, anipm-beta | both | yes | AL+MAL | impersonate | 9 | own CDN with ASS subs, multi-audio beta encodes, some 4K films, same-day airing episodes |
| 5 | meguanime | meguanime.com | meguanime (vault only) | both | yes | AL+MAL | plain | 9 | AniList-keyed 1080p library with soft VTT subs and dubs, no protection |
| 6 | animex | animex.one | vidcloud | both | yes | AL+MAL | plain | 8.5 | Vidcloud: AniList-id lookup, styled ASS with fonts, dual audio |
| 7 | kaa | kaa.lt | kaa | soft | yes | - | plain | 8 | Own multi-audio encodes with soft multi-language VTT/SRT, same-day new releases, occasional 4K |
| 8 | uniquestream | anime.uniquestream.net | uniquestream | soft | yes | MAL | plain | 8 | Large catalogue with up to 18 soft subtitle languages and 8-12 dub languages |
| 9 | kawaiianime | kawaiianime.cc | kawaiianime | both | no | AL | plain | 8 | Independent self-hosted 1080p MP4 for nearly the whole AniList catalogue, soft English VTT, exact AniList matching |
| 10 | pahenime | pahenime.com | pahenime | hard | yes | AL+MAL | plain | 8 | Own fansub-grade hardsub encodes (many BD) in 1080p/720p/480p, sub and English dub, AniList + MAL ids |
| 11 | animotvslash | animotvslash.org | animotv (own servers only) | both | yes | AL+MAL | plain | 8 | Own encodes of current simulcasts keyed by AniList id, ASS/SRT soft subs with fonts, intro/outro times, dub; Rumble copies play directly in the browse |
| 12 | animetvplus | animetvplus.xyz | animetvplus | soft | yes | AL+MAL | plain | 8 | MAL-keyed 1080p copies with sub, dub and styled ASS subs, hosting independent of Re:Anime |
| 13 | anihq | anihq.cc | voe, uqload, mixdrop | hard | yes | - | plain | 8 | Huge library incl |
| 14 | aniwaves | aniwaves.tv | echovideo | both | yes | - | plain | 7.5 | Large old-show and dub library with no header needs |
| 15 | animeonsen | animeonsen.xyz | animeonsen | soft | no | MAL | plain | 7 | Own encodes with multi-language styled ASS subtitles |
| 16 | mmani | mmani.com | mmani | soft | no | AL | plain | 7 | Own BD re-encodes with a soft English VTT; One Piece listed as 1180 rows (eps 1 and 1180 played) |
| 17 | animeheaven | animeheaven.me | animeheaven | hard | no | - | plain | 7 | Independent own 720p hardsub encodes; very easy, no Referer needed |
| 18 | animegg | animegg.org | animegg | hard | yes | - | plain | 7 | Large older library with real dub MP4s at 360-1080p |
| 19 | 0neko | beta.0neko.cc | 0neko | soft | no | AL | plain | 6 | Independent copy of current-season shows with styled ASS (9-10 languages + fonts), segments directly playable in a browser |
| 20 | animenosub | animenosub.to | vidmoly, vidara | both | yes | - | plain | 5 | Independent 900p/1080p hardsub and dub files (Vidmoly, Vidara, Vtube) that a browser can play directly |
| 21 | kisskh | kisskh.co | kisskh | both | no | - | plain | 5 | An independent 720p hardsub backup host, including complete One Piece and airing shows |
| 22 | megavid | megavid.buzz (found via animekai.ro, never visit the site) | megavid | hard | yes | AL+MAL | plain | 5 | Independent hard-sub 480/720p copy (sub and dub), addressed by MAL/AniList id, that a browser with no-referrer can probably play without a relay (not  |
| 23 | 9animstv | 9animstv.to | abyss | hard | no | - | plain | 4.5 | One Piece complete up to 1080p; reusable abyss extractor |

Notes on the list:
- **animetvplus** covers AniHosts too (same files). Every compared file is a copy of Re:Anime's or MegaPlay's; it is its own storage, but adds a second copy, not a second encode. Muxed files need MegaPlay's subtitles (its own are out of sync).
- **0neko was dropped in the build** (resuming mid-episode fails, see its file).
- **9animstv was dropped in the build** too (too slow to watch, see its file).
- **megavid was dropped in the build** (no episode list, API for allowed origins only). It is the own-storage part of the brand clone animekai.ro; only its `mega:true` files are used (hard-sub, 720p).
- **animex** means its own "ANMX" server Vidcloud; its other servers are MegaPlay, KickAssAnime and AnimePahe copies.
- **kotoplay** is the MegaPlay host itself. 25+ sites in the index are front ends for it and need no source of their own.
- **miruro, meguanime, animotvslash**: only their own storage; the resolved third-party servers are dropped as duplicates.

## Mirrors (build list)

| source | domain | upstream | what it adds | caveat |
|---|---|---|---|---|
| zoko (**not built**, owner's decision) | zokoanime.video (found via hianimes.se) | megaplay (mostly) | a second CDN with MegaPlay's files for when MegaPlay itself is down; some own encodes of airing shows | its MAL route is preferred, the AniList one has holes |
| animeyubi (**not built**, owner's decision) | animeyubi.com | kwik (AnimePahe) | AnimePahe's hardsub and dub encodes, by AniList id, without its challenged site | robots.txt disallows `/api/` for everyone; relies on a third party's index |

**Considered and skipped (add nothing beyond the above):** anilight (MP4 remuxes of MegaPlay files), kototv, animeparadise (its extra is styled ASS for 2021-23 shows only), animeya (links rot), animedub/animesalt (Indian languages plus about 100 English multi-audio shows), anikura, 123animehub (same EchoVideo as aniwaves). Findings kept in their files.

## Shared video hosts and how many sites use them

| host | seen on | extractor |
|---|---|---|
| megaplay (MegaPlay / nexabloom, HD-1/HD-2/Vidstream) | 45 recon sites, most of the mirrors | `extractors/megaplay.ts` (built, shared) |
| uqload | anihq, animetvplus/anihosts, anime4up | `extractors/uqload.ts` (built, shared) |
| p,a,c,k,e,d packer | uqload, mixdrop, kwik | `extractors/unpack.ts` (built, shared) |
| vidmoly, voe, mixdrop | animenosub; anihq | with their source |
| echovideo | aniwaves, 123animehub | with aniwaves |
| kwik (AnimePahe) | animeyubi, animotvslash embeds | with animeyubi |
| flixcloud | reanime + several front ends | exists (0.3) |
| byse/filemoon, streamwish, doodstream, abyss, vidara | several | captcha/attestation, dead, too slow (abyss), or no resuming (vidara): not built |

## Solver list (for task 07b)

| site | what is behind the challenge | video CDN challenged? | note |
|---|---|---|---|
| animepahe.pw | own hardsub encodes, sub + dub, 1080/720/360p, up to date | **no**: `kwik.cx/e/…` embeds and the uwucdn/owocdn files answer plain requests with a Referer | only the site needs the solver. animeyubi is a mirror of its episode list (same files); the animotvslash.ru route needs a Referer that skips a challenge, not used |
| anime-dunya.com | country-blocked here (US) | unknown | solver does not help with country blocks |
| kuroko.cc | own files on `cdn.kuroko.cc`, nothing verified | **yes** (cdn also challenged) | the relay may need clearance too |
| mgread.io | small anime section on Bunny CDN | no (Referer check only) | one solved page per episode |
| wcostream.tv | huge dub library | n/a | premium lock on famous titles and an ad verification we will not fake: skip rather than solve |
| anify.to, anikumo.cc, 2dhive.com (Cap CAPTCHA, not Cloudflare) | unknown / own files | unknown | low priority |
| mkissa.to (AllAnime) | everything (AllAnime) | unknown | API challenged on both tiers and signs requests since v1; last in line |
| zanix.tr | own ZanixCloud files | unknown | the open part mirrors megaplay/flixcloud |
| pimpanime.nl, streamex.sh, ramenflix.com, watchanimeworld.one, animesilo.cc | not seen | unknown | mirrors of known upstreams per the index |

**anidb.app** is gone (redirects to an app advert), **AniNeko** and **Senshi** are down (522/523): re-check in a few weeks. **gotaku.to** hides stream keys in rotating builds.

## Not fully examined

Mirrors whose robots.txt disallows AI crawlers (ClaudeBot and the like) got one or two requests and a "skip": 1anime, anidream, anikage, anikuro, anilast, anilet, anilibria, anime-loads, anime-odcinki, animedex, animei, animekizz, animesalt, animesaturn, animeszone, animetake, animetsu, animevyre, animeworld, animeyubi, anistream, aniverse, aniworld, cksub, enma, fanime, itachi, itasha, jjba, justanime, kaorii, kurono, kuudere, kyren, mikuanime, nekomiru, nestzone, otakubinge, otakutsu, pimpanime, ramenflix, shikimori, streamex, tsukuyomi, vumeto, watchanimeworld, weebtube, yomi, yumezone, zanora. This is a choice about this recon, not a technical finding: they may be worth a look by hand if one turns out to carry something the hosts lack.

## Results by site

Mirrors checked lightly, all `skip` unless listed above: 1anime, 9ime, aniblue, aniclipse, anicloud, anidream, anidub, anikage, anikuro, anilast, anilet, anilibria, anime-loads, anime-odcinki, anime4up, animedex, animefire, animefrenzy, animegers, animei, animekhor, animekizz, animeland, animelon, animerealms, animesalt, animesaturn, animesub, animeszone, animetake, animetsu, animevost, animevyre, animeworld, anistream, anitube, aniverse, aniworld, anixo, anizora, burning-series, cksub, cortanime, docchi, enma, fanime, itachi, itasha, jjba, jkanime, justanime, kaido, kaorii, kazora, kooanime, kurono, kuudere, kyren, lmanime, lycoris, mikuanime, nekomiru, nekowatch, nestzone, ogladajanime, okanime, otakubinge, otakutsu, pimpanime, ramenflix, sankanime, sekai, senfun, shahiid-anime, shikimori, shqipcinema, streamex, tioanime, tsukuyomi, vidnest, vumeto, watchanime, watchanimeworld, watchanimez, weebtube, yomi, yumezone, zanora.

Hosts and mixed sites with a file but not on the build list: 123animehub, 2dhive, anichan, anidb-app, anify, anigato, anigum, anihosts, anikumo, anikura, anilight, anime-dunya, animealpha, animedekho, animedub, animenexus, animepahe, animeparadise, animesilo, animeverse, animeya, animixplay-pw, anineko, anisnatch, aniwatchtv, aniwave, anv, bettermelon, gogoanime, gotaku, hianimes, hinatatv, kartoons, kimoitv, kotakanime, kototv, kuroko, lunarx, mgread, mkissa, otakustreamers, senshi, shiro, shonen, sudatchi, wcostream, zanix.
