# Animeverse: recon notes (2026-11-30)

**In plain English:** animeverse.to is switched off. The domain still points at Cloudflare and a LiteSpeed web server, but that server
answers "404 Not Found" for everything, so there is no site, search or video to look at. **Skip.**

| checked | result |
|---|---|
| `/` plain, impersonate, curl (5 tries over the session) | 404, LiteSpeed's own stock page; no challenge |
| `www.`, `/home`, `/index.html`, `/anime`, `/browse`, `/sitemap.xml` | the same 404 |
| `/robots.txt` | 200, only Cloudflare's generated text |

theindex lists it (subs, 1080p, "self-hosted"); none of that can be checked now, so kind = **unknown**. No redirect to a new domain.
A re-check in some months costs one request. Sites with similar names (hindianimeverse.org) are unrelated as far as we know (not verified).

**Scores:** all 0. **Recommendation: skip.**
