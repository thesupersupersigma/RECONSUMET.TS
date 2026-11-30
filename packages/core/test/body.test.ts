import { expect, it } from 'vitest'
import { Body } from '../src/fetch/body.ts'

it('never hands on an empty chunk (wreq-js sends them; a consumer that enqueues nothing for one stalls for good)', async () => {
  const parts = [[], [1, 2], [], [], [3], []].map((p) => new Uint8Array(p))
  const source = new ReadableStream<Uint8Array>({
    pull(c) {
      const p = parts.shift()
      if (p) c.enqueue(p)
      else c.close()
    },
  })
  let done: number | undefined
  const body = new Body(source, 'https://x.example/', 100, (n) => {
    done = n
  })
  const got: number[] = []
  for await (const chunk of body.stream()) {
    expect(chunk.byteLength).toBeGreaterThan(0)
    got.push(...chunk)
  }
  expect(got).toEqual([1, 2, 3])
  expect(done).toBe(3)
})
