# AnimeFrenzy (animefrenzy.cc): recon notes (2026-11-30)

**In plain English:** AnimeFrenzy is a thin AniList-keyed front end that embeds two players we already read directly: FlixCloud (Re:Anime's
host) and MegaPlay. Nothing of its own. Skip.

| what | found |
|---|---|
| protection | none met, `plain` (Next.js). robots.txt allows everything |
| ids | AniList id in the URL: `/anime/<anilistId>`, `/watch/<anilistId>/<ep>`, so offset 0 |
| Frieren 154587 | yes: 1, 2, 28 |
| One Piece 21 | yes: 1, 1162 |
| server 1 | `flixcloud.cc/e/<id>?v=1..3` (in the page text) = **reanime / flixcloud** |
| server 2 | `megaplay.buzz` (named in the page text) = **megaplay** |
| stability | 5 of 5 watch pages 200 |
| adds | nothing. Small plus: one GET maps AniList id + episode to the FlixCloud embed id, which would be a way to reach FlixCloud if `reanime.to` is down |

Players themselves not resolved: both hosts are already covered by their own recon.

**Recommendation: skip** (possible backup index for FlixCloud ids).
