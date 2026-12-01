# 9animstv: recon notes (2026-11-30)

> **Dropped in the build (2026-12-01).** It works (Abyss serves plain whole MP4s, no relay feature needed), but too slowly to watch: 4 MB reads
> through `*.trycloudflare.com` tunnels gave mostly under 2 Mbit/s for One Piece 1180 at 1080p (needs 3.6) and about 0.7 for episode 1000 at
> 720p (needs 1.5); only the newest uploads were fast. Its library lacks Frieren, SPY x FAMILY and Your Name, there are no dubs, a logo is
> burned in, and robots.txt disallows ClaudeBot. Newer files also have a fast direct copy whose first 65,536 bytes are AES-256-CTR encrypted: a
> range-aware relay feature would be needed, and it would not help anything older than about October 2026.

**In plain English:** 9animstv.to borrows the 9anime name ("9anime - Watch Anime online"), but it is a small independent WordPress
site that encodes its own videos: every file is titled and watermarked "9animstv.to". About 259 shows and 4,450 episodes, 480p to 1080p, English hardsub,
no dub found. All videos sit on one host, Abyss (abyssplayer.com, formerly Hydrax), whose encryption we worked out and tested. The site is easy,
the extractor is the valuable part: other sites use Abyss too.

> **Brand clone warning.** The name imitates 9anime; it is not related. We used plain requests only and ran none of its scripts. Do the same, and don't let users sign in there.

## Domain, protection, stability

`9animstv.to` (Cloudflare, no challenge), **plain** tier, 4/4 loads OK. robots.txt is Cloudflare's managed one: `*` allowed, AI training crawlers (ClaudeBot among them) disallowed.

## Endpoints (plain, no headers; theme `dramastream`)

| what | request | notes |
|---|---|---|
| search | `GET /?s=<q>` | `<a href="https://9animstv.to/watch/<slug>" itemprop="url" title="…">`. Romaji titles mostly. One result page for our queries |
| show | `GET /watch/<slug>` | alt titles, `Released`, `Season`, `Status`, `Type`; whole list on one page: `<li data-index><a href="/watch/<ep-slug>"><div class="epl-num">1180</div>…` (One Piece 1180 rows) |
| episode | `GET /watch/<ep-slug>` | one `<iframe src="https://abyssplayer.com/<slug>">`. One Piece episode pages are 1.1 MB |
| library | `GET /wp-sitemap-posts-series-1.xml`, `wp-sitemap-posts-post-{1,2,3}.xml` | 259 series, 2000 + 2000 + 453 episode posts |

- Episode slugs are not derivable from the show slug (`ao-ashi-season-2` → `anime-ao-ashi-season-2-episode-9`; some end in `-2` or `-end`): read them from the show page.
- No AniList/MAL ids. No dub in the titles or slugs we saw.

| test show | found |
|---|---|
| One Piece | `anime-one-piece`, 1180 episodes (newest aired) |
| Frieren, Frieren S2, SPY x FAMILY, Your Name | **not in the library** |
| airing (home page) | `ao-ashi-season-2` ep 9, `dragon-ball-super-beerus` ep 8 |

## Is it a host?

**Host:** it uploads to its own Abyss account (`user_id` is the same on the embeds), titles are `[9animstv.to] One Piece - 1180 (1080p).mp4`, and a logo
plus "For More anime … visit our web site: 9animstv.to" is burned into the picture.

## Server: Abyss (`abyssplayer.com`, upstream id `abyss`)

Reimplemented and verified on 4 episodes; no script was executed, only read.

1. `GET https://abyssplayer.com/<slug>` (no Referer needed; any Referer also gets the same page) → inline `const datas = "<base64>"`. Base64-decode (as latin1) → JSON
   `{slug, md5_id, user_id, media}` (`media` is a binary string).
