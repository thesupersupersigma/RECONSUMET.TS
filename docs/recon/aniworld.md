# AniWorld: recon notes (2026-11-30)

**In plain English:** a big German anime site. It really does have Japanese audio with **English subtitles** next to German dub and German subs, but no English dub on the two shows checked.
The links go through `/redirect/<id>`, which its robots.txt forbids to every bot, and they lead to generic file hosts, half of which we have. Skip.

| question | answer |
|---|---|
| alive / tier | `aniworld.to`, 3/3 home loads 200, **plain**. DDoS-Guard in front, no challenge seen |
| robots.txt | `Allow: /`, **`Disallow: /redirect/*`** for everyone. No `/redirect/` URL was opened |
| Frieren 154587 | `/anime/stream/frieren-beyond-journeys-end`, 28 episodes in season 1, `staffel-2` exists |
| One Piece 21 | `/anime/stream/one-piece`, page exists, episode 1 has servers |
| English claim | **English sub: yes** (`data-lang-key="2"`, "mit Untertitel Englisch", on episode 1 of both). **English dub: no** on both (only keys 1 German dub, 2 English sub, 3 German sub) |
| servers, all three languages | VOE, Doodstream, Filemoon, Vidmoly (One Piece 1 German dub: no Doodstream) |
| upstreams (by name, embeds not opened) | `voe`, `vidmoly` (we have both), `doodstream`, `filemoon`. English subs are probably burned in (everythingmoe says hard-sub: not verified) |
| numbering | German seasons ("Staffel"), so One Piece is split and would need its own mapping |
| adds | nothing for English dubs; English subs come from hosts we already read through other sites |

**Scores:** library 6, reliability 6, subtitles 3, dub 0 (English), ease 2 (robots), novelty 2; overall 2.

**Recommendation: skip.** Not checked: any embed, stream or segment.
