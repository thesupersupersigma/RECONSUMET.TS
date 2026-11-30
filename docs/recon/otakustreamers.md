# Otaku-Streamers: recon notes (2026-11-30)

**In plain English:** Otaku-Streamers is an old community site that hosts its own library, but every page that lists or
plays anime is behind an account. We don't log in, so there is nothing to build here.

## What we saw

- `otaku-streamers.com` (Cloudflare, no challenge on plain) → the home page redirects to `/mobile/`, a landing page for its
  Android app ("Twenty thousand episodes … since 2008"). `beta.otaku-streamers.com` redirects to the same page. Impersonate and
  a desktop browser User-Agent get the same.
- `/anime`, `/search`, `/calendar` → 302 to `/login?return=…`. `/sitemap.xml` 404.
- The login page offers username/password, Discord and Google, with a **Cloudflare Turnstile** widget.
- 5 tries over 20 minutes, same result. No account was created, no login tried.
- Library (site's own claim): about 20,000 episodes. AniList/MAL ids, servers, video CDN, subs, dub: **not verified** (behind the login). The index says hardsub, self-hosted,
  doesn't scrape other sites.

## Scores

library 5 (claimed) · reliability 0 for us · subtitles, dub: unknown · ease 0 · novelty unknown. Overall 0.

**Recommendation: skip** (login + Turnstile).
