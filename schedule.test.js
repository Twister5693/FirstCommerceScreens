import test from "node:test";
import assert from "node:assert/strict";
import { active, position } from "./player/schedule.js";
const c = {
  screen: { id: "a" },
  zone: "America/Chicago",
  rules: [{ layout: "service", day: 0, start: "10:30", minutes: 75 }],
};
const at = Date.parse("2026-07-05T15:30Z");
test("reboot mid-service, exact boundaries, weekly local time", () => {
  for (const [min, expected] of [
    [-1, ""],
    [0, "service"],
    [50, "service"],
    [75, ""],
  ])
    assert.equal(active(c, at + min * 60000), expected);
  assert.equal(active(c, Date.parse("2026-12-06T16:30Z")), "service");
});
test("dated service spans midnight", () => {
  const config = {
    ...c,
    rules: [
      { date: "2026-07-04", start: "23:30", minutes: 60, layout: "late" },
    ],
  };
  assert.equal(active(config, Date.parse("2026-07-05T05:05Z")), "late");
  assert.equal(active(config, Date.parse("2026-07-12T05:05Z")), "");
});
test("manual stop, target and expiry", () => {
  const override = { layout: "", until: at + 1000, screen: "a" };
  assert.equal(active({ ...c, override }, at), "");
  assert.equal(active({ ...c, override }, at + 1000), "service");
  override.screen = "b";
  assert.equal(active({ ...c, override }, at), "service");
});
test("playlist seek and loop", () => {
  const items = [{ seconds: 10 }, { seconds: 5 }];
  assert.deepEqual(position(items, 26500), { item: items[1], offset: 1.5 });
  assert.equal(position(items, 30000).item, items[0]);
});

test("music wraps through repeated cycles at fractional track boundaries", () => {
  const songs = [{ seconds: 1.25 }, { seconds: 2.5 }];
  for (const cycle of [0, 1, 2, 100000]) {
    const start = cycle * 3750;
    assert.equal(position(songs, start + 3749).item, songs[1]);
    assert.deepEqual(position(songs, start + 3750), {
      item: songs[0],
      offset: 0,
    });
    assert.deepEqual(position([songs[0]], start + 1250), {
      item: songs[0],
      offset: 0,
    });
  }
});

test("live auto-switch is per display, with schedules and manual stops taking priority", () => {
  const auto = { ...c, screen: { id: "a", autoLayout: "portrait" } };
  assert.equal(active(c, at - 60000), "");
  assert.equal(active(auto, at - 60000), "portrait");
  assert.equal(
    active({ ...auto, screen: { id: "b", autoLayout: "wide" } }, at - 60000),
    "wide",
  );
  assert.equal(active(auto, at), "service");
  assert.equal(
    active({ ...auto, override: { until: at, layout: "" } }, at - 60000),
    "",
  );
});
