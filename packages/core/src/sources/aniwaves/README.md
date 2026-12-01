# AniWaves: how the source works (2026-12-01)

**In plain English:** AniWaves has about 12,000 shows on its own video servers ("EchoVideo"), sub and often dub. Plain
requests do, the video needs no headers, and links last. Most subtitles are burnt in; One Piece and many 2026 shows also
have soft subtitles, and a few a multi-audio version. It is a **brand clone** (AniWave's and HiAnime's names, run by the
123anime people), and its pages load pop-under scripts: only plain requests, its scripts are never run, never embed its
player. Full recon: `docs/recon/aniwaves.md`.

Ids: show = the number at the end of the site's URL (`74575`), episode = `<show>/<number>`.

## Requests

| what | request |
|---|---|
| search | `/filter?keyword=<q>&sort_by=most_relevant`, only `#list-items` (the rest of the links is a sidebar), then `/ajax/anime/tooltip/<id>` of the 8 hits closest to the query: the year and the other names are only there (kept in memory) |
| episodes | `/ajax/episode/list/<id>` (no `vrf` needed) |
| servers | `/ajax/server/list?servers=<id>&eps=<n>` → `/ajax/sources?id=<link id>` → embed → `extractors/echovideo.ts` |

A first match takes 1 to 10 s (one request a second), later ones of the same franchise about a second.

## Servers

| server | what | used |
|---|---|---|
| MuL-AuD (15) | clean picture, one audio group per language (`jpn`, `eng`, …) | first, and for dubs |
| MyCloud (12) | clean picture + SRT | second, sub only |
| Vidplay (4) | burnt-in English, or the dub | last, on nearly every episode |
| DatSaV (14) | MP4s on savedly.net, a public upload host that deletes files after 7 days without visits | no |
| BYFMS (1), DGHG (2) | Byse and DoodStream uploads, behind an attestation check and a Cloudflare challenge | no |

- MuL-AuD's own VTTs are on `winghoster.site`, whose DNS is gone since about 2026-11-28. Its master has the same path as
  MyCloud's = the same video files, so it gets MyCloud's SRTs.
- Segments are plain MPEG-TS behind path-only URLs. The CDN's CORS header allows only its own player: relay. No IP lock or
  expiry seen. Video domains change (`dragonbyte.cc`, `dpopdrop89.store` and `roburnt10.store` at the moment).

- Intro/outro times are machine-detected; spans over 180 s are dropped ("Your Name" has a 273 s "outro" mid-film).

## Matching and wrong uploads

No AniList or MAL ids. Titles, types and years are MAL's (romaji + English), seasons and cours are separate entries, so
the matcher does well: of 74 golden and some 60 other shows, only those in `corrections` came out wrong
(plus the site lacking the newest few). An entry's
`episodes` is the largest of its sub, dub and total counts, because a few entries hold their sequels too (Gintama: 201 +
51 + 13).

The site's entries point at the host's files by name, and a few point at the wrong ones. The tracks' paths name the file,
so `getStreams` compares that name with the entry's titles (`slugFits`) and refuses a server that plays something else.
Of 142 shows looked at (first episode only), one was wrong (Aldnoah.Zero Part 2); another was found by hand (Fruits Basket 2019 plays "Fruity
Robo"). What the check can't see: a wrong season of the right show when both names carry the same number, e.g. the
dub of "Hataraku Maou-sama!! 2nd Season" (2023) is probably the 2022 season (`hataraku-maou-sama-2-dub`).

The order of old shows' files can differ from the listed titles: Ranma 1/2 (1989) is shuffled, so it is corrected to "not
here". Adult: the site tags "Erotica", those hits are dropped.
