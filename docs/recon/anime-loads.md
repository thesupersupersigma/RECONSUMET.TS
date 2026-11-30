# Anime-Loads: recon notes (2026-11-30)

**In plain English:** a German download site (Rapidgator and similar) with some VOE streams. Every link is behind the site's own captcha, and it also has an adult section. Skip.

| question | answer |
|---|---|
| alive / tier | `www.anime-loads.org`, 3/3 home loads 200, **plain**. DDoS-Guard: `/robots.txt` itself answers **403 with its JS challenge**, normal pages answer. Not pushed further |
| robots.txt | not readable (403 challenge), so its rules are unknown |
| Frieren 154587 | `/media/sousou-no-frieren`, releases with German or Japanese audio, German or English subtitles, some with English audio |
| One Piece 21 | `/media/one-piece` and others listed in search; not opened |
| English claim | listed on Frieren: audio English on 4 releases, English subtitles on 7 |
| servers | almost all downloads: Rapidgator (203 links), VOE (82), ddownload (33), one Streamtape |
| gate | every link sits in a `captcha-holder` (285 on the Frieren page): **stopped there**, no link was requested |
| upstreams | `voe` (we have it); the rest are premium download hosts |
| adds | nothing reachable. The home page title names an adult section: would need a filter |

**Recommendation: skip.** Overall 0.5.
