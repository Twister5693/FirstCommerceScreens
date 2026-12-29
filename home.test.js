import test from "node:test";
import assert from "node:assert/strict";
import worker from "./worker.js";

test("browser screen sync preserves published layout and feed", async () => {
  let writes = 0;
  const config = {
    screens: [
      { id: "test", browser: true, rotation: 90, autoLayout: "portrait" },
    ],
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
  assert.equal(preview.url, "church");
  assert.equal(writes, 1);
  const normal = await sync({});
  assert.equal(normal.url, "church");
  assert.equal(normal.screen.autoLayout, "portrait");
  assert.equal(writes, 2);
});

import { readFileSync } from "node:fs";
test("the browser player and Windows stream use a permitted media URL", () => {
  const url = "http://127.0.0.1:18891/live.webm";
  for (const path of ["player/play.js", "streaming/home/Start.cmd"])
    assert.ok(readFileSync(path, "utf8").includes(url));
  const media = readFileSync("public/_headers", "utf8").match(
    /media-src ([^;]+)/,
  )[1];
  assert.ok(media.split(/\s+/).includes(url));
});
