# 0neko — recon notes (2026-11-30)

**In plain English:** 0neko's default server, "Neko", is its own: fansub releases (video plus styled ASS subtitles in up
to 26 languages) kept as attachments in Discord, with playlists served by the site's own API and keyed by AniList id. No
key, no crypto, no headers. The library is small: the airing season, some of the season before and a few other shows.
Japanese audio only, 720p for nearly everything. The site's other servers are scrapers of other sites and are left out.

## API (`https://sh.0neko.cc`, plain tier, no headers)

| what | request | notes |
|---|---|---|
| show | `GET /series/<anilistId>` | `title`, `titleEnglish`, `episodes[]` (`episode`, `duration`, `subs`, …). 404 `{"error":"series not found"}`; 200 with no episodes (191656) = announced, nothing uploaded: no match |
| master | `GET /watch/<anilistId>.<ep>.m3u8` | 404 `{"error":"episode not available"}`. Variant `<anilistId>.<720p>.<ep>.m3u8`, segments on `cdn.discordapp.com` |
| subtitles | `GET /subs/<anilistId>.<ep>.json` | `subtitles[]` (`lang` = ISO 639-2, `title` like `CR_Portuguese(Brazil)`, `default`, `url` on `cdn.discordapp.com`) and `fonts[]` |
| health | `GET /health` | `{"ok":true}` |

`https://beta.0neko.cc/backend.json` names the API host (`neko`); it is hardcoded here. No search and no list on the site.

Our ids: show = AniList id, episode = `<anilistId>/<ep>`. Entries follow AniList and are numbered from 1 (sequels and
later cours too). The list can have holes (213068 has no episode 6).

Not used: the fonts (`https://sh.0neko.cc/fonts/<sha256>`, no field for them in `Subtitle`; the ASS names them, a player
without them falls back to its own font).

## Video

MPEG-TS from byte 0 (H.264 + AAC, no encryption, no disguise bytes; the content type says `text/vnd.trolltech.linguist`,
which the relay corrects). 4.4 to 7 Mbit/s for 720p: heavy for a small upload link. A few episodes (207329 ep 1) also have
1080p (13.7 Mbit/s) and 480p.

## Expiry (measured 2026-11-30)

Segment and subtitle links are signed (`?ex=…&is=…&hm=…`, hex seconds) for 24 h, then Discord answers 404 (an altered
`ex`: 404 too). They are **not** fresh on each call: the API hands out stored ones and sets the edge cache
(`s-maxage`) to the time left minus 6 h. Over 20 playlists and subtitle lists had between 6.8 and 23.9 h left. So a link
has **at least about 6 h** left when handed out (inferred from `s-maxage`; 6.8 h is the lowest seen). The relay's child
links live 6 h too (`RELAY_CHILD_TTL_MIN` 360), so nothing has to be set. A relay with a longer child lifetime can hand
out segments that die before their token.
Not IP-locked. Subtitle links sit in the `getStreams` result itself: don't cache it for more than a few hours.

## Protections

Cloudflare without a challenge, no rate limit met at 1 request/s. The files live in someone's Discord channels: a takedown
there ends the whole library at once (the API would go on listing it).
