# anidb.app: recon notes (2026-11-30)

**In plain English:** the streaming site is gone. The domain now sends every path to `anilab.so`, a landing page for an
Android app ("Anilab2"), and the old video host `hls.anidb.app` no longer exists in DNS. Nothing to build. (Unrelated
to the AniDB database at anidb.net.)

| request | result |
|---|---|
| `https://anidb.app/`, `/anime`, `/api/`, `/search` | **302 → `https://anilab.so/`** for every path, 4+ tries over about 20 min. No challenge any more (v1 saw a 403 fingerprint gate) |
| `https://www.anidb.app/` | 301 → `http://anidb.app/` |
| `https://hls.anidb.app/` | does not resolve (the v1 playlist host) |
| `https://anilab.so/` | 200, static page (last modified 2026-08-02) that advertises an Android APK, canonical `www.anilab2.app`. No catalog, search, player or web API on it |
| `https://www.anilab2.app/` | 301 → `anilab2.app`, not followed (same APK landing) |
| `anidb.to` | 404, 10 bytes: unrelated/empty |

Tier: plain (impersonate the same). Kind: unknown (no video left to inspect). The app's API was not looked at: it would
mean taking an APK apart, out of scope. The index lists Anilab separately as `anilab.to`, which redirected to an ad tracker in
the index check, so avoid it.

## Scores

| library | reliability | subtitles | dub | ease | novelty | overall |
|---|---|---|---|---|---|---|
| 0 | 0 | 0 | 0 | 0 | 0 | 0 |

**Recommendation: skip.** Dead.
