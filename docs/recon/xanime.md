# Xanime: recon notes (2026-11-30)

**In plain English:** Xanime downloads copies of episodes from other sites
and stores them on its own servers. It has one of the biggest libraries seen (about 11,200 titles, sub and dub), an open
GraphQL API that gives both AniList and MAL ids, and plain HLS with no crypto, no Referer check and no IP lock. The weak
spots: many copies have burned-in subtitles ("Vidplay"), others soft ones, quality varies by copy, and a title sometimes exists twice.

Measured on tsss-server (Linux, home connection). Everything below was requested live unless it says "not verified".

## Domains

| domain | status |
|---|---|
| `xanime.me` | site, 200 on every try (10+ over about 20 min), Cloudflare, no challenge |
| `xanime.app` | same site |
| `xanivsrc1` … `xanivsrc7`, `xanivsrc10` `.org` | video and subtitles. 8 and 9 do not resolve. **Interchangeable**: the same file answered 200 on all 8 |

## Protection and tier

**plain** everywhere, impersonate identical. No rate limit seen at about 1 request/s.

## API: `POST https://xanime.me/z2/`

GraphQL, `Content-Type: application/json`, body `{"query": …, "variables": …}`. **Plain JSON is accepted and answered in plain JSON**: no cookie, no key.
The site's own client wraps it in AES-256-GCM: key = SHA-256 of a constant string in its JS bundle, body `{"v":1,"iv":<b64 12 bytes>,"ct":<b64 ciphertext+tag>}`,
answer in the same wrapper (implemented and tested both ways). If plain ever stops working, use the wrapper
(string today: `xanime-ph25-obfuscation-secret-key-2026`, function that returns it sits next to `name:"AES-GCM"`).

| what | query |
|---|---|
| search | `query($select: SearchAnime_Select){ get_q27(select:$select){ paging{total pages} items{ data{ ani_id info_title ani_id_mal al_id ep_total info_meta_year info_meta_type info_meta_rating_nsfw info_sou_counts{sub{downloaded} dub{downloaded}} info_alternative_titles{type title} } } } }`, `{"select":{"word":"frieren","size":20,"page":1,"sortby":"field_score"}}` |
| show | `query($id: String!){ get_q02(id:$id){ id data{ …same fields… } relations{ mal_id title relation ani_id year season } } }`  |
| episodes | `query($select: AnimesEpisodesList_Select){ get_q01(select:$select){ paging{total pages page init size} items{ data{ ep_id ep_index ep_sub_index ep_title sourcesNode_list{ data{ src_type src_name src_server souPath track{label kind default trackPath} jump{intro{start end} outro{start end}} } } } } } }`, `{"select":{"ani_id":"88514","init":60,"size":120,"page":1}}` |
| one episode | `query($select: Episodes_Select){ get_q07(select:$select){ id data{ ep_index sourcesNode_list{ data{ …as above… } } } } }`, `{"select":{"id":"<ep_id>"}}` (the key is `id`, not `ep_id`) |

- Server-side caps: `init` ≤ 60 (size of page 1), `size` ≤ 120 (later pages). One Piece = 11 requests. Page n ≥ 2 starts at `init + (n-2)*size + 1`.
- Ask for `sourcesNode_list` only where needed (the episode list can carry every stream URL).
- Same data is also in the pages (`/title/<ani_id>-<slug>/<ep_id>-episode-<n>`, Qwik JSON in `<script type="qwik/json">`); not needed.
- `ep_index` may have gaps (below). `ep_sub_index` is for x.5 episodes (not seen non-zero).

Our ids: show = `ani_id`, episode = `ep_id` (or `ani_id/ep_index`). Read `al_id`, then `ani_id_mal`; a missing `al_id` is an empty string, not null (Mushishi Zoku Shou 2: `al_id` "", MAL 24701).

## Library

`get_q27` total: **11,195 titles**. Four sampled pages of 50 (pages 1, 60, 120, 200 of 224): all 200 have sub files, 98 of 200 have a dub, `al_id` on 191 of 200
(95%), MAL on 174. 18 of 200 carry `info_meta_rating_nsfw`: drop those (or check AniList `isAdult`).
Airing: 135 titles "currently_airing"; new episodes land within a day or so (Tensei Goblin ep 9 uploaded today). The index note "no recently airing anime yet" is outdated.

