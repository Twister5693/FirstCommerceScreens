import { kvMedia } from "./kv-media.js";
import { playbackLists } from "./public/audio.js";
const json = (body, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const uuid = () => crypto.randomUUID();
const bytes = (s) => new TextEncoder().encode(s);
async function hash(password, salt) {
  const key = await crypto.subtle.importKey(
    "raw",
    bytes(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return btoa(
    String.fromCharCode(
      ...new Uint8Array(
        await crypto.subtle.deriveBits(
          {
            name: "PBKDF2",
            salt: bytes(salt),
            iterations: 100000,
            hash: "SHA-256",
          },
          key,
          256,
        ),
      ),
    ),
  );
}
export default {
  async fetch(req, e) {
    const media = e.MEDIA || kvMedia(e.MEDIA_KV);
    const url = new URL(req.url),
      path = url.pathname.slice(5),
      h = req.headers;
    const sql = (q, ...args) => e.DB.prepare(q).bind(...args);
    const get = async (k) =>
      JSON.parse(
        (await sql("SELECT v FROM kv WHERE k=?", k).first("v")) || "null",
      );
    const put = (k, v) =>
      sql("INSERT OR REPLACE INTO kv VALUES(?,?)", k, JSON.stringify(v)).run();
    const denied = () => json({ error: "Access denied" }, 403);
    if (h.has("Origin") && h.get("Origin") !== url.origin) return denied();
    const post = req.method === "POST";
    if (path === "login" && post) {
      if (
        !(await e.LOGIN.limit({ key: h.get("CF-Connecting-IP") || "local" }))
          .success
      )
        return json({ error: "Try again in one minute" }, 429);
      const { password, next } = await req.json();
      let account = await get("account");
      if (!account) {
        if (!e.SETUP_CODE || password !== e.SETUP_CODE) return denied();
        if (!next || next.length < 12 || next === password)
          return json(
            { error: "Choose a different password of at least 12 characters" },
            400,
          );
        const salt = uuid();
        account = { salt, key: await hash(next, salt) };
        if (
          !(
            await sql(
              "INSERT OR IGNORE INTO kv VALUES('account',?)",
              JSON.stringify(account),
            ).run()
          ).meta.changes
        )
          return denied();
      } else if ((await hash(password, account.salt)) !== account.key)
        return denied();
      const token = uuid();
      await put("session", { token, until: Date.now() + 43200000 });
      return new Response("{}", {
        headers: {
          "Set-Cookie":
            "session=" +
            token +
            "; Path=/api; HttpOnly; SameSite=Strict; Max-Age=43200" +
            (url.protocol === "https:" ? "; Secure" : ""),
        },
      });
    }
    const config = await get("config");
    const screen = config?.screens.find(
      (s) => "Bearer " + s.id === h.get("Authorization"),
    );
    if (path === "sync" && post && screen) {
      const { screens, audioLists, ...rest } = config;
      // Resolve centrally so existing kiosk versions can use shared audio.
      rest.lists = playbackLists(config, screen);
      const aid = screen.audio || config.defaultAudio;
      if (aid && aid !== "off") rest.audioRestart = await get("restart:" + aid);
      // Screen IDs are bearer credentials. Only send applicable instructions.
      const applies = (r) => !r.screen || r.screen === screen.id;
      rest.rules = rest.rules.filter(applies);
      if (rest.override && !applies(rest.override)) rest.override = null;
      if (h.get("X-Home-Test") === "1") {
        const matching = rest.layouts.filter(
          (l) => !!l.wide === !(screen.rotation % 180),
        );
        const layout =
          matching.find((l) => l.id === screen.autoLayout) || matching[0];
        return json({
          ...rest,
          screen: { ...screen, autoLayout: layout?.id || "" },
          url: "http://127.0.0.1:18889/service/whep",
          rules: [],
          override: null,
          now: Date.now(),
        });
      }
      await sql(
        "INSERT INTO seen VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET t=excluded.t,info=excluded.info WHERE seen.t < excluded.t - 25000 OR seen.info != excluded.info",
        screen.id,
        Date.now(),
        (await req.text()).slice(0, 100),
      ).run();
      return json({ ...rest, screen, now: Date.now() });
    }
    const session = await get("session");
    const admin =
      session?.until > Date.now() &&
      h
        .get("Cookie")
        ?.split("; ")
        .includes("session=" + session.token);
    if (!admin && !(screen && path.startsWith("file/") && req.method === "GET"))
      return denied();
    if (path === "restart-audio" && post) {
      const { id } = await req.json();
      const playlist = config?.audioLists?.find((a) => a.id === id);
      if (!playlist?.music.length)
        return json({ error: "Publish a nonempty audio playlist first" }, 400);
      const at = Date.now();
      await put("restart:" + id, at);
      return json({ at });
    }
    if (path === "logout" && post) {
      await put("session", null);
      return json({});
    }
    if (path === "state") {
      if (post) {
        const c = await req.json();
        if (
          !Array.isArray(c.screens) ||
          c.screens.some((s) => !/^[-a-f0-9]{36}$/.test(s.id)) ||
          !c.layouts?.length ||
          !c.lists?.length
        )
          return json({ error: "Invalid configuration" }, 400);
        await put("config", c);
      }
      return json({
        config: post ? undefined : config,
        seen: (await e.DB.prepare("SELECT * FROM seen").all()).results,
      });
    }
    if (path === "upload" && post) {
      const ext = url.searchParams.get("ext");
      if (
        ![
          "jpg",
          "jpeg",
          "png",
          "webp",
          "mp4",
          "webm",
          "mp3",
          "m4a",
          "ogg",
        ].includes(ext) ||
        Number(h.get("Content-Length")) > 90000000
      )
        return json({ error: "Unsupported format or over 90 MB" }, 400);
      const id = uuid() + "." + ext;
      await media.put(id, req.body);
      return json({ id });
    }
    if (path.startsWith("file/")) {
      const id = path.slice(5);
      if (req.method === "DELETE") {
        await media.delete(id);
        return json({});
      }
      const range = h.get("Range");
      const partial = range && /^bytes=([0-9]+-[0-9]*|-[0-9]+)$/.test(range);
      const obj = await media.get(id, partial ? { range: h } : {});
      if (obj?.invalid)
        return new Response(null, {
          status: 416,
          headers: { "Content-Range": "bytes */" + obj.size },
        });
      if (obj)
        return new Response(obj.body, {
          status: partial ? 206 : 200,
          headers: {
            "Accept-Ranges": "bytes",
            "Content-Length": String(partial ? obj.range.length : obj.size),
            ...(partial
              ? {
                  "Content-Range":
                    "bytes " +
                    obj.range.offset +
                    "-" +
                    (obj.range.offset + obj.range.length - 1) +
                    "/" +
                    obj.size,
                }
              : {}),
            "Content-Type": {
              jpg: "image/jpeg",
              jpeg: "image/jpeg",
              png: "image/png",
              webp: "image/webp",
              mp4: "video/mp4",
              webm: "video/webm",
              mp3: "audio/mpeg",
              m4a: "audio/mp4",
              ogg: "audio/ogg",
            }[id.split(".").pop()],
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private,max-age=86400",
          },
        });
    }
    return json({}, 404);
  },
};
