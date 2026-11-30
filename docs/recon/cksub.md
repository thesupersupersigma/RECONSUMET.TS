# CKSub / Donghua4K: recon notes (2026-11-30)

**In plain English:** `cksub.org` only redirects to `donghua4k.net`, a Chinese-animation site. Its robots.txt tells AI crawlers (ClaudeBot by name) to stay away, so we stopped after the home page.

| question | answer |
|---|---|
| alive / tier | `cksub.org` 301 to `donghua4k.net`; home page 200 once, **plain**, Cloudflare without a challenge |
| robots.txt | Cloudflare managed: `*` allowed with `ai-train=no`, `ClaudeBot`, `anthropic-ai`, `Claude-Web` and many others `Disallow: /`. Two requests made (robots.txt, home), none after |
| content | the home page lists only donghua (Perfect World 279, Soul Land 2 164, Renegade Immortal ...) |
| Frieren 154587, One Piece 21 | neither name on the home page; search not used |
| servers, upstreams, stability | not verified |

The shows on its home page overlap with AnimeKhor and with KotoPlay (see [animekhor.md](animekhor.md)).

**Recommendation: skip** (robots.txt, and donghua only). Overall 1.
