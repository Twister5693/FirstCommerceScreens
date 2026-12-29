// Extract legacy music once while preserving the current sound of each screen.
export function separateAudio(c) {
  if (c.audioLists) return;
  c.audioLists = [];
  const assignments = c.lists.map((l) => {
    const tracks = l.music || [];
    delete l.music;
    if (!tracks.length) return "off";
    const existing = c.audioLists.find(
      (a) =>
        a.music.length === tracks.length &&
        a.music.every((m, i) => m.id === tracks[i].id),
    );
    if (existing) return existing.id;
    c.audioLists.push({ id: l.id, name: l.name + " music", music: tracks });
    return l.id;
  });
  if (!c.audioLists.length)
    c.audioLists.push({
      id: c.lists[0].id,
      name: "Background music",
      music: [],
    });
  c.defaultAudio = assignments[0];
  for (const s of c.screens) {
    const current =
      assignments[c.lists.findIndex((l) => l.id === s.list)] ?? assignments[0];
    s.audio = current === c.defaultAudio ? "" : current;
  }
}
export function playbackLists(c, s) {
  if (!c.audioLists) return c.lists;
  const tracks =
    c.audioLists.find((a) => a.id === (s.audio || c.defaultAudio))?.music || [];
  const selected = c.lists.find((l) => l.id === s.list) ||
    c.lists[0] || { slides: [] };
  return [{ ...selected, music: tracks }];
}
