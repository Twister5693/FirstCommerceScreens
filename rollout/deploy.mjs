import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import { createInterface } from "node:readline/promises";
const file = "deployment.json";
const read = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const save = (p, data) => fs.writeFileSync(p, JSON.stringify(data, null, 2));
function cf(...args) {
  const output = args[0] === "d1" && args[1] === "create";
  const result = execFileSync(
    process.execPath,
    ["node_modules/wrangler/bin/wrangler.js", ...args],
    {
      stdio: ["inherit", output ? "pipe" : "inherit", "inherit"],
      encoding: "utf8",
      env: { ...process.env, WRANGLER_HIDE_BANNER: "true", NO_COLOR: "1" },
    },
  );
  if (output) {
    console.log(result);
    return result;
  }
}
function prepare() {
  const c = read("private/content.json");
  const hashes = read("private/hashes.json");
  for (const m of c.media) {
    if (
      !/^[a-f0-9-]{36}\.\w+$/.test(m.id) ||
      createHash("sha256")
        .update(fs.readFileSync("private/" + m.id))
        .digest("hex") !== hashes[m.id]
    )
      throw Error("Incomplete media. Extract the entire ZIP first.");
  }
  for (const s of c.screens) {
    const id = randomUUID();
    for (const r of c.rules) if (r.screen === s.id) r.screen = id;
    s.id = id;
  }
  delete c.override;
  const sql =
    fs.readFileSync("schema.sql", "utf8") +
    "\nINSERT OR IGNORE INTO kv(k,v) VALUES('config','" +
    JSON.stringify(c).replaceAll("'", "''") +
    "');\n";
  fs.writeFileSync("private/import.sql", sql);
  return c;
}
async function main() {
  const c = prepare();
  console.log(
    "Verified",
    c.media.length,
    "media files and",
    c.screens.length,
    "screen settings.",
  );
  if (process.argv.includes("--check")) return;
  const state = fs.existsSync(file)
    ? read(file)
    : { suffix: randomBytes(5).toString("hex"), uploaded: [] };
  const checkpoint = () => save(file, state);
  if (state.done) {
    console.log(
      "Deployment already completed. Use the workers.dev link from your Cloudflare dashboard.",
    );
    return;
  }
  const root = "fcs-" + state.suffix;
  const db = root + "-settings",
    bucket = root + "-media";
  cf("login");
  cf("whoami");
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const yes = await rl.question(
    "Check the account above. R2 overages can cost money. Type DEPLOY to create the new Worker, D1 and private R2 bucket: ",
  );
  rl.close();
  if (yes.trim() !== "DEPLOY") return;
  checkpoint();
  if (!state.bucket) {
    cf("r2", "bucket", "create", bucket, "--update-config=false");
    state.bucket = true;
    checkpoint();
  }
  if (!state.uuid) {
    const out = cf("d1", "create", db, "--update-config=false");
    state.uuid = out.match(/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}/i)?.[0];
    if (!state.uuid)
      throw Error(
        "Could not read new D1 database ID. Keep the creation output.",
      );
    checkpoint();
  }
  const config = read("template.json");
  config.name = "first-commerce-screens-" + state.suffix;
  config.workers_dev = true;
  config.d1_databases[0].database_name = db;
  config.d1_databases[0].database_id = state.uuid;
  config.r2_buckets[0].bucket_name = bucket;
  save("wrangler.json", config);
  for (const m of c.media) {
    if (state.uploaded.includes(m.id)) continue;
    cf(
      "r2",
      "object",
      "put",
      bucket + "/" + m.id,
      "--file",
      "private/" + m.id,
      "--remote",
    );
    state.uploaded.push(m.id);
    checkpoint();
  }
  cf("d1", "execute", db, "--remote", "--file", "private/import.sql", "--yes");
  const secret = "private/setup.json";
  if (!fs.existsSync(secret))
    save(secret, { SETUP_CODE: randomBytes(16).toString("hex") });
  cf("deploy", "--secrets-file", secret);
  state.done = true;
  checkpoint();
  console.log(
    "\nOpen the workers.dev URL above. Select First-time setup. Your one-time code is\n" +
      read(secret).SETUP_CODE +
      "\nChoose a new admin password. Keep this folder private.",
  );
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
