import { MAX_GLB_BYTES } from '../model-io.js';

export async function unpack(response, { bytes, sha256 }, progress) {
  if (!Number.isSafeInteger(bytes) || bytes < 20 || bytes > MAX_GLB_BYTES) throw new Error('Invalid model size.');
  if (!globalThis.DecompressionStream || !crypto.subtle) {
    throw new Error('Opening this library requires a current browser over HTTPS or localhost.');
  }
  const stream = response.body.pipeThrough(new DecompressionStream('gzip')).getReader();
  const result = new Uint8Array(bytes);
  let offset = 0;
  try {
    while (true) {
      const { value, done } = await stream.read();
      if (done) break;
      if (offset + value.length > bytes) throw new Error('Model exceeds its published size.');
      result.set(value, offset);
      offset += value.length;
      progress?.(offset / bytes);
    }
  } finally {
    await stream.cancel().catch(() => {});
  }
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', result));
  if (offset !== bytes || Array.from(hash, (v) => v.toString(16).padStart(2, '0')).join('') !== sha256) {
    throw new Error('The model does not match this library. Reload and try again.');
  }
  return result.buffer;
}