| test show | result |
|---|---|
| One Piece (21) | `ani_id` 88514: **1180 sub, 1155 dub** |
| Frieren (154587) | 98604: 28 sub + dub (Vidplay, 720p, hardsub) |
| Frieren S2 (182255) | **two entries**: 94436 has the AniList id but only episodes 1 to 8 and 10 (9 missing, 10 dub only); 100016 "Sousou no Frieren 2nd Season" has **no ids** but all 10, sub and dub, 1080p, soft subs |
| Your Name (21519) | 90512: sub (hard, 720p) + dub |
| SPY x FAMILY Part 2 (142838) | 89119 "SPY x FAMILY Cour 2": 13, sub (mostly soft, up to 13 tracks) + dub |
| airing: Tensei Goblin dakedo Shitsumon Aru? (209219, home page) | 9 episodes, sub, 1080p, 11 languages in ASS and VTT |

Duplicate entries (like Frieren S2) mean the matcher should compare `ep_total`/downloaded counts between a title match and an id match.

## Video

`souPath` = `https://xanivsrcN.org/media/<s1v|s3v|s6v…>/<a>/<b>/a-master.m3u8?slug=…&e=…&s=…`. The signature is **not enforced**: the same URL without
query, and with a wrong `s`, also answers 200 (so `e` is no real expiry). Keep the query anyway, refetch `souPath` per request, in case this changes. Not IP-locked (also answered over our other IP family, and pages are cached for
everybody).

1. Master: relative variants `a-index-f1-v1-a1.ico` (best), `-f2-`, `-f3-` (file ending is a decoy). Many Vidplay copies have one variant (720p); others 1080p/720p/360p.
   `EXT-X-I-FRAME-STREAM-INF` lines point to `iframes-*.m3u8` (not requested).
2. Media playlist: relative segments `seg-<n>-f1-v1-a1.<css|png|jpeg|webp|gif|js|jpg>` (random decoy endings). Served as `video/mp2t`.
3. Segments are **plain MPEG-TS, 0 prefix bytes**, no `EXT-X-KEY`.

| `src_name` | subtitles | seen on |
|---|---|---|
| `Vidplay` | **hardsub** (no tracks; English lines burned in, checked by eye on Frieren and Your Name) | most older shows, sub and dub |
| `1` | soft VTT (Spy cour 2: up to 13 tracks), intro/outro filled | some |
| `HD-1` | soft VTT (English, "English (AI)"), intro/outro | some |
| `Vidstream-2` | soft **ASS + VTT**, 11 languages (Crunchyroll tracks, Erai-raws header), intro/outro | new airing shows |

`track[]`: skip `kind: "thumbnails"`; `label` like "English (CR English)"; prefer `.ass` over the `.vtt` twin. `default: true` marks English.
One Piece ep 1180 is Vidplay at 1080p/720p/360p.

| segment downloaded | ffprobe |
|---|---|
| Frieren 28 sub | h264 1280x720 + aac jpn, 11.55 s |
| Frieren 28 dub | h264 1280x720 + aac **eng** |
| One Piece 1180 sub | h264 1920x1080 + aac jpn |
| One Piece 1 dub (`HD-1`) | h264 1440x1080 + aac |
| SPY cour 2 ep 13 sub (`1`) | h264 1920x1080 + aac + timed_id3 |
| Frieren S2 ep 10 sub (`HD-1`) | h264 1920x1080 + aac + timed_id3 |
| Your Name sub | h264 1280x720 + aac jpn |
| Tensei Goblin 9 sub (airing) | h264 1920x1080 + aac jpn |

## Direct playback probe

| request | bare | ours | source Referer | CORS |
|---|---|---|---|---|
| master, variant, segment, VTT (`xanivsrcN.org`) | 200 | 200 | 200 | only `https://xanime.me` / `https://xanime.app` (reflected for those; no header for our origin) |

Same on plain and impersonate. **Needs the relay for CORS only**; no header has to be added. No video CDN is challenged.

## Ads, traps

No ad scripts needed by the API. Outgoing links pass an "are you sure" dialog. Nothing else seen.

## Kind

**host, but of copied files.** Every file sits on its own nginx storage as a static file (`ETag` in nginx mtime-size form, `Last-Modified` of a segment is one minute before the
row's `date_update`), the API has `downloaded` counters, tracks carry a `local` file name. The content was taken from others: names `Vidplay`, `HD-1`, `Vidstream-2`
and the `seg-N-f1-v1-a1` / `eng-2.vtt` naming match MegaPlay-style servers. It keeps working when those go down, and streams do not touch them.
Upstream id `xanime` (copies of `megaplay`/others; which one per file not verified).

## Scores

| library | reliability | subtitles | dub | ease | novelty | overall |
|---|---|---|---|---|---|---|
| 10 | 8 | 6 (hard on many, soft ASS/VTT on others) | 9 | 9 | 7 | 9 |

**Recommendation: build-host.** Best value of this batch: AniList/MAL ids, huge sub+dub coverage, no crypto. Mark `Vidplay` sub as hardsub and rank soft copies first.
