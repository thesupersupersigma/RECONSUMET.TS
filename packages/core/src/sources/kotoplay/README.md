# KotoPlay: recon notes (2026-11-30)

**In plain English:** KotoPlay is the Anikoto group's own site, the people behind the MegaPlay video servers. It has a
clean JSON API that names every show's AniList id, so matching needs no guessing. About 9,750 shows, sub and dub, soft
subtitles. Video needs MegaPlay's Referer, so it plays through a relay. Full recon: `docs/recon/kotoplay.md`.

| what | request (plain tier) | notes |
|---|---|---|
| search | `GET kotoplay.to/data/browse?keyword=<q>&page=1` | 30 results (`/data/suggest` has the same ranking but stops at 10), fuzzy; `ani_id` is null on a few |
| show | `GET /data/anime?slug=<slug>` | the entry with that slug has `chapters[]`; the others are related shows. Unknown slug = 404 |
| video | `megaplay.buzz/stream/s-2/<s_id>/<sub\|dub>` | `extractors/megaplay.ts`; three requests to MegaPlay after the embed page, at 1/s |

- Show id = slug, episode id = `<slug>/<number>`. MegaPlay's `s_id` is looked up in the show reply, kept in memory for
  10 minutes, so a brand-new episode can appear up to 10 minutes late.
- Entries follow AniList, numbered from 1, offset 0. Exception found: "Attack on Titan Season 3" is one 22-episode entry
  under part 1's id (99147); `corrections` split it into both parts (104578 = episodes 13-22).
- There is no lookup by AniList id on KotoPlay (`ani_id=` is ignored by browse and refused by `/data/anime`). MegaPlay's
  `/stream/ani/<id>/<ep>/<audio>` finds a video but no show, title or episode list, so `lookup` is not implemented.
- `getStreams` refuses a dub the site does not list instead of asking MegaPlay for it.
- Shows rated Rx or tagged hentai are left out of the search.
- Servers are the same file on different CDNs: Vidstream-2 (default), HD-1 (252 disguise bytes per segment), HD-2 (newer
  files). No IP lock, no expiry seen on the default CDN. Segment hosts rotate.
- Some old files are hard-subbed and have no subtitle tracks (Your Name sub). Most old files are 1080p only.
