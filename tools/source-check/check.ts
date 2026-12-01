// Acceptance check for one source, live: AniList id → match → episode → streams → real playback through a local relay
// (ffmpeg decodes a few seconds of it) → subtitles downloaded. Needs `pnpm build` (the relay runs from dist) and ffmpeg.
//
//   node tools/source-check/check.ts <source-id> <anilistId>:<episode>[:dub] [more cases…] [--json] [--all-servers]
//
// The source is loaded from packages/core/src/sources/<id>/index.ts, whether or not the registry knows it yet.
import { execFile } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs, promisify } from 'node:util'
import { createAniList } from '../../packages/core/src/anilist/client.ts'
import { FileCatalogStore } from '../../packages/core/src/catalog/file-store.ts'
import { createFetcher } from '../../packages/core/src/fetch/index.ts'
import { createMatcher, type MappingStore } from '../../packages/core/src/match/index.ts'
import { allHostRules } from '../../packages/core/src/sources/registry.ts'
import type { SourceDefinition } from '../../packages/core/src/sources/types.ts'
import { sealToken, streamToken, subtitleToken } from '../../packages/core/src/token.ts'

const run = promisify(execFile)
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { json: { type: 'boolean' }, 'all-servers': { type: 'boolean' } },
})
const [id, ...cases] = positionals
if (!id || !cases.length) throw new Error('usage: check.ts <source-id> <anilistId>:<episode>[:dub] …')

const mod = (await import(`../../packages/core/src/sources/${id}/index.ts`)) as Record<string, unknown>
const def = Object.values(mod).find((x): x is SourceDefinition => !!x && typeof x === 'object' && 'hostRules' in x)
if (!def) throw new Error(`packages/core/src/sources/${id}/index.ts exports no SourceDefinition`)

const fetcher = createFetcher({ rules: [...allHostRules(), ...def.hostRules] })
const data = new URL('../../data', import.meta.url).pathname
if (!existsSync(`${data}/catalog.json`)) throw new Error(`no catalog in ${data} (pnpm reconsumet catalog update)`)
const anilist = createAniList({ fetcher, dir: data })
const memory = new Map<string, Parameters<MappingStore['set']>[0]>()
const store: MappingStore = {
  override: async () => undefined,
  get: async (s, a) => {
    const result = memory.get(`${s}:${a}`)
    return result && { at: Date.now(), result }
  },
  set: async (r) => void memory.set(`${r.sourceId}:${r.anilistId}`, r),
}
const matcher = createMatcher({ media: anilist.media, catalog: new FileCatalogStore(data), store })
const source = def.create(fetcher)

// a relay on localhost, running the built code; tokens are sealed the way the API does it
const SECRET = randomBytes(32).toString('hex')
const relayRequire = createRequire(new URL('../../packages/relay/package.json', import.meta.url))
const { serve } = relayRequire('@hono/node-server') as typeof import('@hono/node-server')
const { createRelay } = (await import(
  '../../packages/relay/dist/relay.js'
)) as typeof import('../../packages/relay/src/relay.ts')
const { loadConfig } = (await import(
  '../../packages/relay/dist/config.js'
)) as typeof import('../../packages/relay/src/config.ts')
const relay = createRelay(loadConfig({ RELAY_SECRET: SECRET, RELAY_IP_MBPS: '10000', RELAY_MAX_STREAMS_PER_IP: '64' }))
let base = ''
const server = await new Promise<ReturnType<typeof serve>>((resolve) => {
  const s = serve({ fetch: relay.app.fetch, port: 0, hostname: '127.0.0.1' }, (i) => {
    base = `http://127.0.0.1:${i.port}/r`
    resolve(s)
  })
})
const url = (token: Parameters<typeof sealToken>[0], ext: string) => `${base}/${sealToken(token, SECRET)}.${ext}`
const HOUR = 3_600_000

