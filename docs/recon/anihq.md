# AniHQ: recon notes (2026-11-30)

**In plain English:** AniHQ (formerly Anime-Stream) is a large WordPress site (about 6,100 shows, about 35,000 episode pages)
that uploads its own files, one sub and usually one dub per episode, to video hosts: VOE first, often Uqload and MixDrop
too. Nothing is challenged on the plain tier. All 22 VOE links we opened resolved (12 of them on random old episodes). The
picture is 720p with burned-in English subtitles. It is an easy source to build and its VOE extractor is worth having.

## Domain, protection, stability

- `anihq.cc` (Cloudflare, no challenge): **plain** tier. `anihq.org` answers 301 to `/home`, `anihq.to` no longer resolves. Home page 3/3 OK over about 40 minutes.
- The WordPress core API is blocked (`/wp-json/wp/v2/search` = Cloudflare 403); the theme's own API is open.
- **robots.txt:** `Disallow: /?s=` and `/search/` for everyone, and a full disallow for a list of bots by name that includes
  `ClaudeBot`, `node-fetch`, `axios`, `python-requests` and `HeadlessChrome`. We made a few dozen requests and used no headless browser; whether that list
  matters to us is the project owner's call. A source should use the JSON search below, not `/?s=`.
- Ads: two third-party ad scripts plus popunders on the page; none matter to an HTTP client.

## Endpoints (plain, no headers)

Theme: `kiranime_pro`. Titles are AniList-style romaji, one entry per AniList entry (split cours and seasons are separate).

| what | request | notes |
|---|---|---|
| search | `GET /wp-json/kiranime/v1/anime/search?query=<q>` | JSON `{result: "<html>"}`; per `<a href="…/anime-show/<slug>/">`: English title span, romaji title span, type, minutes. Up to 24 rows. "your name" finds `kimi-no-na-wa` first; "one piece" lists the series 4th, after movies |
| show | `GET /anime-show/<slug>/` | Native / Synonyms / English / Type / Episodes / Aired / Released Year. **Only the newest 10 episodes are linked** |
| episode list | any watch page, e.g. `GET /watch/<slug>-episode-1/` | **full list**: `<a href="/watch/…" class="episode-list-item" data-episode-search-query="1">` (One Piece: 1180 links, 480 KB page). Take the URL of one episode from the show page first, then read the list there |
| episode | `GET /watch/<slug>-episode-<n>/` | `data-embed-id="<b64 label>:<b64 embed url>"` per server; label = `Stream-1sub`, `Stream-2sub`, `Stream-1dub`, … |

- No AniList or MAL id anywhere: match on titles (romaji + English + synonyms + year + count, all on the show page).
- The slugs may contain percent-encoded symbols (`keroro-gunsou%e2%98%86`): keep them as given.

| test show | slug | episodes | servers on ep 1 |
|---|---|---|---|
| One Piece | `one-piece` | 1180 (newest aired) | voe sub + dub (ep 1180: sub only) |
| Frieren | `sousou-no-frieren` | 28 | voe sub + dub |
| Frieren S2 | `sousou-no-frieren-2nd-season` | not counted | voe sub + dub |
| Your Name | `kimi-no-na-wa` | 1 | voe sub + dub |
| SPY x FAMILY Part 2 | `spyxfamily-part-2` | 13 | voe sub + dub |
| airing (home page) | `tensei-kizoku-kantei-skill-de-nariagaru-3rd-season` | 10 | voe + mixdrop, sub |

**Library:** `sitemap-anime-1..4.xml` hold 6,137 distinct show URLs (a show URL may exist without episodes: not checked).
`sitemap-episode-1..18.xml`: 2,000 per full file, the odd one out 1,368, three files opened = about 35,000 episode pages. There is a "hentai" genre; the site is mainly regular anime.

## Is it a host?

**Host** (uploads to its own accounts on shared file hosts). Evidence: the file names inside the VOE player follow one scheme, the
site's own slugs ("Sousou no Frieren (Dub) Episode 001.mp4", "ONE PIECE Episode 1180.mp4", "Kimi no Na wa. Episode 01.mp4");
the same episode is uploaded to two or three hosts; no aggregator API behind it. Anyone could have encoded the files originally (no watermark seen).

## Servers

12 random watch pages from the sitemaps: VOE on 12/12, Uqload on 6/12, MixDrop on 4/12 (some pages have all three, for sub and dub).
**The `Stream-N` label does not tell the host:** Stream-1 was always VOE, but Stream-2 is Uqload on one page and MixDrop on the next, and Stream-3 can be MixDrop. Dispatch on the
embed URL's hostname. A **Stream-4** exists too (second check: Fool Night 12, sub + dub): `embedditch.st` (FileDitch), whose file answers with a JavaScript/WASM verification page
instead of the MP4: not usable, skip it (not tried further).

### VOE (`voe.sx`, upstream id `voe`): the main server

