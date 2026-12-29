import { mountSlides } from "./storyboard.js";
import { videoRect } from "./geometry.js";
import { separateAudio, playbackLists } from "./audio.js";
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
  delete c.override;
  seen = data.seen;
  dirty = !data.config;
  render();
}
const brand =
  '<img class="brand" src="/beacon.svg" alt="First Baptist Commerce · Beacon">';
function login(setup = false) {
  main.innerHTML = `<form><div class="mast">${brand}</div><h1>${setup ? "Set up access" : "Welcome back"}</h1><p>${setup ? "Choose your administrator password." : "Sign in to manage your church displays."}</p><label>${setup ? "One-time code" : "Password"}<input type=password required name=password autocomplete=current-password></label>${setup ? "<label>New password · 12+ characters<input required minlength=12 type=password name=next autocomplete=new-password></label>" : ""}<button>${setup ? "Create login" : "Sign in"} →</button><button type=button class=quiet>${setup ? "Back to sign in" : "First-time setup"}</button></form>`;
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
  $("#publish").disabled = false;
  $("#publish").textContent = "Publish changes";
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
const heartbeat = (s) => seen.find((r) => r.id === s.id);
const online = (s) => Date.now() - heartbeat(s)?.t < 45000;
function summary(s) {
  const row = heartbeat(s);
  if (!row) return '<span class="tag">Not connected</span>';
  if (!online(s))
    return (
      '<span class="tag">Offline</span><small>Last seen ' +
      new Date(row.t).toLocaleString() +
      "</small>"
    );
  const info = row.info
    .replace(/^Browser · /, "")
    .replace("Fallback • waiting for feed", "Playlist · waiting for feed");
  return (
    '<span class="tag online">Online</span><small>' + esc(info) + "</small>"
  );
}
function openPreview(s) {
  const lists = playbackLists(c, s);
  const layouts = c.layouts.filter((l) => !!l.wide === !(s.rotation % 180));
  const data = {
    screen: {
      name: s.name,
      rotation: s.rotation,
      volume: s.volume,
      autoLayout: s.autoLayout,
    },
    layouts,
    lists,
    clock: c.clock,
    zone: c.zone,
    mute: c.mute,
    draft: dirty,
  };
  const win = window.open(
    "about:blank",
    "_blank",
    s.rotation % 180
      ? "popup,width=530,height=920"
      : "popup,width=1080,height=700",
  );
  if (!win) throw Error("Allow pop-ups for Beacon to preview this screen.");
  try {
    win.sessionStorage.removeItem("browserScreen");
    win.sessionStorage.setItem("previewData", JSON.stringify(data));
    win.opener = null;
    win.location.replace("/screen#preview");
  } catch (error) {
    win.close();
    throw error;
  }
}
const previewButton = (s) =>
  btn("Preview", () => openPreview(s), "previewButton");
function identity(s) {
  const vertical = s.rotation % 180;
  return `<div class="identity"><i class="displayIcon ${vertical ? "vertical" : ""}" aria-hidden="true"></i><div><b>${esc(s.name || "Untitled screen")}</b><small>${s.browser ? "Browser" : "Player"} · ${vertical ? "Portrait" : "Landscape"}</small></div></div>`;
}
function cards() {
  return (
    c.screens
      .map((s, i) => {
        const list = c.lists.find((l) => l.id === s.list) || c.lists[0];
        const audio = c.audioLists.find(
          (a) => a.id === (s.audio || c.defaultAudio),
        );
        const layout = c.layouts.find((l) => l.id === s.autoLayout);
        return `<article class="displayRow">${identity(s)}<div class="health">${summary(s)}</div><div class="assigned"><b>${esc(list?.name ?? "Welcome")}</b><small>${esc(audio?.name || "No music")} · ${c.mute ? "Muted" : s.volume + "%"}</small></div><div class="automatic">${esc(layout?.name || "Off")}</div><div class="actions">${previewButton(s)}${btn(
          "Edit",
          () => {
            editing = i;
            tab = "Screens";
            render();
            document
              .querySelector(".expanded")
              .scrollIntoView({ block: "nearest" });
          },
        )}</div></article>`;
      })
      .join("") ||
    "<article>No screens yet. Add your first display under Screens.</article>"
  );
}
function overview() {
  const count = c.screens.filter(online).length;
  return `<div class="metrics"><div><span>Online</span><b>${count} <small>of ${c.screens.length} screens</small></b></div><div><span>Automatic live</span><b>${c.screens.filter((s) => s.autoLayout).length} <small>enabled</small></b></div><div><span>Audio</span>${btn(
    c.mute ? "Unmute all" : "Mute all",
    async () => {
      if (dirty) throw Error("Publish edits before changing global audio.");
      c.mute = !c.mute;
      try {
        await publish();
      } catch (e) {
        c.mute = !c.mute;
        throw e;
      }
    },
    "quiet",
  )}</div></div>
 <div class="sectionHead"><h2>Displays</h2>${btn("Refresh status", async () => {
   seen = (await api("state")).seen;
   render();
   toast("Status updated");
 })}</div>
 <div class="fleet"><div class="displayRow headings"><span>Screen</span><span>Connection</span><span>Slides & music</span><span>Auto layout</span><span></span></div>${cards()}</div>
 <p class="note">Preview shows your current edits in a separate window. Try a live layout with sample video from anywhere.</p>`;
}
function launchScreen(s) {
  if (!published.has(s.id)) throw Error("Publish the new screen first.");
  const win = window.open(
    "about:blank",
    "_blank",
    s.rotation % 180
      ? "popup,width=540,height=900"
      : "popup,width=1080,height=640",
  );
  if (!win) throw Error("Allow pop-ups for this portal and try again.");
  win.sessionStorage.setItem("browserScreen", s.id);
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
let editing = -1;
function screens() {
  const add = (browser) =>
    refresh(() => {
      editing = c.screens.length;
      c.screens.push({
        ...screen(browser ? "Browser screen" : "New screen"),
        browser,
      });
    });
  return (
    `<div class="row screenTools">${btn("+ Add player", add(false), "")}${btn("+ Add browser screen", add(true))}</div>` +
    c.screens
      .map((s, i) => {
        const open = editing === i;
        return `<article class="device ${open ? "expanded" : ""}"><div class="deviceHead">${identity(s)}<div class="health">${summary(s)}</div><div class="actions">${s.browser ? btn("Open browser screen", () => launchScreen(s), "") : ""}${previewButton(s)}${btn(
          open ? "Done" : "Edit",
          () => {
            editing = open ? -1 : i;
            render();
          },
        )}</div></div>${
          open
            ? `
 <hr><div class="settings">${field("Screen name", s, "name")}${select(
   s.browser ? "Display shape" : "Mount correction",
   s,
   "rotation",
   (s.browser
     ? ["Landscape", "Portrait"]
     : ["Landscape", "90° clockwise", "180°", "90° counterclockwise"]
   ).map((name, i) => ({ name, id: i * 90 })),
   render,
 )}${field("Volume %", s, "volume", "number")}${select("Slide playlist", s, "list", [{ id: "", name: "Default" }, ...c.lists])}${select("Background audio", s, "audio", [{ id: "", name: "Use default" }, ...audioOptions()])}</div>
 ${autoControl(s)}
 <div class="sectionHead">${
   s.browser
     ? "<small>Open browser screen uses published settings.</small>"
     : `<details><summary>Pair this player</summary><p>Publish first. Enter the portal address and private token on the Pi.</p><code>${location.origin}<br>${s.id}</code><br>${btn(
         "Replace token",
         () => {
           if (
             !confirm(
               "Replacing the token will disconnect this player once published. Continue?",
             )
           )
             return;
           const id = uid();
           for (const r of c.rules) if (r.screen === s.id) r.screen = id;
           s.id = id;
           change();
           render();
         },
       )}</details>`
 }${btn(
   "Remove screen",
   () => {
     if (
       !confirm("Remove this screen and its scheduled services when published?")
     )
       return;
     c.rules = c.rules.filter((r) => r.screen !== s.id);
     c.screens.splice(i, 1);
     editing = -1;
     change();
     render();
   },
   "danger",
 )}</div>`
            : ""
        }</article>`;
      })
      .join("")
  );
}
function schedule() {
  return (
    `<article><div class=row>${field("Church time zone (IANA)", c, "zone")}${field("Live feed URL (WHEP)", c, "url")}</div></article><p>Live windows repeat weekly unless a date is set. The first matching window wins. Outside these windows, each screen follows its automatic live setting.</p>` +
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
    (!c.layouts.length
      ? "<p>Create a layout before adding a service.</p>"
      : btn(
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
        ))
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
      mediaQuery = mediaType = "";
      if (artwork) artwork.bg = id;
      change();
      render();
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  toast("Uploaded · publish to save your library");
}
let mediaQuery = "",
  mediaType = "";
function filterMedia() {
  mediaQuery = $("#mediaQuery").value;
  mediaType = $("#mediaType").value;
  let count = 0;
  document.querySelectorAll(".library article").forEach((card, i) => {
    const m = c.media[i];
    card.hidden = !!(
      (mediaType && m.type !== mediaType) ||
      !m.name.toLowerCase().includes(mediaQuery.trim().toLowerCase())
    );
    if (!card.hidden) count++;
    else card.querySelector("audio,video")?.pause();
  });
  $("#mediaCount").textContent = count + " of " + c.media.length + " files";
  $("#emptyMedia").hidden = count > 0;
}
function library() {
  return (
    `<article class="row uploadBar"><label class=upload>+ Upload media<input hidden style="display:none" type=file multiple accept=".jpg,.jpeg,.png,.webp,.mp4,.webm,.mp3,.m4a,.ogg"></label> <small>Images, video and audio · 90 MB per file</small></article>
 <div class="mediaTools"><input id="mediaQuery" type="search" placeholder="Find media by name" aria-label="Find media by name"><select id="mediaType" aria-label="Filter by type"><option value="">All types</option><option value="image">Images</option><option value="video">Videos</option><option value="audio">Audio</option></select><small role="status" id="mediaCount"></small></div>
 <p id="emptyMedia" hidden>${c.media.length ? "No matches. Try a different name or file type." : "Upload a file to start your media library."}</p><div class="grid library">` +
    c.media
      .map((m, i) => {
        const src = "/api/file/" + m.id;
        return `<article>${m.type === "image" ? '<img alt="" loading=lazy src="' + src + '">' : "<" + m.type + ' controls preload=none src="' + src + '"></' + m.type + ">"}<p>${esc(m.name)}</p>${btn(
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
function deleteButton(arr, index, set) {
  const item = arr[index];
  if (!item) return "";
  const slides = arr === c.lists,
    audio = arr === c.audioLists;
  const kind = slides ? "playlist" : audio ? "audio playlist" : "layout";
  return btn(
    "Delete " + kind,
    () => {
      const affected = c.screens.filter((s) =>
        slides
          ? (s.list || arr[0].id) === item.id
          : audio
            ? (s.audio || c.defaultAudio) === item.id
            : s.autoLayout === item.id,
      );
      const rules =
        slides || audio ? [] : c.rules.filter((r) => r.layout === item.id);
      const fallback = arr.find((x) => x !== item);
      const effect = slides
        ? fallback
          ? "Switch slides to “" + fallback.name + "”"
          : "Show the Welcome screen"
        : audio
          ? "Stop background music"
          : "Turn off automatic live switching";
      const message = [
        "Delete " + kind + " “" + item.name + "”?",
        affected.length &&
          effect + " on " + affected.map((s) => s.name).join(", ") + ".",
        rules.length &&
          "Also remove scheduled services: " +
            rules
              .map(
                (r) =>
                  (r.date ||
                    ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][r.day]) +
                  " " +
                  r.start,
              )
              .join(", ") +
            ".",
        "Media stays in the library. Publish changes to apply.",
      ]
        .filter(Boolean)
        .join("\n\n");
      if (!confirm(message)) return;
      for (const screen of affected) {
        if (slides) screen.list = "";
        else if (audio) screen.audio = "off";
        else screen.autoLayout = "";
      }
      if (audio && c.defaultAudio === item.id) c.defaultAudio = "off";
      if (rules.length) c.rules = c.rules.filter((r) => r.layout !== item.id);
      arr.splice(index, 1);
      set(Math.max(0, Math.min(index, arr.length - 1)));
      change();
      render();
    },
    "danger",
  );
}
function chooser(arr, index, set, add) {
  return (
    "<div class=chooser>" +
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
    deleteButton(arr, index, set) +
    "</div><br>"
  );
}
function playlists() {
  const l = c.lists[li];
  if (!l)
    return (
      chooser(c.lists, li, (i) => (li = i), list) +
      "<p>Create a playlist to add slides.</p>"
    );
  return (
    '<div class="playlistTools">' +
    chooser(c.lists, li, (i) => (li = i), list) +
    `${field("Playlist name", l, "name")}</div>` +
    playlistClock(l) +
    "<div id=storyboard></div>"
  );
}
let ai = 0;
const audioOptions = () => [{ id: "off", name: "No music" }, ...c.audioLists];
function audioPage() {
  const a = c.audioLists[ai];
  if (!a)
    return (
      chooser(
        c.audioLists,
        ai,
        (i) => (ai = i),
        (name) => ({ id: uid(), name, music: [] }),
      ) + "<p>Create an audio playlist to add music.</p>"
    );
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
        return `<div class="row track" draggable=true data-list="${key}" data-i="${i}"><span>⠿  ${esc(m.name)}</span> ${m.type === "image" ? field("Seconds", m, "seconds", "number") : Math.round(m.seconds) + "s"} ${i ? btn("↑", move(i - 1)) : ""}${i < arr.length - 1 ? btn("↓", move(i + 1)) : ""}${remove(arr, i)}</div>`;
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
function playlistClock(l) {
  const assigned = c.screens.find((s) => (s.list || c.lists[0]?.id) === l.id);
  const wide = assigned && !(assigned.rotation % 180);
  return `<article class="clockPanel"><details id="clockPanel"><summary>Playlist clock <small>Drag to position</small></summary>
 <div class="clockEditor"><div>
 <p>Drag the time over a slide or click to place it. This clock is shared across all playlists.</p>
 <label>Preview shape<select id="clockShape"><option value="portrait">Portrait</option><option value="landscape" ${wide ? "selected" : ""}>Landscape</option></select></label>
 <label>Preview slide<select id="clockSlide"></select></label>
 ${clockFields(c.clock)}
 </div>
 <div id="stage" class="clockStage"><div id="clockArt"></div><div id="stamp">10:30 AM</div></div></div>
 </details></article>`;
}
function updateClockSlides() {
  const menu = $("#clockSlide"),
    current = menu.value;
  const slides = c.lists[li].slides;
  menu.replaceChildren(
    ...slides.map((m, i) => new Option(i + 1 + " · " + m.name, m.id)),
  );
  if (!slides.length) menu.add(new Option("Default background", ""));
  if (slides.some((m) => m.id === current)) menu.value = current;
  menu.disabled = !slides.length;
  function update() {
    const stage = $("#stage"),
      art = $("#clockArt");
    const wide = $("#clockShape").value === "landscape";
    stage.style.aspectRatio = wide ? "16/9" : "9/16";
    stage.style.width = wide ? "100%" : "min(100%,300px)";
    const m = slides.find((m) => m.id === menu.value);
    art.replaceChildren();
    if (m && $("#clockPanel").open) {
      const el = document.createElement(m.type === "image" ? "img" : "video");
      el.muted = true;
      el.playsInline = true;
      el.draggable = false;
      el.src = "/api/file/" + m.id + (m.type === "video" ? "#t=0.1" : "");
      art.append(el);
    }
    preview();
  }
  menu.onchange =
    $("#clockShape").onchange =
    $("#clockPanel").ontoggle =
      update;
  update();
}
const shadows = {
  Default: "0 1px 6px",
  Soft: "0 .04em .12em",
  Strong: "0 .06em .055em",
  Glow: "0 0 .14em",
  None: "",
};
function clockFields(l) {
  l.shadowStyle ??= "Default";
  l.shadowColor ??= "#000000";
  const applyShadow = () => {
    const offset = shadows[l.shadowStyle];
    l.textShadow = offset ? offset + " " + l.shadowColor : "none";
    preview();
  };

  return `<div class=row>${field("Show time ", l, "show", "checkbox", [], preview)}</div><div class=row><label>Size<input type="range" min="2" max="18" step="0.25" value="${Number(l.size)}" data-a="${act(
    (el) => {
      l.size = Number(el.value);
      change();
      preview();
    },
  )}"></label>${field("Color", l, "color", "color", [], preview)}${select(
    "Font",
    l,
    "font",
    ["Georgia", "Arial", "monospace"].map((name) => ({ name, id: name })),
    preview,
  )}</div><div class=row>${select(
    "Shadow",
    l,
    "shadowStyle",
    Object.keys(shadows).map((name) => ({ name, id: name })),
    applyShadow,
  )}${field("Shadow color", l, "shadowColor", "color", [], applyShadow)}</div>`;
}
function layouts() {
  const l = c.layouts[di];
  if (!l)
    return (
      chooser(c.layouts, di, (i) => (di = i), layout) +
      "<p>Create a layout to position your live feed.</p>"
    );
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
  const l = tab === "Playlists" ? c.clock : c.layouts[di],
    stamp = $("#stamp"),
    win = $("#window");
  stage.style.backgroundImage = l.bg ? "url(/api/file/" + l.bg + ")" : "";
  Object.assign(stamp.style, {
    display: l.show ? "block" : "none",
    font: l.size + "cqmin " + l.font,
    color: l.color,
    textShadow: l.textShadow || "0 1px 6px black",
    left: l.cx + "%",
    top: l.cy + "%",
  });
  stamp.tabIndex = 0;
  stamp.setAttribute(
    "aria-label",
    "Clock position. Drag or move with arrow keys.",
  );
  function position(cx, cy) {
    const bounds = stage.getBoundingClientRect();
    if (!bounds.width || !l.show) return;
    const area = stamp.getBoundingClientRect();
    l.cx = Math.max(0, Math.min(100 * (1 - area.width / bounds.width), cx));
    l.cy = Math.max(0, Math.min(100 * (1 - area.height / bounds.height), cy));
    change();
    preview();
  }
  stamp.onkeydown = (e) => {
    const step = e.shiftKey ? 5 : 0.5;
    const diff = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }[e.key];
    if (diff) {
      e.preventDefault();
      position(l.cx + diff[0], l.cy + diff[1]);
    }
  };
  stage.onclick = (e) => {
    if (e.target !== stage) return;
    const b = stage.getBoundingClientRect(),
      a = stamp.getBoundingClientRect();
    position(
      (100 * (e.clientX - b.left - a.width / 2)) / b.width,
      (100 * (e.clientY - b.top - a.height / 2)) / b.height,
    );
  };
  if (win) {
    const rect = videoRect(l, l.wide);
    Object.assign(win.style, {
      width: rect.w + "%",
      left: rect.x + "%",
      top: rect.y + "%",
    });
  }
  for (const el of [stamp, win].filter(Boolean)) {
    el.onpointerdown = (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      el.setPointerCapture(e.pointerId);
      const initial = { ...l },
        corner = e.target.dataset.corner,
        bounds = stage.getBoundingClientRect();
      el.onpointermove = (m) => {
        if (m.pointerId !== e.pointerId || !el.hasPointerCapture(m.pointerId))
          return;
        const dx = (100 * (m.clientX - e.clientX)) / bounds.width,
          dy = (100 * (m.clientY - e.clientY)) / bounds.height;
        if (el === stamp) position(initial.cx + dx, initial.cy + dy);
        else {
          Object.assign(l, videoRect(initial, l.wide, corner, dx, dy));
          change();
          preview();
        }
      };
      el.onlostpointercapture = () => {
        el.onpointermove = null;
      };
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
  main.innerHTML = `<header>${brand}<div class=row>${btn(
    "Sign out",
    async () => {
      if (!dirty || confirm("Discard unpublished changes?")) {
        await api("logout", {});
        dirty = false;
        location.reload();
      }
    },
  )}<button id=publish data-a=${act(publish)} ${dirty ? "" : "disabled"}>${dirty ? "Publish changes" : "Published ✓"}</button></div></header><nav>${Object.keys(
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
  $("nav .active").setAttribute("aria-current", "page");
  preview();
  if (tab === "Layouts" && $("#art"))
    $("#art").onchange = (e) => {
      const file = e.target.files[0];
      if (file?.type.startsWith("image/"))
        upload([file], c.layouts[di]).catch((err) => toast(err.message));
    };
  if (tab === "Playlists" && $("#storyboard"))
    mountSlides({
      root: $("#storyboard"),
      updateClockSlides,
      slides: c.lists[li].slides,
      media: c.media,
      change,
      esc,
      upload,
      toast,
    });
  if (tab === "Media") {
    $("#mediaQuery").value = mediaQuery;
    $("#mediaType").value = mediaType;
    $("#mediaQuery").oninput = $("#mediaType").onchange = filterMedia;
    filterMedia();
    $("input[type=file]").onchange = (e) =>
      upload([...e.target.files]).catch((err) => toast(err.message));
  }
}
load().catch(() => login());
