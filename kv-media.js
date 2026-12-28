// Keep each KV value under the 25 MiB limit. Publish size last as the commit marker.
const chunkSize = 8 * 1024 * 1024;
export function kvMedia(kv) {
  return {
    async put(id, body) {
      const reader = body.getReader();
      let chunk = new Uint8Array(chunkSize),
        used = 0,
        total = 0,
        index = 0;
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          total += value.length;
          if (total > 90000000) throw Error("File too large");
          for (let i = 0; i < value.length;) {
            const n = Math.min(chunkSize - used, value.length - i);
            chunk.set(value.subarray(i, i + n), used);
            used += n;
            i += n;
            if (used === chunkSize) {
              await kv.put(id + ":" + index++, chunk.buffer);
              used = 0;
            }
          }
        }
        if (!total) throw Error("Empty file");
        if (used) await kv.put(id + ":" + index++, chunk.slice(0, used).buffer);
        await kv.put(id + ":size", String(total));
      } catch (e) {
        await Promise.allSettled(
          Array.from({ length: index }, (_, i) => kv.delete(id + ":" + i)),
        );
        throw e;
      }
    },
    async delete(id) {
      const size = Number(await kv.get(id + ":size"));
      await kv.delete(id + ":size");
      for (let i = 0; i < Math.ceil(size / chunkSize); i++)
        await kv.delete(id + ":" + i);
    },
    async get(id, opts) {
      const size = Number(await kv.get(id + ":size"));
      if (!size) return null;
      const [left, right] = (opts.range?.get("Range") || "bytes=0-")
        .slice(6)
        .split("-");
      let cursor = left ? Number(left) : Math.max(0, size - Number(right));
      const end = left && right ? Math.min(Number(right) + 1, size) : size;
      if (cursor >= end) return { invalid: true, size };
      const range = { offset: cursor, length: end - cursor };
      const body = new ReadableStream({
        async pull(controller) {
          const i = Math.floor(cursor / chunkSize);
          const bytes = await kv.get(id + ":" + i, "arrayBuffer");
          if (!bytes) throw Error("Media has not propagated yet");
          const count = Math.min(
            end - cursor,
            chunkSize - (cursor % chunkSize),
          );
          controller.enqueue(new Uint8Array(bytes, cursor % chunkSize, count));
          cursor += count;
          if (cursor === end) controller.close();
        },
      });
      return { body, size, range };
    },
  };
}