1. `GET https://voe.sx/e/<id>` → 747-byte page with `window.location.href = 'https://<rotating domain>/e/<id>'` (today
   `caseyseemavoid.com`). Take the last such URL.
2. `GET` it, following redirects (it goes through `/access/<token>?o=1` and sets cookies on the way; no cookies have to be carried, curl without a jar works too).
   DDoS-Guard header, no challenge on plain. **One of its cookies (`__ddg9_`) contains the visitor's IP: never record it in a fixture.**
3. `<script type="application/json">["…"]</script>` holds the config, obfuscated. Decode: ROT13 letters; delete the
   two-character markers `@$ ^^ ~@ %? *~ !! #&`; delete `_`; base64-decode; subtract 3 from every byte; reverse; base64-decode; JSON.
4. Fields: `source` (HLS master), `direct_access_url` (MP4), `title`, `captions` (was `[]` on all), `audio_languages`, `fallback` (`[{file, type:"mp4", label:"720"}]`: a plain progressive MP4 on the same node, byte ranges, any User-Agent, verified with ffprobe).
- Master on `<node>.cloudwindow-route.com/engine/hls2…/<id>_,n,.urlset/master.m3u8?t=…&s=…&e=14400&…&i=<first two IP octets>&asn=…`: one
  rendition, 720p (`n` on all 22). Segments are plain MPEG-TS (`47 40 00 10` at byte 0, no prefix), no encryption.
- **Expiry 4 h (`e=14400`); the link carries the client's /16 and ASN, so treat it as IP-locked** (`ipLocked: true`; enforcement not verified,
  we only have one address). Resolve on the machine that relays.
- Deleted/unknown id: HTTP 404.

### Uqload (`uqload.vc`, upstream id `uqload`)

`GET https://uqload.vc/embed-<id>.html` → one `p,a,c,k,e,d` block; unpacked: `sources:[{file:"https://strm5.uqload.vc/hls2/…_,l,n,.urlset/master.m3u8?t=…&e=14400&i=0.0…"}]`
(360p + 720p; also 1080p, `,l,n,h,`, on Bocchi the Rock Re:Re:, node `strm9`), TS from byte 0. The embed page carries the uploader id (`aff` cookie): the same on 3/3 embeds of different shows. `i=0.0`: not IP-locked. With a **foreign** Referer/Origin it answers **HTTP 200 with a 105-byte junk body** (not 403): send
`https://uqload.vc/` or nothing. CORS `*`. The site root gives curl a Cloudflare 403; embed pages are fine on plain.

### MixDrop (`mixdrop.ag` → `mxdrop.click`, upstream id `mixdrop`)

`GET https://mixdrop.ag/e/<id>` (redirects) → `p,a,c,k,e,d` block → `MDCore.wurl="//<node>.mxcontent.net/v2/<id>.mp4?s=…&e=…&_t=…"` (MP4 h264/AAC 720p,
moov first, 206 ranges, about 4.4 h until `e`). **The link is bound to the User-Agent that fetched the embed page** (other UA: 403), and a foreign Referer is 403;
no Referer or `https://mxdrop.click/` works. No CORS header.

### Direct playback (probe)

| request | host | bare | ours | source | CORS |
|---|---|---|---|---|---|
| master, variant, segment | `*.cloudwindow-route.com` (VOE) | 200 | 200 | 200 | `*` |
| master, segment | `strm5.uqload.vc` | 200 | 200 but 105-byte junk | 200 | `*` |
| mp4 | `*.mxcontent.net` | 200 plain | 403 | 200 plain | none |

VOE would pass CORS in a browser, but its link is made for the resolver's network: use the relay.

### Segments checked with ffprobe

VOE: Frieren 1 sub + dub, Frieren S2 1 sub, Your Name sub, SPY x FAMILY Part 2 1 sub, One Piece 1180 sub, One Piece 1 dub (960x720), airing show ep 10 sub: all h264 720p + AAC.
Second check, other shows: VOE Vinland Saga 5 sub + dub (different audio), Uqload Bocchi Re:Re: 1, MixDrop Ao no Hako S2 8 sub + dub and Hotel Inhumans S2 9: all decode.
Uqload: Devilman 24 (480x360 variant). MixDrop: Oji-san … 9 (720p, 1420 s).
Subtitles: **hardsub** English (seen in frames of Frieren 1 and the airing show; `captions: []` everywhere). everythingmoe says some shows are soft-subbed: none found in 22 links. The English audio of the dubs was labelled by VOE (`audio_languages: English` on Frieren 1), not listened to.

## Scores

library 9, reliability 8, subtitles 4 (hardsub), dub 8, ease 8, novelty 8; overall 8.

**Recommendation: build-host.** Extractors to write: `voe` (required), `uqload`, `mixdrop` (both small, share one unpacker). Not verified: rate limits, IP lock enforcement.
