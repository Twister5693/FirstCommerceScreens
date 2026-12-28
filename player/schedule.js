export function active(c, now) {
  const target = (r) => !r.screen || r.screen === c.screen.id;
  if (c.override?.until > now && target(c.override)) return c.override.layout;
  const local = new Intl.DateTimeFormat("sv-SE", {
    timeZone: c.zone,
    dateStyle: "short",
    timeStyle: "short",
  }).format(now);
  const wall = Date.parse(local.replace(" ", "T") + "Z");
  for (const r of c.rules) {
    if (!target(r)) continue;
    for (const day of [wall, wall - 86400000]) {
      const date = new Date(day).toISOString().slice(0, 10);
      if (
        r.date ? r.date !== date : new Date(day).getUTCDay() !== Number(r.day)
      )
        continue;
      const elapsed = (wall - Date.parse(date + "T" + r.start + "Z")) / 60000;
      if (elapsed >= 0 && elapsed < r.minutes) return r.layout;
    }
  }
  return c.screen.autoLayout || "";
}
export function position(items, time) {
  const total = items.reduce((a, x) => a + Number(x.seconds), 0);
  let offset = (time / 1000) % total;
  for (const item of items) {
    if (offset < item.seconds) return { item, offset };
    offset -= item.seconds;
  }
  return {};
}
