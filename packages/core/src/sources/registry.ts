import { ANILIST_HOST_RULE } from '../anilist/client.ts'
import { createFetcher, type Fetcher } from '../fetch/index.ts'
import type { FetcherConfig, HostRule } from '../fetch/types.ts'
import { neko0 } from './0neko/index.ts'
import { anihq } from './anihq/index.ts'
import { animegg } from './animegg/index.ts'
import { animeheaven } from './animeheaven/index.ts'
import { animenosub } from './animenosub/index.ts'
import { animeonsen } from './animeonsen/index.ts'
import { animetvplus } from './animetvplus/index.ts'
import { animex } from './animex/index.ts'
import { animotvslash } from './animotvslash/index.ts'
import { anipm } from './anipm/index.ts'
import { aniwaves } from './aniwaves/index.ts'
import { anizone } from './anizone/index.ts'
import { kaa } from './kaa/index.ts'
import { kawaiianime } from './kawaiianime/index.ts'
import { kisskh } from './kisskh/index.ts'
import { kotoplay } from './kotoplay/index.ts'
import { meguanime } from './meguanime/index.ts'
import { miruro } from './miruro/index.ts'
import { mmani } from './mmani/index.ts'
import { pahenime } from './pahenime/index.ts'
import { reanime } from './reanime/index.ts'
import type { Source, SourceDefinition } from './types.ts'
import { uniquestream } from './uniquestream/index.ts'
import { xanime } from './xanime/index.ts'

/**
 * Every source, in default preference order: soft subtitles and reliability first, then hardsubs; hosts before any mirror.
 */
export const SOURCES: SourceDefinition[] = [
  reanime,
  anizone,
  kotoplay,
  miruro,
  kaa,
  kawaiianime,
  animeonsen,
  animex,
  anipm,
  uniquestream,
  mmani,
  neko0,
  animotvslash,
  animetvplus,
  xanime,
  meguanime,
  pahenime,
  anihq,
  aniwaves,
  animenosub,
  animegg,
  animeheaven,
  kisskh,
]

export function getSourceDefinition(id: string): SourceDefinition {
  const def = SOURCES.find((s) => s.id === id)
  if (!def) throw new Error(`unknown source "${id}" (have: ${SOURCES.map((s) => s.id).join(', ')})`)
  return def
}

/** Host rules of every source + AniList, for one shared fetcher. */
export function allHostRules(): HostRule[] {
  return [ANILIST_HOST_RULE, ...SOURCES.flatMap((s) => s.hostRules)]
}

/** A fetcher configured for all sources, plus each source instantiated on it. */
export function createSources(config: FetcherConfig = {}): { fetcher: Fetcher; sources: Map<string, Source> } {
  const fetcher = createFetcher({ ...config, rules: [...allHostRules(), ...(config.rules ?? [])] })
  return { fetcher, sources: new Map(SOURCES.map((d) => [d.id, d.create(fetcher)])) }
}
