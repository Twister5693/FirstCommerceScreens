import test from "node:test";
import assert from "node:assert/strict";
import worker from "./worker.js";

test("home preview uses only matching layout and leaves player sync unchanged", async () => {
  let writes = 0;
  const config = {
    screens: [{ id: "test", rotation: 90 }],
    layouts: [
      { id: "wide", wide: true },
      { id: "portrait", wide: false },
    ],
    lists: [],
    rules: [],
    url: "church",
  };
  const DB = {
    prepare: () => ({
      bind: () => ({
        first: () => JSON.stringify(config),
        run: () => writes++,
      }),
    }),
  };
  async function sync(headers) {
    const response = await worker.fetch(
      new Request("https://example.org/api/sync", {
        method: "POST",
        headers: { Authorization: "Bearer test", ...headers },
      }),
      { DB, MEDIA: {} },
    );
    return response.json();
  }
  const preview = await sync({ "X-Home-Test": "1" });
  assert.equal(preview.screen.autoLayout, "portrait");
  assert.equal(preview.url, "http://127.0.0.1:18889/service/whep");
  assert.equal(writes, 0);
  const normal = await sync({});
  assert.equal(normal.url, "church");
  assert.equal(normal.screen.autoLayout, undefined);
  assert.equal(writes, 1);
});
