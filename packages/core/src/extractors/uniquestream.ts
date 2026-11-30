// UniqueStream (get*.mediacache.cc) wraps its HLS AES-128 keys: key.bin, asked for with `x-am-media-id`, is base64 of
// AES-128-CBC(raw key) under a key and IV derived from the media id. The relay unwraps them (Stream.keyMediaId).
import { createDecipheriv, createHash } from 'node:crypto'

const derive = (label: string, mediaId: string) =>
  createHash('sha256')
    .update(label + mediaId)
    .digest()
    .subarray(0, 16)

export const keyHeaders = (mediaId: string) => ({ 'x-am-media-id': mediaId })

/** The 16 raw key bytes out of a wrapped key.bin body. */
export function unwrapKey(body: string, mediaId: string): Buffer {
  const d = createDecipheriv('aes-128-cbc', derive('key', mediaId), derive('iv', mediaId))
  const key = Buffer.concat([d.update(Buffer.from(body.trim(), 'base64')), d.final()])
  if (key.length !== 16) throw new Error('uniquestream: unwrapped key is not 16 bytes')
  return key
}
