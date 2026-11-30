# Kotakanime: recon notes (2026-11-30)

**In plain English:** kotakanime.net is no longer the English site in the index. The domain now carries a **Chinese** anime portal
("樱花动漫官方门户", on the stock MacCMS software), with Chinese titles, Chinese subtitles or Chinese dubs. Listing pages are open, but every player
page sits behind a Cloudflare challenge, so we could not see where the videos come from. No use for an English library. **Skip.**

## Protection

| request | plain | impersonate |
|---|---|---|
| home, search, `/video-type/`, `/video-detail/` | 200 | not needed |
| `/video-play/<slug>-<line>-<ep>.html` | 403 **cf-challenge** (2 of 2) | 403 **cf-challenge** (2 of 2) |
| `/api.php/provide/vod/?ac=list` (the usual MacCMS API) | 520 (curl) | not tried |
| `m.kotakanime.net` | no answer | |

Same server through curl without a browser user agent: 520 (6 of 6), also on pages that answer 200 to our fetcher.
One 500 on a detail page (SPY x FAMILY Part 2). Home page 200 in 2 of 2 tries with the fetcher, in the same session.
**Video CDN:** unknown; its address is only on the challenged player page.

## Endpoints

| what | request | notes |
|---|---|---|
| search | `/video-search/-------------.html?wd=<q>` | Chinese titles only (`frieren`: 0 hits, `葬送的芙莉莲`: 3) |
| list | `/video-type/fenlei<1-4>-<page>.html` | 1 Chinese, 2 Japanese/Korean, 3 Western, 4 other; 18 per page; `fenlei2` still has a next page at 400 (7,200+ rows) |
| show | `/video-detail/<pinyin>.html` | all episode links, grouped by line; no AniList/MAL ids |
| player | `/video-play/<pinyin>-<line>-<ep>.html` | challenged |

| show | what the detail page offers |
|---|---|
| One Piece 21 | 1 entry, 3 lines, 1181 / 1128 / 1128 links |
| Frieren 154587 | 3 lines, 29 / 28 / 28 links (incl. the "play" button) plus a separate Chinese-dubbed entry |
| Frieren S2 182255 | 1 line, 10 episodes |
| Your Name 21519 | 2 entries with the same title (`nidemingzi` opened: 2 lines) |
| SPY x FAMILY Part 2 142838 | listed (13 episodes); its page gave 500 |
| airing show | not checked: no playable page |

Dubs are Mandarin (国语版 / 中配版) as separate entries; no English dub or English subtitle seen. Posters and the ad script (`ads.js`) come from
`site88.vip`, a name shared with a wider Chinese site network (inferred). The page still contains template placeholders ("ExampleSite Logo").

**Kind: unknown** (several numbered lines per show and the MacCMS software point to collected third-party streams: likely mirror, not verified).
No segment could be downloaded.

**Scores:** library 6, reliability 4, subtitles 0 (for English), dub 0, ease 1, novelty 1. **Recommendation: skip.**