/** 8 s from `at`. The start alone proves little: some sites store only the first segment of an episode. */
async function decode(u: string, audioLang?: string, at = 0, needAudio = true) {
  const { stderr } = await run(
    'ffmpeg',
    [
      '-v',
      'info',
      '-hide_banner',
      ...(u.endsWith('.m3u8') ? ['-protocol_whitelist', 'file,http,tcp,crypto', '-allowed_extensions', 'ALL'] : []), // HLS-only
      '-analyzeduration',
      '30M', // some files carry the audio seconds behind the picture
      '-probesize',
      '50M',
      ...(at ? ['-ss', String(at)] : []),
      '-t',
      '8',
      '-i',
      u,
      '-map',
      '0:v:0',
      '-map',
      audioLang ? `0:a:m:language:${audioLang}` : needAudio ? '0:a:0' : '0:a:0?', // the sub/dub track the player would select
      '-f',
      'null',
      '-',
    ],
    { timeout: 240_000, killSignal: 'SIGKILL', maxBuffer: 8 << 20 },
  )
  const stream = (k: string) =>
    stderr.match(new RegExp(`Stream #\\S+.*?: ${k}: .*`))?.[0].replace(/^Stream #\S+\s*/, '')
  const frames = Number(
    stderr
      .match(/frame=\s*(\d+)/g)
      ?.pop()
      ?.match(/\d+/)?.[0] ?? 0,
  )
  const [h = 0, m = 0, s = 0] = (stderr.match(/Duration: (\d+):(\d+):(\d+)/) ?? []).slice(1).map(Number)
  return { video: stream('Video'), audio: stream('Audio'), frames, seconds: h * 3600 + m * 60 + s, ok: frames > 100 }
}

const lines = async (x: string) => (await (await fetch(x)).text()).split('\n').map((l) => l.trim())
async function mediaLines(u: string) {
  const list = await lines(u)
  if (!list.some((l) => l.startsWith('#EXT-X-STREAM-INF'))) return list
  return lines(new URL(list.find((l) => l && !l.startsWith('#')) ?? '', u).href)
}
/**
 * Six segments from the middle as a playlist of their own: what hls.js fetches after a seek. (ffmpeg's own seek can't do
 * it: version 4.4 reads fMP4 playlists to the end, and for TS it takes the parameter sets from the first segment, which
 * hides files whose later segments have none.)
 */
async function decodeMiddleSegments(u: string) {
  const list = await mediaLines(u)
  const segments = list.filter((l) => l && !l.startsWith('#')).length
  const abs = (l: string) =>
    l.startsWith('#') ? l.replace(/URI="([^"]+)"/, (_, x) => `URI="${new URL(x, u).href}"`) : new URL(l, u).href
  const from = Math.max(0, Math.floor(segments / 2) - 3)
  const out = [
    '#EXTM3U',
    '#EXT-X-VERSION:7',
    '#EXT-X-TARGETDURATION:60',
    `#EXT-X-MEDIA-SEQUENCE:${Number(list.find((l) => l.startsWith('#EXT-X-MEDIA-SEQUENCE:'))?.split(':')[1] ?? 0) + from}`,
  ]
  const state: Record<string, string> = {} // the key and init segment in force
  let i = 0
  for (const l of list.filter(Boolean)) {
    if (/^#EXT-X-(KEY|MAP):/.test(l)) state[l.split(':')[0] as string] = abs(l)
    else if (l.startsWith('#EXTINF') && i >= from && i < from + 6) out.push(...Object.values(state), l)
    else if (!l.startsWith('#') && i++ >= from && i <= from + 6) out.push(abs(l))
  }
  const file = join(await mkdtemp(join(tmpdir(), 'source-check-')), 'middle.m3u8')
  await writeFile(file, [...out, '#EXT-X-ENDLIST', ''].join('\n'))
  return decode(file, undefined, 0, false) // a video-only variant: its audio group was decoded from the start
}

async function subtitle(u: string, format: string) {
  const res = await fetch(u)
  const text = (await res.text()).replace(/^﻿/, '').trimStart()
  const valid =
    format === 'ass' ? /^\[Script Info\]/i.test(text) : format === 'srt' ? /^\d+\s/.test(text) : /^WEBVTT/.test(text)
  return res.ok && valid && text.length > 200
    ? 'ok'
    : `HTTP ${res.status}, ${text.length} chars, starts "${text.slice(0, 20)}"`
}

const results = []
let failed = false
for (const c of cases) {
  const [a = '', e = '', audioRaw] = c.split(':')
  const audio = audioRaw === 'dub' ? 'dub' : 'sub'
  const row: Record<string, unknown> = { case: c }
  results.push(row)
  try {
    const r = await matcher.resolveEpisode(Number(a), Number(e), source)
    row.match = `${r.match.showId} "${r.match.title ?? ''}" conf ${r.match.confidence} offset ${r.match.episodeOffset}`
    row.reasons = r.match.reasons.join('; ')
    const show = await source.getShow(r.match.showId as string)
    const ep = show.episodes.find((x) => x.number === r.sourceEpisode)
    row.episodes = `${show.episodes.length} listed; ep ${r.sourceEpisode} ${ep ? `(id ${ep.id}, sub ${ep.sub}, dub ${ep.dub})` : 'NOT LISTED'}`
    if (!ep) throw new Error('episode not listed by getShow')
    if (source.episodeId(r.match.showId as string, r.sourceEpisode) !== ep.id)
      throw new Error('episodeId() ≠ the listed id')
    const { servers } = await source.getStreams(ep.id, { audio })
    if (!servers.length) throw new Error('no servers')
    const rows = []
    for (const sv of values['all-servers'] ? servers : servers.slice(0, 1)) {
      if (!source.upstreams.includes(sv.upstream)) throw new Error(`upstream "${sv.upstream}" not in source.upstreams`)
      const out: Record<string, unknown> = { name: sv.name, upstream: sv.upstream, intro: sv.intro, outro: sv.outro }
      rows.push(out)
      try {
        const st = sv.streams[0]
        if (!st) throw new Error('no streams')
        out.flags = {
          type: st.type,
          quality: st.quality,
          ipLocked: !!st.ipLocked,
          tier: st.tier,
          skip: st.skip,
          dash: st.dash,
          audioLang: st.audioLang,
        }
        out.play = await decode(
          url({ ...streamToken(st, source.id), e: Date.now() + HOUR }, st.type === 'hls' ? 'm3u8' : 'mp4'),
        )
        if (!(out.play as { ok: boolean }).ok) throw new Error('too few frames decoded')
        const { seconds } = out.play as { seconds: number }
        const u = url({ ...streamToken(st, source.id), e: Date.now() + HOUR }, st.type === 'hls' ? 'm3u8' : 'mp4')
        const middle =
          st.type === 'hls'
            ? await decodeMiddleSegments(u)
            : await decode(u, st.audioLang, Math.max(60, Math.floor(seconds / 2)))
        out.middle = `${middle.frames} frames at ${Math.floor(seconds / 2)} of ${seconds} s`
        if (middle.frames < 40) throw new Error(`the middle does not play (${out.middle})`)
        const subs = []
        for (const s of sv.subtitles.slice(0, 2))
          subs.push(
            `${s.lang}/${s.format}${s.default ? '*' : ''} ${await subtitle(url({ ...subtitleToken(s.url, st, source.id), e: Date.now() + HOUR }, s.format), s.format)}`,
          )
        out.subtitles = `${sv.subtitles.length}: ${subs.join(', ')}`
        if (subs.some((s) => !s.endsWith(' ok'))) throw new Error('a subtitle failed')
      } catch (err) {
        out.error = String(
          (err as { stderr?: string }).stderr?.split('\n').slice(-4).join(' ') ?? (err as Error).message,
        )
        if (rows.length === 1) throw err
      }
    }
    row.servers = rows
    row.ok = true
  } catch (err) {
    row.error = String((err as { stderr?: string }).stderr?.split('\n').slice(-4).join(' ') || (err as Error).message)
    failed = true
  }
}
console.log(values.json ? JSON.stringify(results, null, 2) : results.map((r) => JSON.stringify(r, null, 1)).join('\n'))
const health = await source.health()
console.log('health', health)
server.close()
await relay.close()
await fetcher.close()
process.exit(failed || !health.ok ? 1 : 0)
