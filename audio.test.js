import test from "node:test";
import assert from "node:assert/strict";
import { separateAudio, playbackLists } from "./public/audio.js";
test("migration preserves music and shares identical track sequences", () => {
  const track = { id: "song" };
  const c = {
    lists: [
      { id: "a", music: [track] },
      { id: "b", music: [track] },
      { id: "c", music: [] },
    ],
    screens: [{ list: "a" }, { list: "b" }, { list: "c" }],
  };
  assert.equal(playbackLists(c, c.screens[0]), c.lists);
  separateAudio(c);
  separateAudio(c);
  assert.equal(c.audioLists.length, 1);
  const output = () => c.screens.map((s) => playbackLists(c, s)[0].music);
  assert.deepEqual(output(), [[track], [track], []]);
  c.screens[0].list = "c";
  c.audioLists[0].music.push({ id: "two" });
  assert.deepEqual(
    output().map((l) => l.length),
    [2, 2, 0],
  );
  c.screens[1].audio = "off";
  assert.deepEqual(
    output().map((l) => l.length),
    [2, 0, 0],
  );
});

test("deleting the last slide playlist keeps playback valid and music independent", () => {
  const c = { lists: [], audioLists: [{ id: "a", music: [{ id: "song" }] }] };
  assert.deepEqual(playbackLists(c, { audio: "a" }), [
    { slides: [], music: [{ id: "song" }] },
  ]);
  assert.deepEqual(playbackLists(c, { audio: "off" }), [
    { slides: [], music: [] },
  ]);
});