2. **Cipher** everywhere: AES-256-CTR, key = the 32 ASCII characters of `md5hex(passphrase)`, IV/counter = the first 16 of those characters, 128-bit counter.
3. `media` decrypts with passphrase `` `${user_id}:${slug}:${md5_id}` `` → JSON `{mp4:{sources:[{label, res_id, size, codec, sub, path?, url?, partSize?}], domains:[], fristDatas:[]}}`
   (labels seen: 480p, 720p, 1080p, all h264). The player also knows an `hls` form: not seen here.
4. **Easiest URL, one whole MP4 per quality:** domain = the entry of `domains` that contains the source's `sub` (the player falls back to `domains[size % domains.length]`);
   plain path = `` `/mp4/${md5_id}/${res_id}/${size}?v=${slug}` ``; token = `btoa(btoa(encrypt(path)))` with all `=` stripped after each btoa;
   URL = `` `https://${domain}/sora/${size}/${token}` ``.
   - **Trap:** the passphrase of this token is the *number* `size`, and their md5 library hashes a number as the bytes of its digit **values**
     (`131613334` → bytes `01 03 01 06 …`), not as ASCII. So key = `md5hex(Buffer.from([...String(size)].map(Number)))`. With a normal md5 the answer is 404.
   - Answers 302 to `https://<four words>.trycloudflare.com/sora/…` (a new random tunnel each time), then 206 `video/mp4`, plain unencrypted MP4, moov first, byte ranges fine (also at 100 MB).
     Second check (Black Torch 9, 480p/720p/1080p): 10/10 small range requests OK in about 1 s, with or without a Range header. First check, 9 requests: 7 OK, one 30 s timeout, one broken body (One Piece 1180 480p / One Piece 1 1080p), so allow a retry.
   - Keep the `/sora/` URL as the stream URL and follow the redirect per request. Egress must allow `*.sssrr.org` and `*.trycloudflare.com`.
5. Alternatives (what the site's service worker really uses):
   - *chunks:* path `` `/mp4/${md5_id}/${res_id}/${size}/2097152/${i}` `` (no `?v`), same token → 2 MiB piece i, unencrypted, straight from `sssrr.org`. Steadier (6 of 7, one timeout).
   - *R2 file*, when a source has `path` and `url`: `` `${url}/${path}` `` (parts `path`, `path1`, `path2`… of `partSize` when `partSize` > 0: read from the code, not tested).
     **Exactly the first 65,536 bytes are encrypted**: same cipher, passphrase = the last path component (`cfa1….129082683.3`). The rest is plain MP4. Checked by entropy and decode.
   - `fristDatas` (`….fd`, first 4-6 MB) use the same rule: not tested.

**Needs `Referer: https://abyssplayer.com/`** on `sssrr.org`: without it, or with ours or the site's, Cloudflare 403. No User-Agent rule found. **Never send `Origin`:** on the `/sora/` URL even `Origin: https://abyssplayer.com` with the right Referer gives 404 after the redirect (Referer alone: 206).

| request | bare | ours | `abyssplayer.com` Referer | CORS |
|---|---|---|---|---|
| chunk on `*.sssrr.org` (both tiers) | 403 | 403 | 200 | `*` |
| R2 file on `*.sssrr.org` | 403 | 403 | 206 | `*` |

No browser could play it directly (the Referer); relay needed. IP lock: none visible in the link; expiry: none visible; neither verified.
ffprobe, second check: Black Torch 9 `/sora/` 480p, 720p and 1080p decode; watermark seen. Same `user_id` on 4/4 shows.
ffprobe: One Piece 1180 480p chunk (854x480), One Piece 1 480p file and chunk (640x480), Ao Ashi S2 9 480p R2 file decrypted and decoded (210 frames), 720p whole files answered 206: h264 + AAC.
**Hardsub** English plus watermark (seen in the frames).

Ads: the Abyss page opens popunders and redirects to abyss.to when opened outside an iframe; irrelevant to us.

## Scores

library 3, reliability 6, subtitles 3, dub 0, ease 6 (site 9, extractor 4), novelty 6; overall 4.5.

**Recommendation: build-host, low priority.** It adds One Piece complete in up to 1080p and an `abyss` extractor that AniMotvslash, AnimeSalt and others can reuse. The burned-in advertising text is a real drawback.
