/** getLogs over [from, to] in chunks, halving a chunk the RPC refuses. */
export async function logsInChunks<T>(from: bigint, to: bigint, fetch: (a: bigint, b: bigint) => Promise<T[]>, chunk = 10_000n): Promise<T[]> {
  const out: T[] = [];
  let start = from;
  let size = chunk;
  while (start <= to) {
    const end = start + size - 1n < to ? start + size - 1n : to;
    try {
      out.push(...(await fetch(start, end)));
      start = end + 1n;
    } catch (e) {
      if (size <= 250n) throw e;
      size /= 2n;
    }
  }
  return out;
}

