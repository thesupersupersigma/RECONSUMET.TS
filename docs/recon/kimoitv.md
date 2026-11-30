# KimoiTV: recon notes (2026-11-30)

**In plain English:** KimoiTV refuses our connection. Cloudflare answers error 1005, meaning the site's owner has banned the whole network
(internet provider) we come from. It is a flat refusal and not a challenge, so there is nothing to solve and we did not look for a way around it.
By its listings it would not be worth much anyway: 360p, hard-subbed, medium library, watermark. **Skip.**

| checked | result |
|---|---|
| `kimoitv.com/`, `/list/Anime.html`: plain, impersonate, curl (6 tries over the session) | 403, Cloudflare `error code: 1005` (network/ASN ban) |
| `https://www.kimoitv.com/` (the URL theindex lists) | TLS fails: the certificate is for another site (`admin.netbaku.com`) |
| `http://www.kimoitv.com/` (1 request) | 200 nginx + PHP, title "KimoiTV ~ KissTVSeries": TV series, K-dramas, movies, anime and cartoons, "MKV (HEVC)". Not behind Cloudflare |

The `www` host was not used any further: it has no valid certificate and using it would be walking around the owner's ban.

Not verified (nothing reachable): search, episode list, IDs, video hosts, subtitles, dub, whether the **video CDN** is blocked too.
From the index only: everythingmoe "Self-host, Hard-sub, easy download, low resolution, blocks some VPNs"; theindex "360p, no ads, watermark".
The description's MKV/HEVC files would not play in most browsers without conversion (inferred, not tested).

**Kind:** unknown (index claims host). **Scores:** library 4 (index only), reliability 1, subtitles 2 (index only), dub 0 (none claimed), ease 1,
novelty 3. **Recommendation: skip.** The solver would not help: 1005 is an address ban.
