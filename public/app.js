import { videoRect } from "./geometry.js";
import { separateAudio } from "./audio.js";
const $ = (s) => document.querySelector(s),
  main = $("main"),
  uid = () => crypto.randomUUID();
let c,
  seen = [],
  tab = "Overview",
  actions = [],
  timer,
  dirty = false,
  li = 0,
  di = 0;
const esc = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
function toast(msg) {
  const out = $("output");
  out.hidden = false;
  out.textContent = msg;
  clearTimeout(timer);
  timer = setTimeout(() => (out.hidden = true), 4000);
}
async function api(path, body, method = body ? "POST" : "GET") {
  const r = await fetch("/api/" + path, {
    method,
    body: body instanceof File ? body : JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok)
    throw Error(
      data.error || "Session expired or request failed. Reload to sign in.",
    );
  return data;
}
const clock = () => ({
  show: true,
  cx: 6,
  cy: 5,
  size: 6,
  color: "#ffffff",
  font: "Georgia",
});
const layout = (name) => ({
  id: uid(),
  name,
  bg: "",
  x: 4,
  y: 35,
  w: 92,
  ...clock(),
});
const list = (name) => ({ id: uid(), name, slides: [] });
const screen = (name) => ({
  id: uid(),
  name,
  rotation: 90,
  volume: 60,
  list: "",
});
function fresh() {
  return {
    zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    url: "",
    mute: false,
    clock: clock(),
    layouts: [layout("Sunday service")],
    lists: [list("Announcements")],
    screens: [screen("Lobby"), screen("Hallway"), screen("Nursery")],
    media: [],
    rules: [],
  };
}
async function load() {
  const data = await api("state");
  c = data.config || fresh();
  separateAudio(c);
  published = new Set(data.config?.screens.map((s) => s.id));
  seen = data.seen;
  dirty = !data.config;
  render();
}
function login(setup = false) {
  main.innerHTML = `<form><small>FIRST COMMERCE &nbsp; / &nbsp; SCREENS</small><h1>${setup ? "Set up access" : "Welcome back"}</h1><p>${setup ? "Choose your administrator password." : "Sign in to manage your church displays."}</p><label>${setup ? "One-time code" : "Password"}<input type=password required name=password autocomplete=current-password></label>${setup ? "<label>New password · 12+ characters<input required minlength=12 type=password name=next autocomplete=new-password></label>" : ""}<button>${setup ? "Create login" : "Sign in"} →</button><button type=button class=quiet>${setup ? "Back to sign in" : "First-time setup"}</button></form>`;
  $("form").lastElementChild.onclick = () => login(!setup);
  $("form").onsubmit = async (e) => {
    e.preventDefault();
    try {
      await api("login", Object.fromEntries(new FormData(e.target)));
      await load();
    } catch (err) {
      toast(err.message);
    }
  };
}
const act = (f) => actions.push(f) - 1;
const btn = (text, f, style = "quiet") =>
  `<button class="${style}" data-a="${act(f)}">${text}</button>`;
function change() {
  dirty = true;
  $("#publish").textContent = "Publish changes •";
}
function field(label, obj, key, type = "text", options = [], after = () => {}) {
  const val = obj[key],
    a = act((el) => {
      obj[key] =
        type === "checkbox"
          ? el.checked
          : type === "number"
            ? Number(el.value)
            : el.value;
      change();
      after();
    });
  return `<label>${label}${type === "select" ? `<select data-a=${a}>${options.map((o) => `<option value="${esc(o.id)}" ${String(o.id) === String(val) ? "selected" : ""}>${esc(o.name)}</option>`).join("")}</select>` : `<input data-a=${a} type=${type} value="${esc(val)}" ${type === "checkbox" && val ? "checked" : ""}>`}</label>`;
}
const select = (label, obj, key, options, after) =>
  field(label, obj, key, "select", options, after);
const targets = () => [{ id: "", name: "All screens" }, ...c.screens];
const refresh = (f) => () => {
  f();
  change();
  render();
};
const remove = (arr, i) =>
  btn(
    "Remove",
    refresh(() => arr.splice(i, 1)),
    "danger",
  );
main.onclick = async (e) => {
  if (e.target.matches("button[data-a]"))
    try {
      await actions[e.target.dataset.a]();
    } catch (err) {
      toast(err.message);
    }
};
main.oninput = (e) => {
  if (e.target.dataset.a) actions[e.target.dataset.a](e.target);
};
window.onbeforeunload = (e) => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = true;
  }
};
async function publish() {
  new Intl.DateTimeFormat("en", { timeZone: c.zone });
  if (c.url && !/^https?:\/\/[^ ]+\/whep$/.test(c.url))
    throw Error("Enter a WHEP URL ending in /whep");
  for (const s of c.screens) {
    if (!s.autoLayout) continue;
    if (!c.url) throw Error("Enter the WHEP feed URL under Schedule first.");
    const l = c.layouts.find((l) => l.id === s.autoLayout);
    if (!l || !!l.wide !== !(s.rotation % 180))
      throw Error(
        "Choose a matching automatic layout for " + s.name + " in Screens.",
      );
  }
  for (const r of c.rules)
    if (!r.start || r.minutes < 1 || r.minutes > 1440 || !c.url)
      throw Error("Check service times, duration and feed URL");
  for (const l of [...c.lists, ...c.audioLists])
    if ((l.music || l.slides).some((m) => !(m.seconds > 0)))
      throw Error("Duration must be positive");
  if (c.screens.some((s) => s.volume < 0 || s.volume > 100))
    throw Error("Use volume 0–100");
  seen = (await api("state", c)).seen;
  published = new Set(c.screens.map((s) => s.id));
  dirty = false;
  render();
  toast("Published to players");
}
function summary(s) {
  const row = seen.find((r) => r.id === s.id),
    online = row && Date.now() - row.t < 45000;
  return `<span class="tag ${online ? "online" : ""}">${online ? "● Online · " + esc(row.info) : row ? "Offline · " + new Date(row.t).toLocaleString() : "Awaiting connection"}</span>`;
}
const control = { screen: "", minutes: 75 };
function overview() {
  const o = c.override?.until > Date.now() ? c.override : null;
  control.layout ||= c.layouts[0].id;
  const command = async (layout) => {
    if (layout && !c.url) throw Error("Set the feed URL in Schedule first");
    if (control.minutes < 1) throw Error("Enter a positive duration");
    c.override =
      layout === null
        ? null
        : {
            layout,
            until: Date.now() + control.minutes * 60000,
            screen: control.screen,
          };
    await publish();
  };
  return `<article class=hero><small style="color:#cef1dc">BROADCAST CONTROL</small><h2>${o ? (o.layout ? "Live override" : "Playlist override") + " until " + new Date(o.until).toLocaleTimeString() : "Following schedule"}</h2>
 <div class=row>${select("Destination", control, "screen", targets())}${select("Layout", control, "layout", c.layouts)}${field("Minutes", control, "minutes", "number")}</div>
 <div class=row>${btn("● Go live now", () => command(control.layout))}${btn("End live", () => command(""))}${
   o
     ? btn("Resume schedule", () => command(null)) +
       btn("+15 min", async () => {
         o.until += 900000;
         await publish();
       })
     : ""
 }${btn(c.mute ? "Unmute all" : "Mute all", async () => {
   c.mute = !c.mute;
   await publish();
 })}</div></article><p>Controls publish all edits. End live forces the playlist for the selected duration. One override at a time.</p>
 <div class=row><h2>Displays · ${c.screens.length}</h2>${btn(
   "Refresh status",
   async () => {
     seen = (await api("state")).seen;
     render();
   },
 )}</div><div class=grid>${c.screens.map((s) => `<article><h2>${esc(s.name)}</h2>${summary(s)}<hr>${s.rotation % 180 ? "Portrait" : "Landscape"} · ${s.rotation}° · ${s.volume}% volume</article>`).join("")}</div>`;
}
function launchScreen(s, home = false) {
  if (home && dirty) throw Error("Publish your edits before testing.");
  if (home && !c.layouts.some((l) => !!l.wide === !(s.rotation % 180)))
    throw Error(
      "Create and publish a layout matching this screen orientation first.",
    );
  if (!published.has(s.id)) throw Error("Publish the new screen first.");
  const win = window.open(
    "about:blank",
    "_blank",
    "popup,width=540,height=900",
  );
  if (!win) throw Error("Allow pop-ups for this portal and try again.");
  win.sessionStorage.setItem("browserScreen", s.id);
  if (home) win.sessionStorage.setItem("homeTest", "1");
  else win.sessionStorage.removeItem("homeTest");
  win.opener = null;
  win.location.replace("/screen");
  if (dirty) toast("Showing published settings. Publish to update the window.");
}
let published = new Set();
function autoControl(s) {
  const wide = !(s.rotation % 180);
  const choices = c.layouts
    .filter((l) => !!l.wide === wide || l.id === s.autoLayout)
    .map((l) => ({
      id: l.id,
      name: l.name + (!!l.wide !== wide ? " (wrong orientation)" : ""),
    }));
  return `<div class="row auto">${select("When the feed starts · " + (wide ? "Landscape" : "Portrait"), s, "autoLayout", [{ id: "", name: "Off · follow schedule only" }, ...choices])}<small>${choices.length ? "Switch on live video and pause background music." : "Create a matching layout in Layouts first."}</small></div>`;
}
function screens() {
  return (
    `<article>${btn(
      "+ Add browser screen",
      refresh(() =>
        c.screens.unshift({ ...screen("Browser test"), browser: true }),
      ),
      "",
    )}<p style="margin:12px 0 0">Assign a playlist, publish changes, then open the screen in its own window. Click in the window to enable sound.</p></article>` +
    c.screens
      .map(
        (s, i) =>
          `<article>${summary(s)}<div class=row>${field("Name", s, "name")}${select(
            s.browser ? "Display shape" : "Mount / correction",
            s,
            "rotation",
            (s.browser
              ? ["Landscape", "Portrait"]
              : ["Landscape", "90° clockwise", "180°", "90° counterclockwise"]
            ).map((name, i) => ({ name, id: i * 90 })),
            render,
          )}${select("Slides", s, "list", [{ id: "", name: "Default" }, ...c.lists])}${select("Background audio", s, "audio", [{ id: "", name: "Use default" }, ...audioOptions()])}${field("Volume %", s, "volume", "number")}</div>${autoControl(s)}<hr>${s.browser && /^(browser +)?test$/i.test(s.name.trim()) ? "<small>Open this screen, then run Start.cmd on this computer to test automatic live switching. Select a layout above first.</small>" : `${btn("Test home feed ↗", () => launchScreen(s, true))} <small>Only this window uses the Windows test feed. Uses the assigned live layout or first matching layout.</small>`}${
            s.browser
              ? `<hr>${btn("Open browser screen ↗", () => launchScreen(s), "")}`
              : `<details><summary>Pair this player</summary>Publish first. Enter this portal address and private token during installation.<p><code>${location.origin}<br>${s.id}</code></p>${btn(
                  "Replace token",
                  refresh(() => {
                    const id = uid();
                    for (const r of [...c.rules, c.override])
                      if (r?.screen === s.id) r.screen = id;
                    s.id = id;
                  }),
                )}</details>`
          }<hr>${remove(c.screens, i)}</article>`,
      )
      .join("") +
    btn(
      "+ Add screen",
      refresh(() => c.screens.push(screen("New screen"))),
      "",
    )
  );
}
function schedule() {
  return (
    `<article><div class=row>${field("Church time zone (IANA)", c, "zone")}${field("MediaMTX WebRTC URL · http://LAN-IP:8889/service/whep", c, "url")}</div></article><p>Live windows repeat weekly unless a date is set. The first matching window wins. Announcements play at all other times.</p>` +
    c.rules
      .map(
        (r, i) =>
          `<article><div class=row>${select(
            "Weekly",
            r,
            "day",
            "Sunday Monday Tuesday Wednesday Thursday Friday Saturday"
              .split(" ")
              .map((name, id) => ({ name, id })),
          )}${field("Once on (optional)", r, "date", "date")}${field("Start", r, "start", "time")}${field("Minutes", r, "minutes", "number")}</div><div class=row>${select("Layout", r, "layout", c.layouts)}${select("Destination", r, "screen", targets())}${remove(c.rules, i)}</div></article>`,
      )
      .join("") +
    btn(
      "+ Add service",
      refresh(() =>
        c.rules.push({
          day: 0,
          date: "",
          start: "10:30",
          minutes: 75,
          layout: c.layouts[0].id,
          screen: "",
        }),
      ),
      "",
    )
  );
}
async function upload(files, artwork) {
  for (const file of files) {
    if (file.size > 9e7) throw Error("Maximum size is 90 MB");
    const type = file.type.split("/")[0],
      el = document.createElement(type === "image" ? "img" : type);
    const url = URL.createObjectURL(file);
    let seconds = 10;
    try {
      await new Promise((resolve, reject) => {
        el.onload = el.onloadedmetadata = resolve;
        el.onerror = () => reject(Error("Cannot read " + file.name));
        el.src = url;
      });
      if (type !== "image") seconds = el.duration;
      if (!Number.isFinite(seconds)) throw Error("Unknown duration");
      toast("Uploading " + file.name);
      const { id } = await api(
        "upload?ext=" + file.name.split(".").pop().toLowerCase(),
        file,
      );
      c.media.push({ id, type, seconds, name: file.name });
      if (artwork) artwork.bg = id;
      change();
      render();
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  toast("Uploaded · publish to save your library");
}
function library() {
  return (
    `<article><label class=upload>+ Upload media<input hidden style="display:none" type=file multiple accept=".jpg,.jpeg,.png,.webp,.mp4,.webm,.mp3,.m4a,.ogg"></label> &nbsp; 90 MB per file · images, video and audio</article><div class=grid>` +
    c.media
      .map((m, i) => {
        const src = "/api/file/" + m.id;
        return `<article>${m.type === "image" ? '<img src="' + src + '">' : "<" + m.type + ' controls preload=metadata src="' + src + '"></' + m.type + ">"}<p>${esc(m.name)}</p>${btn(
          "Delete",
          async () => {
            if (dirty) throw Error("Publish changes first");
            if (
              JSON.stringify([c.lists, c.audioLists, c.layouts]).includes(m.id)
            )
              throw Error("Remove from playlists and layouts first");
            if (confirm("Permanently delete this file?")) {
              c.media.splice(i, 1);
              await publish();
              await api("file/" + m.id, null, "DELETE");
            }
          },
          "danger",
        )}</article>`;
      })
      .join("") +
    "</div>"
  );
}
function chooser(arr, index, set, add) {
  return (
    "<div class=row>" +
    arr
      .map((l, i) =>
        btn(
          esc(l.name),
          () => {
            set(i);
            render();
          },
          i === index ? "" : "quiet",
        ),
      )
      .join("") +
    btn(
      "+ New",
      refresh(() => {
        arr.push(add("Untitled"));
        set(arr.length - 1);
      }),
    ) +
    "</div><br>"
  );
}
function playlists() {
  const l = c.lists[li];
  return (
    chooser(c.lists, li, (i) => (li = i), list) +
    `<article>${field("Playlist name", l, "name")}</article>` +
    trackEditor(l, "slides") +
    "<article><h2>Playlist clock</h2>" +
    clockFields(c.clock) +
    "</article>"
  );
}
let ai = 0;
const audioOptions = () => [{ id: "off", name: "No music" }, ...c.audioLists];
function audioPage() {
  const a = c.audioLists[ai];
  const users = c.screens.filter((s) => (s.audio || c.defaultAudio) === a.id);
  return (
    chooser(
      c.audioLists,
      ai,
      (i) => (ai = i),
      (name) => ({ id: uid(), name, music: [] }),
    ) +
    `<article>${field("Audio playlist name", a, "name")}
 <p>Assigned to ${users.length ? users.map((s) => esc(s.name)).join(", ") : "no screens yet"}</p>
 ${btn(
   "Restart audio now",
   async () => {
     if (dirty) throw Error("Publish your edits before restarting audio.");
     if (!users.length) throw Error("Assign this playlist to a screen first.");
     if (!a.music.length) throw Error("Add a song first.");
     if (c.mute) throw Error("Unmute all on Overview first.");
     await api("restart-audio", { id: a.id });
     if ("BroadcastChannel" in window) {
       const channel = new BroadcastChannel("screen-updates");
       channel.postMessage("sync");
       channel.close();
     }
     toast("Restart sent to " + users.length + " assigned screen(s)");
   },
   "",
 )} ${btn(
   "Use on all screens",
   refresh(() => {
     c.defaultAudio = a.id;
     for (const s of c.screens) s.audio = "";
   }),
   "",
 )}
 </article>` +
    trackEditor(a, "music") +
    `<article>${select("Default background audio", c, "defaultAudio", audioOptions(), render)}
 <p>New screens use this default. Choose another playlist or No music under Screens for individual displays. Publish to apply changes.</p></article>`
  );
}
function trackEditor(l, key) {
  const arr = l[key];
  return (
    `<article><h2>${key === "music" ? "Background music · Loops continuously" : "Slides · videos play muted"}</h2>` +
    arr
      .map((m, i) => {
        const move = (j) =>
          refresh(() => {
            arr.splice(j, 0, arr.splice(i, 1)[0]);
          });
        return `<div class=row draggable=true data-list="${key}" data-i="${i}">⠿ ${esc(m.name)} ${m.type === "image" ? field("Seconds", m, "seconds", "number") : Math.round(m.seconds) + "s"} ${i ? btn("↑", move(i - 1)) : ""}${i < arr.length - 1 ? btn("↓", move(i + 1)) : ""}${remove(arr, i)}</div>`;
      })
      .join("") +
    "<hr><div class=row>" +
    (c.media
      .filter((m) => (m.type === "audio") === (key === "music"))
      .map((m) =>
        btn(
          "+ " + esc(m.name),
          refresh(() => arr.push({ ...m })),
        ),
      )
      .join("") || "Upload files in Media to add them here.") +
    "</div></article>"
  );
}
let drag;
main.ondragstart = (e) => (drag = e.target.closest("[draggable]")?.dataset);
main.ondragover = (e) => e.preventDefault();
main.ondrop = (e) => {
  e.preventDefault();
  const dest = e.target.closest("[draggable]")?.dataset;
  if (drag && dest?.list === drag.list) {
    const arr =
      drag.list === "music" ? c.audioLists[ai].music : c.lists[li].slides;
    arr.splice(dest.i, 0, arr.splice(drag.i, 1)[0]);
    change();
    render();
  }
  drag = null;
};
function clockFields(l) {
  return `<div class=row>${field("Show time ", l, "show", "checkbox", [], preview)}${field("Left %", l, "cx", "number", [], preview)}${field("Top %", l, "cy", "number", [], preview)}</div><div class=row>${field("Size %", l, "size", "number", [], preview)}${field("Color", l, "color", "color", [], preview)}${select(
    "Font",
    l,
    "font",
    ["Georgia", "Arial", "monospace"].map((name) => ({ name, id: name })),
    preview,
  )}</div>`;
}
function layouts() {
  const l = c.layouts[di];
  const wide = !!l.wide;
  return (
    chooser(c.layouts, di, (i) => (di = i), layout) +
    `<div class="grid editor"><article>
 ${field("Layout name", l, "name")}
 <div class=row>${["Portrait", "Landscape"]
   .map((label, i) =>
     btn(
       label,
       refresh(() => {
         l.wide = !!i;
         Object.assign(l, videoRect(l, l.wide));
       }),
       wide === !!i ? "" : "quiet",
     ),
   )
   .join("")}</div>
 <hr>${select("Artwork", l, "bg", [{ id: "", name: "Default gradient" }, ...c.media.filter((m) => m.type === "image")], preview)}
 <p><label class=upload>Upload artwork<input id=art type=file accept=".jpg,.jpeg,.png,.webp" style="display:none"></label></p>
 <p>Drag the video into your artwork’s opening. Pull any corner to resize it. The video stays 16:9.</p>
 ${btn(
   "Center video",
   refresh(() => {
     l.x = (100 - l.w) / 2;
     l.y = (100 - l.w * (wide ? 1 : 81 / 256)) / 2;
   }),
 )}
 ${btn(
   "Fit width",
   refresh(() => {
     l.w = 100;
     l.x = 0;
     l.y = wide ? 0 : 34.1796875;
   }),
 )}
 <hr><h2>Service clock</h2>${clockFields(l)}
 </article><article><h2>${wide ? "Landscape · 16:9" : "Portrait · 9:16"}</h2>
 <div id=stage style="width:${wide ? "100%" : "min(100%,350px)"};aspect-ratio:${wide ? "16/9" : "9/16"}"><div id=window><span>LIVE VIDEO</span>${["nw", "ne", "sw", "se"].map((k) => `<i data-corner="${k}"></i>`).join("")}</div><div id=stamp>10:30 AM</div></div>
 <small>Drag the clock to position it. Artwork fills the frame and may crop.</small></article></div>`
  );
}
function preview() {
  const stage = $("#stage");
  if (!stage) return;
  const l = c.layouts[di],
    stamp = $("#stamp"),
    win = $("#window");
  stage.style.backgroundImage = l.bg ? "url(/api/file/" + l.bg + ")" : "";
  Object.assign(stamp.style, {
    display: l.show ? "block" : "none",
    font: l.size + "cqmin " + l.font,
    color: l.color,
    left: l.cx + "%",
    top: l.cy + "%",
  });
  const rect = videoRect(l, l.wide);
  Object.assign(win.style, {
    width: rect.w + "%",
    left: rect.x + "%",
    top: rect.y + "%",
  });
  for (const [el, x, y] of [
    [stamp, "cx", "cy"],
    [win, "x", "y"],
  ]) {
    el.onpointerdown = (e) => {
      el.setPointerCapture(e.pointerId);
      const initial = { ...l };
      const corner = e.target.dataset.corner;
      const bounds = stage.getBoundingClientRect();
      el.onpointermove = (m) => {
        const dx = (100 * (m.clientX - e.clientX)) / bounds.width;
        const dy = (100 * (m.clientY - e.clientY)) / bounds.height;
        if (el === win)
          Object.assign(l, videoRect(initial, l.wide, corner, dx, dy));
        else {
          l[x] = Math.max(
            0,
            Math.min(
              100 * (1 - el.offsetWidth / bounds.width),
              initial[x] + dx,
            ),
          );
          l[y] = Math.max(
            0,
            Math.min(
              100 * (1 - el.offsetHeight / bounds.height),
              initial[y] + dy,
            ),
          );
        }
        change();
        preview();
      };
      el.onlostpointercapture = () => render();
    };
  }
}
const pages = {
  Overview: overview,
  Screens: screens,
  Media: library,
  Playlists: playlists,
  Audio: audioPage,
  Layouts: layouts,
  Schedule: schedule,
};
function render() {
  actions = [];
  main.innerHTML = `<header><strong>✳ &nbsp; First Commerce</strong><div class=row>${btn(
    "Sign out",
    async () => {
      if (!dirty || confirm("Discard unpublished changes?")) {
        await api("logout", {});
        dirty = false;
        location.reload();
      }
    },
  )}<button id=publish data-a=${act(publish)}>Publish changes${dirty ? " •" : ""}</button></div></header><nav>${Object.keys(
    pages,
  )
    .map((p) =>
      btn(
        p,
        () => {
          tab = p;
          render();
        },
        tab === p ? "active" : "",
      ),
    )
    .join("")}</nav><h1>${tab}</h1>${pages[tab]()}`;
  preview();
  if (tab === "Layouts")
    $("#art").onchange = (e) => {
      const file = e.target.files[0];
      if (file?.type.startsWith("image/"))
        upload([file], c.layouts[di]).catch((err) => toast(err.message));
    };
  if (tab === "Media")
    $("input[type=file]").onchange = (e) =>
      upload([...e.target.files]).catch((err) => toast(err.message));
}
load().catch(() => login());
