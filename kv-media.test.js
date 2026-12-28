import { test } from "node:test";
import assert from "node:assert/strict";
import { kvMedia } from "./kv-media.js";
test("private KV media supports cross-chunk seeks, suffixes and removal", async () => {
  const store = new Map();
  const media = kvMedia({
    get: (k) => store.get(k),
    put: (k, v) => store.set(k, v),
    delete: (k) => store.delete(k),
  });
  const n = 8 * 1024 * 1024;
  const bytes = new Uint8Array(n + 3);
  bytes.set([1, 2, 3, 4], n - 1);
  await media.put("test", new Blob([bytes]).stream());
  for (const range of ["bytes=" + (n - 1) + "-", "bytes=-4"]) {
    const result = await media.get("test", {
      range: new Headers({ Range: range }),
    });
    assert.deepEqual(
      [...new Uint8Array(await new Response(result.body).arrayBuffer())],
      [1, 2, 3, 4],
    );
  }
  await media.delete("test");
  assert.equal(store.size, 0);
});
