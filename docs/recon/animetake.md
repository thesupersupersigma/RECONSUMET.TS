# AnimeTake (animetake.tv): recon notes (2026-11-30)

**In plain English:** AnimeTake's listing pages are open, but every watch page answers a Cloudflare challenge, so we could not see where its
videos come from. We stopped there. Skip.

| what | found |
|---|---|
| protection | home, `/animelist/`, `/search/?search=` : 200 on `plain`. `/watch/<episode id>/` : **403, Cloudflare managed challenge** ("Just a moment..."), 2 of 2 episodes. Impersonate not tried (it is a challenge page: stop) |
| robots.txt | `Disallow` for everyone on `/anime`, `/watch-online`, `/redirect`; CCBot and a few others banned completely. Show pages were therefore not opened |
| Frieren 154587 | listed: `/anime/frieren-beyond-journey-s-end/`, and season 2 separately (search result) |
| One Piece 21 | listed: `/anime/one-piece/` (search result) |
| ids | own slugs, no AniList / MAL ids seen: title matching needed |
| catalogue | currently airing shows and donghua, up to date on the home page |
| upstream | unknown (behind the challenge) |

**Recommendation: skip.** Watch pages would need the solver tier, robots.txt keeps bots out of the show pages, and nothing suggests an upstream we lack.
