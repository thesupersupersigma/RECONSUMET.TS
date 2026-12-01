// Live golden set: real AniList (through the data dir's cache) + real source searches.
// RECORD=1 also rewrites src/match/__fixtures__/golden-recorded.json for the offline replay test.
// GOLDEN_SOURCE=<id> checks (and with RECORD=1 records, keeping the rest) one source only.
// Needs the catalog in <repo>/data (reconsumet catalog update) for synonyms.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'
import { createAniList } from '../src/anilist/client.ts'
import { FileCatalogStore } from '../src/catalog/file-store.ts'
import type { CatalogEntry } from '../src/catalog/types.ts'
import { matchSource } from '../src/match/matcher.ts'
import { createSources } from '../src/sources/registry.ts'
import type { SearchResult } from '../src/sources/types.ts'
import { GOLDEN_SOURCES, goldenCases, RECORDING, report } from './golden.ts'

const DATA = fileURLToPath(new URL('../../../data', import.meta.url))

it('golden set matches on the live sites', { timeout: 30 * 60_000 }, async () => {
  const { fetcher, sources } = createSources()
  // without it every entry is null: the match runs without synonyms, and RECORD would overwrite the real ones
  if (!existsSync(join(DATA, 'catalog.json'))) throw new Error(`no catalog in ${DATA} (pnpm reconsumet catalog update)`)
  const only = process.env.GOLDEN_SOURCE
  const anilist = createAniList({ fetcher, dir: DATA, perMinute: 1000 }) // the fetcher's host rule paces it
  const catalog = new FileCatalogStore(DATA)
  const rec = {
    media: {} as Record<number, unknown>,
    catalog: {} as Record<number, CatalogEntry | null>,
    search: {} as Record<string, SearchResult[]>,
    lookup: {} as Record<string, SearchResult | null>,
  }
  const deps = {
    media: async (id: number) => {
      const m = await anilist.media(id)
      // record only what the matcher reads (keeps the fixture small)
      rec.media[id] = m && {
        id: m.id,
        idMal: m.idMal,
        title: m.title,
        synonyms: m.synonyms,
        format: m.format,
        episodes: m.episodes,
        status: m.status,
        seasonYear: m.seasonYear,
        startDate: m.startDate,
        relations: {
          edges: m.relations?.edges.filter((e) => e.relationType === 'PREQUEL' || e.relationType === 'SEQUEL'),
        },
      }
      return m
    },
    catalog: {
      get: async (ref: { anilistId?: number }) => {
        const e = await catalog.get(ref)
        rec.catalog[ref.anilistId as number] = e ?? null
        return e
      },
    },
  }
  const rows: Parameters<typeof report>[0] = []
  try {
    const check = async (id: string) => {
      const s = sources.get(id)
      if (!s) throw new Error(id)
      for (const c of goldenCases()) {
        if (!(id in c.expected)) continue
        const recording = {
          id: s.id,
          corrections: s.corrections,
          strictTitles: s.strictTitles,
          search: async (q: string) => {
            const r = await s.search(q)
            rec.search[`${s.id}|${q}`] = r
            return r
          },
          ...(s.lookup && {
            lookup: async (ids: { anilistId: number; malId?: number }) => {
              const r = (await s.lookup?.(ids)) ?? null
              rec.lookup[`${s.id}|${ids.anilistId}`] = r
              return r
            },
          }),
        }
        try {
          rows.push({ c, source: id, got: await matchSource(c.anilistId, recording, deps) })
        } catch (e) {
          // one site's outage must not hide the others' results (nor be recorded)
          if (process.env.RECORD) throw e
          const reasons = [(e as Error).message]
          const got = {
            sourceId: id,
            anilistId: c.anilistId,
            showId: 'error',
            confidence: 0,
            episodeOffset: 0,
            reasons,
          }
          rows.push({ c, source: id, got })
        }
      }
    }
    await Promise.all(GOLDEN_SOURCES.filter((id) => !only || id === only).map(check))
  } finally {
    await fetcher.close()
  }
  if (process.env.RECORD) {
    const old = only ? (JSON.parse(readFileSync(RECORDING, 'utf8')) as Partial<typeof rec>) : {}
    const merged = Object.fromEntries(
      (['media', 'catalog', 'search', 'lookup'] as const).map((k) => [k, { ...old[k], ...rec[k] }]),
    )
    writeFileSync(RECORDING, `${JSON.stringify(merged)}\n`)
  }
  const per = report(rows)
  // sites change; flag a real regression, not one show going missing
  for (const p of Object.values(per)) expect(p.ok / p.total).toBeGreaterThanOrEqual(0.9)
})
