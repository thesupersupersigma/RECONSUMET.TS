# MKissa (AllAnime): recon notes (2026-11-30)

**In plain English:** MKissa (also AllManga, formerly AllAnime) is one of the biggest libraries, but its pages are an empty shell: everything comes from an API that answers only to a browser that
has passed Cloudflare's challenge. That is true for the new API (`api.mkissa.net`) and the old one (`api.allanime.day`), on both of our tiers. On top of it, episodes need a signed request, encrypted answers
and possibly a Turnstile captcha. Not usable without the solver, and fragile even then. Its video CDN is *not* behind a challenge, but without the API we can't learn the links.

Measured on tsss-server (Linux, home connection).

## Domains and protection

| domain | plain | impersonate | notes |
|---|---|---|---|
| `mkissa.to/anime` | 200 | 200 | SvelteKit shell, no catalog data in the HTML (3 tries OK) |
| `cdn.mkissa.net` | 200 for `/all/mk/_app/…` | same | JS bundle; `/` redirects to aws.amazon.com (decoy) |
| **`api.mkissa.net/api`** | 403 cf-challenge | 403 cf-challenge | **new main API** (v1 used `api.allanime.day`); 3 tries |
| **`api.allanime.day/api`** | 403 cf-challenge | 403 cf-challenge | old API host |
| `api-t.mkissa.net` | 500 "Worker threw exception" | 500 | not challenged; purpose not verified |
| `allmanga.to` | - | 200 (5.9 kB shell) | same site |
| `allanime.day` | - | redirect loop | **v1's ungated `/apivtwo/clock.json` host no longer answers normally** (only `/` tried) |
| `aln.youtube-anime.com`, `cdn.allanime.day` | - | redirect to aws.amazon.com on `/` | cdn.allanime.day / image hosts |
| `youtu-chan.com`, `isekai2nd.com` | 200 | 200 | camouflage "games and anime news" blogs on which the JS hosts the real play pages |
| `filelotion.fyi` | 200 | 200 | fake file-host front page ("frontend-only, mocked"); the JS uses `filelotion.fyi/embed?animeiframe=…` as episode iframe |
| `nexanime.app` | - | 200 | sister site, not explored |
| `allanime.to` | - | timeout | |

## What the bundle shows (read as text)

- GraphQL at `https://api.mkissa.net/api`, persisted queries, `extensions.aaReq`, headers `x-build-id` **and a new `x-aa-boot`** (bound to build id, epoch, key group, referer host and "content lane"),
  encrypted replies (`tobeparsed`, AES-GCM).
- v1's scheme is dead as written: `window.__aaCrypto` is gone from the homepage, the bundle is now string-array obfuscated and pins `JSON.parse` from a hidden iframe against tampering.
- Captcha: `VITE_CAPTCHA_PROVIDER: "turnstile1"`, endpoint `<api>/captcha/turnstile`. When it triggers: not verified.
- The page description now says "Streaming is not available on this site": playback was moved to the blog domains above.

So even a solver that clears Cloudflare would still have to redo the signing for every build, and could meet the Turnstile captcha.

## Video hosts

| server | host | upstream | what we saw |
|---|---|---|---|
| Yt-mp4 (own files) | `tools.fast4speed.rsvp` | `allanime` | 401 JSON `{"code":"unauthorized"}`, no Cloudflare challenge, for a v1-style unsigned path with Referer allmanga.to, mkissa.to and youtu-chan.com: links are now tokenized |
| Mp4 | `mp4upload.com` | `mp4upload` (AllAnime's uploads) | plays; reachable through `dl.anisnatch.ru` by MAL id, see `anisnatch.md` |
| Default / Luf / Ok / Uni / Vn / Sw | old internal links and third-party hosts | - | not verified |

Nothing from the API could be verified: search, ids (v1: AniList + MAL ids are exposed), library size, sub/dub, test shows, segments: **not verified**.
Video CDN challenged: **no** (but tokenized).

## Scores

| library | reliability | subtitles | dub | ease | novelty | overall |
|---|---|---|---|---|---|---|
| 9 (v1) | 2 | 3 | 7 (v1) | 1 | 6 | 2 |

Library, dub and subtitles scores are from v1 and the index, not verified today. Kind: mixed (own files plus third-party hosts; index and v1, hosting not verified).

**Recommendation: skip for now** (solver candidate, last in line): challenge + signing that changes with every build + captcha. Its mp4upload files are reachable through AniSnatch's download pages.
