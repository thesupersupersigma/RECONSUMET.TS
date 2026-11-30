# AniXo: recon notes (2026-11-30)

**In plain English:** AniXo is a front end for MegaPlay under four names. Every player it offers is a MegaPlay relay or a copy of MegaPlay's files. Nothing to build.

| | |
|---|---|
| domains | `anixo.live` (200, plain), `anixo.online` (script redirect to .live), `anixo.cfd` per the index. Own embeds: `anixo.buzz`, `vidcloud.sbs` (not AnimeX's `vidcloud.se`), `megaup.buzz` (owner not verified) |
| protection | none on the pages (2 tries 200). `zoko.anixo.online` and `cdn.anixo.online`: no answer. robots.txt names no AI crawler (blocks rights-holder bots; `/watch/`, `/api/` for all): embeds only were read |
| embed by AniList id | `/embed/ani/<anilistId>/<ep>/<sub\|dub>` (`vidcloud.sbs`, `megaup.buzz`), `/embed/ani/<id>/<ep>?track=sub&server=1` (`anixo.buzz`) |
| Frieren 154587 / One Piece 21 | yes / yes (`megaup.buzz`: One Piece 1 dub; episode 1150 sub answers a source list too, not downloaded) |

| server on the site | upstream | evidence |
|---|---|---|
| 1 VidCloud `vidcloud.sbs` | `megaplay` (not byte-checked) | same player code and "Sora" server as anixo.buzz, the same 9 subtitle labels as MegaPlay, intro 0-89 as MegaPlay |
| 2 AniXo `anixo.buzz` | `megaplay` | its JSON says "scraper relay for megaplay.buzz and anikototv"; Frieren 1 segment byte-identical (md5) to MegaPlay's |
| 3 MegaUp `megaup.buzz` | `megaplay` (files re-hosted on the TikTok image CDN, 252-byte PNG header, like MegaPlay's HD-1) | after the header, Frieren 1 sub and One Piece 1 dub are byte-identical (md5) to MegaPlay's, same segment list |
| 4 | `megaplay.buzz` itself | code |
| downloads | `kwik` via `mapper.nekostream.site` ("Kiwi") | code only |

MegaUp's playlists (`*.goembed.site`) and subtitles (`*.lundtv.cfd`) are on hosts of their own, so it might survive a MegaPlay outage, but MegaPlay HD-1 uses the same CDN and the playlist URL is a
sealed token. Not worth a source. Its intro/outro times differ from MegaPlay's (One Piece: 195-285 vs 31-111): do not use them.

**Recommendation: skip** (MegaPlay). Overall 2. Not verified: other shows, whether MegaUp stays up when MegaPlay is down.
