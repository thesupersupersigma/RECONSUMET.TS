import { afterAll, expect, it } from 'vitest'
import { createSources, SOURCES } from '../src/sources/registry.ts'
import { GOLDEN_SOURCES } from './golden.ts'

const { fetcher, sources } = createSources()
afterAll(() => fetcher.close())

it('hosts rank before any mirror, ids are unique, every source says what it serves', () => {
  const kinds = [...sources.values()].map((s) => s.kind)
  expect(kinds).toEqual([...kinds].sort()) // "host" < "mirror"
  expect(sources.size).toBe(SOURCES.length)
  for (const [i, s] of [...sources.values()].entries()) {
    expect(s.id).toBe(SOURCES[i]?.id)
    expect(s.upstreams.length, s.id).toBeGreaterThan(0)
  }
})

it('every source has golden cases', () => {
  expect(GOLDEN_SOURCES.toSorted()).toEqual([...sources.keys()].toSorted())
})
