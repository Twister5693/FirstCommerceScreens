// Share the kiosk renderer without publishing the cache, server or Pi credentials.
import { copyFileSync } from "node:fs";
for (const name of ["play.js", "schedule.js", "index.html"])
  copyFileSync(
    "player/" + name,
    "public/" + (name === "index.html" ? "screen.html" : name),
  );
