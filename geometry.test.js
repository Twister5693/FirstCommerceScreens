import { test } from "node:test";
import assert from "node:assert/strict";
import { videoRect } from "./public/geometry.js";
for (const wide of [false, true])
  for (const corner of ["nw", "ne", "sw", "se"]) {
    test("pin " + corner + " on " + (wide ? "landscape" : "portrait"), () => {
      const origin = { x: 20, y: 20, w: 60 },
        ratio = wide ? 1 : 81 / 256;
      const anchor = ({ x, y, w }) => [
        x + (corner.includes("w") ? w : 0),
        y + (corner.includes("n") ? ratio * w : 0),
      ];
      for (const delta of [-100, -5, 10, 100]) {
        const r = videoRect(origin, wide, corner, delta, 0);
        assert.deepEqual(anchor(r), anchor(origin));
        assert.ok(
          r.x >= 0 &&
            r.y >= 0 &&
            r.x + r.w <= 100 &&
            r.y + r.w * ratio <= 100 &&
            r.w >= 10,
        );
      }
    });
  }
