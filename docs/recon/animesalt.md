# AnimeSalt: recon notes (2026-11-30)

**In plain English:** AnimeSalt is the site whose player (`ravok.buzz`) AnimeDUB copies: multi-audio videos (Japanese, often English, Hindi, Tamil, Telugu) with soft subtitles. A full recon was
planned, but its robots.txt disallows AI crawlers (ClaudeBot by name), so we stopped after robots.txt and the home page. **Whether to go further is the user's decision.**

| question | answer |
|---|---|
| alive / tier | `animesalt.cx`, home page 200 once, **plain**, Cloudflare without a challenge |
| robots.txt | Cloudflare managed: `*` allowed (`ai-train=no`), then `ClaudeBot`, `anthropic-ai`, `Claude-Web`, `GPTBot` ... `Disallow: /`. Two requests made, none after |
| One Piece 21 | `/series/one-piece/` is linked on the home page (which episodes: not verified) |
| Frieren 154587 | not on the home page; search not used |
| Your Name 21519 | `/movies/your-name/` is linked |
| library | mixed: anime, plus western cartoons and Indian-TV shows. At least one borderline-adult title ("Overflow") and adult cartoons among them: would need a filter |
| upstream | own player `ravok.buzz` (id `animesalt`), segments `as-cdnNN.top`: **known only from [animedub.md](animedub.md)**, which resolved it (1080p, `jpn` + `eng` audio groups, SRT/VTT, ffprobe OK). Nothing resolved here |
| matches our list | no: `animesalt` (ravok) is not one of the upstreams we have. AnimeDUB's StreamRuby and upns too |

What it would add: a separate copy with JP + EN audio, and One Piece, Your Name, Attack on Titan, Hunter x Hunter, which AnimeDUB's small library may lack (One Piece and Your Name are
missing there for certain). Everything about its search, episodes and servers is **not verified**. Note that AnimeDUB's robots.txt has the same ClaudeBot block.

**Scores (from the two pages and animedub.md, low confidence):** library 3, reliability not measured, subtitles 7, dub 7, novelty 6; overall 4.

**Recommendation: skip** under the robots rule. It is the one site in this batch with an upstream worth having, so if the user (a person, not a crawler) wants it, it needs his explicit OK first.
