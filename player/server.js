import express from "express";
import fs from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
const { PORTAL, TOKEN } = process.env;
const app = express();
fs.mkdirSync("cache", { recursive: true });
let config = fs.existsSync("cache/state")
  ? JSON.parse(fs.readFileSync("cache/state"))
  : null;
let status = "Starting",
  beat = Date.now(),
  offset = 0;
app.use((req, res, next) => {
  if (
    req.hostname !== "127.0.0.1" ||
    (req.headers.origin && req.headers.origin !== "http://127.0.0.1:3300")
  )
    return res.sendStatus(403);
  res.set("Cache-Control", "no-store");
  next();
});
app.get("/state", (req, res) => {
  beat = Date.now();
  status = String(req.query.status || "Starting");
  res.json(config && { ...config, now: Date.now() + offset });
});
app.get("/health", (req, res) =>
  res.sendStatus(Date.now() - beat < 30000 ? 200 : 503),
);
app.use("/media", express.static("cache"));
for (const f of ["index.html", "play.js", "schedule.js"])
  app.get("/" + (f === "index.html" ? "" : f), (req, res) =>
    res.sendFile(f, { root: process.cwd() }),
  );
app.listen(3300, "127.0.0.1");
async function api(path, opts = {}) {
  const r = await fetch(PORTAL + "/api/" + path, {
    headers: { Authorization: "Bearer " + TOKEN },
    redirect: "error",
    signal: AbortSignal.timeout(path === "sync" ? 8000 : 120000),
    ...opts,
  });
  if (!r.ok) throw Error("Cloud response " + r.status);
  return r;
}
async function sync() {
  try {
    const start = Date.now();
    const c = await (
      await api("sync", { method: "POST", body: status })
    ).json();
    offset = c.now - (start + Date.now()) / 2;
    delete c.now;
    const ids = new Set(c.media.map((m) => m.id));
    for (const id of ids) {
      if (!/^[-a-f0-9]{36}\.\w+$/.test(id)) throw Error("Invalid file");
      if (fs.existsSync("cache/" + id)) continue;
      const r = await api("file/" + id);
      await pipeline(
        Readable.fromWeb(r.body),
        fs.createWriteStream("cache/tmp"),
      );
      fs.renameSync("cache/tmp", "cache/" + id);
    }
    if (JSON.stringify(c) !== JSON.stringify(config)) {
      fs.writeFileSync("cache/new", JSON.stringify(c));
      fs.renameSync("cache/new", "cache/state");
      config = c;
      for (const file of fs.readdirSync("cache"))
        if (file.includes(".") && !ids.has(file))
          fs.unlinkSync("cache/" + file);
    }
  } catch (err) {
    console.warn(err.message);
  }
  setTimeout(sync, 10000);
}
sync();
