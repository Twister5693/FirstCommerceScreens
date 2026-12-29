import { position, active } from "./schedule.js";
const $ = (s) => document.querySelector(s),
  music = $("audio"),
  clip = $("#clip"),
  slide = $("#slide"),
  live = $("#live"),
  frame = $("#frame"),
  clock = $("time"),
  box = $("main");
const browser = location.pathname === "/screen";
const media = browser ? "/api/file/" : "/media/";
const sound = document.createElement("button");
if (browser) {
  sound.textContent = "Enable sound";
  sound.hidden = true;
  sound.style.cssText =
    "position:fixed;bottom:5%;left:50%;transform:translateX(-50%);padding:14px 24px;border:1px solid #ffffff66;border-radius:30px;background:#123831;color:white;font:600 16px system-ui;cursor:pointer;pointer-events:auto";
  document.body.append(sound);
  live.muted = music.muted = true;
  window.addEventListener("click", () => {
    if (previewData) return;
    live.muted = music.muted = false;
    sound.hidden = true;
    tick();
    if (live.srcObject) live.play().catch(() => {});
  });
}
let c,
  delta = 0,
  status = "Starting",
  peer,
  source = "",
  lastFrame = 0,
  retry = 0,
  started = 0;
let pollTimer,
  requestNumber = 0;
const previewData =
  browser &&
  location.hash === "#preview" &&
  sessionStorage.getItem("previewData");
let sampleId = "";
if (previewData) {
  c = JSON.parse(previewData);
  document.title = c.screen.name + " · Beacon preview";
  const tools = document.createElement("aside");
  tools.innerHTML =
    '<strong></strong><select aria-label="Preview content"></select><button>Enable sound</button>';
  tools.querySelector("strong").textContent =
    c.screen.name + (c.draft ? " · Draft preview" : " · Preview");
  const menu = tools.querySelector("select");
  menu.add(new Option("Playlist", ""));
  for (const l of c.layouts)
    menu.add(
      new Option(
        "Sample live · " +
          l.name +
          (l.id === c.screen.autoLayout ? " (auto)" : ""),
        l.id,
      ),
    );
  const audio = tools.querySelector("button");
  audio.onclick = () => {
    music.muted = !music.muted;
    audio.textContent = music.muted ? "Enable sound" : "Mute";
    tick();
  };
  audio.hidden = c.mute || !c.screen.volume || !c.lists[0].music.length;
  tools.onclick = (e) => e.stopPropagation();
  document.body.append(tools);
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext("2d");
  let timer;
  function draw() {
    const t = Date.now() / 1000;
    const color = ctx.createLinearGradient(0, 0, 1280, 720);
    color.addColorStop(0, "#0f2741");
    color.addColorStop(1, "#42655f");
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1280, 720);
    ctx.strokeStyle = "#9aae9a";
    ctx.lineWidth = 4;
    for (let i = 0; i < 7; i++) {
      ctx.beginPath();
      ctx.arc(1170, 660, 200 + i * 42 + Math.sin(t) * 36, 0, 2 * Math.PI);
      ctx.stroke();
    }
    ctx.fillStyle = "white";
    ctx.font = "bold 66px system-ui";
    ctx.fillText("Sample live video", 70, 355);
    ctx.font = "34px system-ui";
    ctx.fillText("Beacon   /   16:9", 74, 418);
    ctx.fillStyle = "#9aae9a";
    ctx.fillRect(0, 704, (1280 * (t % 6)) / 6, 16);
  }
  menu.onchange = () => {
    sampleId = menu.value;
    clearInterval(timer);
    if (sampleId) {
      draw();
      timer = setInterval(draw, 66);
      if (!live.srcObject) live.srcObject = canvas.captureStream(15);
      live.muted = true;
      live.play().catch(() => {});
    } else if (live.srcObject) {
      freezeLive();
      live.srcObject.getTracks().forEach((track) => track.stop());
      live.srcObject = null;
    }
    tick();
  };
}
if (browser && !previewData && "BroadcastChannel" in window) {
  const updates = new BroadcastChannel("screen-updates");
  updates.onmessage = () => poll();
}
async function poll() {
  clearTimeout(pollTimer);
  const request = ++requestNumber;
  try {
    const response = browser
      ? await fetch("/api/sync", {
          method: "POST",
          headers: {
            Authorization: "Bearer " + sessionStorage.getItem("browserScreen"),
          },
          body: "Browser · " + status,
        })
      : await fetch("/state?status=" + encodeURIComponent(status));
    if (request !== requestNumber) return;
    if (browser && [403, 404].includes(response.status)) {
      c = null;
      sound.hidden = true;
      stop();
      music.pause();
      clip.pause();
      box.textContent = "Screen unavailable. Reopen from Screens.";
      box.style.cssText =
        "width:100%;height:100%;transform:translate(-50%,-50%);display:grid;place-items:center";
      return;
    }
    const next = await response.json();
    if (request !== requestNumber) return;
    if (browser) document.title = next.screen.name;

    if (next) {
      c = next;
      delta = c.now - Date.now();
    }
  } catch {
    /* retry temporary network failures */
  } finally {
    if (request === requestNumber)
      pollTimer = setTimeout(poll, browser ? 5000 : 2000);
  }
}
if (!previewData) poll();
const service = $("#service");
const still = document.createElement("canvas");
still.hidden = true;
service.insertBefore(still, service.querySelector("time"));
function freezeLive() {
  if ((!lastFrame && !previewData) || live.readyState < 2 || !live.videoWidth)
    return;
  still.width = live.videoWidth;
  still.height = live.videoHeight;
  still.style.cssText = live.style.cssText;
  still.getContext("2d").drawImage(live, 0, 0);
  still.hidden = false;
}
function stop() {
  if (peer) freezeLive();
  peer?.close();
  peer = null;
  source = "";
  lastFrame = 0;
  live.srcObject = null;
  retry = Date.now() + 3000;
}
async function connect(url) {
  const pc = (peer = new RTCPeerConnection());
  started = Date.now();
  source = url;
  live.volume = 0;
  pc.ontrack = (e) => {
    if (peer !== pc) return;
    if (!live.srcObject) live.srcObject = new MediaStream();
    live.srcObject.addTrack(e.track);
    if (e.track.kind === "video")
      e.track.onended = () => {
        if (peer === pc) stop();
      };
    live.play().catch(() => {});
  };
  const observe = () => {
    if (peer === pc) {
      const first = !lastFrame;
      lastFrame = Date.now();
      if (first) tick();
      live.requestVideoFrameCallback(observe);
    }
  };
  live.requestVideoFrameCallback(observe);
  try {
    for (const kind of ["audio", "video"])
      pc.addTransceiver(kind, { direction: "recvonly" });
    await pc.setLocalDescription(await pc.createOffer());
    for (let i = 0; i < 30 && pc.iceGatheringState !== "complete"; i++)
      await new Promise((r) => setTimeout(r, 50));
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/sdp" },
      body: pc.localDescription.sdp,
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) throw Error();
    await pc.setRemoteDescription({ type: "answer", sdp: await res.text() });
  } catch {
    if (peer === pc) stop();
  }
}
function timed(el, pos) {
  if (!pos.item) {
    el.pause();
    return;
  }
  const path =
    media +
    pos.item.id +
    (browser && el === music && c.audioRestart
      ? "?restart=" + c.audioRestart
      : "");
  if (el.getAttribute("src") !== path) {
    if (el === music) {
      // Align once when joining a track. Repeated seeks interrupt the decoder.
      const loadedAt = performance.now();
      el.onloadedmetadata = () => {
        el.onloadedmetadata = null;
        const offset = pos.offset + (performance.now() - loadedAt) / 1000;
        if (offset > 0.25 && offset < el.duration) el.currentTime = offset;
      };
    }
    el.src = path;
    el.nextSeek = 0;
  }
  if (
    el !== music &&
    el.readyState &&
    !el.seeking &&
    el.seekable.length &&
    performance.now() >= el.nextSeek &&
    pos.offset <= el.seekable.end(el.seekable.length - 1) &&
    Math.abs(el.currentTime - pos.offset) > 0.18
  ) {
    el.currentTime = pos.offset;
    el.nextSeek = performance.now() + 2000;
  }
  if (el.paused)
    el.play().catch((err) => {
      if (browser && el === music && err.name === "NotAllowedError")
        music.muted = true;
    });
}
function image(el, id) {
  el.hidden = !id;
  if (id && el.getAttribute("src") !== media + id) el.src = media + id;
}
function place(el, x, y) {
  el.style.left = x + "%";
  el.style.top = y + "%";
}
// Keep the outgoing frame on top until the next visual can paint.
const outgoing = document.createElement("canvas");
outgoing.style.cssText =
  "position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:linear-gradient(145deg,#154858,#0b1e33)";
outgoing.hidden = true;
$("#service").before(outgoing);
let lastVisual, fade;
function transition(item) {
  if (lastVisual === item?.id) return;
  const previous = clip.hidden ? slide : clip;
  const width = previous.videoWidth || previous.naturalWidth;
  const height = previous.videoHeight || previous.naturalHeight;
  fade?.cancel();
  outgoing.hidden = true;
  if (lastVisual && item && width && height) {
    outgoing.width = width;
    outgoing.height = height;
    outgoing.getContext("2d").drawImage(previous, 0, 0);
    outgoing.hidden = false;
    const next = item.type === "video" ? clip : slide;
    const start = () => {
      if (lastVisual !== item.id || outgoing.hidden || fade) return;
      fade = outgoing.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: Math.min(850, item.seconds * 500),
        easing: "ease-in-out",
      });
      fade.onfinish = () => {
        outgoing.hidden = true;
        fade = null;
      };
    };
    fade = null;
    next.addEventListener(next === clip ? "loadeddata" : "load", start, {
      once: true,
    });
    setTimeout(start, 2000);
  }
  lastVisual = item?.id;
}
function tick() {
  if (!c) return;
  const now = Date.now() + delta,
    s = c.screen,
    turned = s.rotation % 180;
  Object.assign(box.style, {
    width: turned ? "100vh" : "100vw",
    height: turned ? "100vw" : "100vh",
    transform: "translate(-50%,-50%) rotate(" + s.rotation + "deg)",
  });
  if (browser) {
    const ratio = turned ? 9 / 16 : 16 / 9;
    const top = previewData ? $("aside").offsetHeight : 0;
    const width = Math.min(innerWidth, (innerHeight - top) * ratio);
    Object.assign(box.style, {
      top: (innerHeight + top) / 2 + "px",
      width: width + "px",
      height: width / ratio + "px",
      transform: "translate(-50%,-50%)",
    });
  }
  const selected = previewData ? sampleId : active(c, now);
  const layout = c.layouts.find((l) => l.id === selected);
  if (
    peer &&
    (!layout ||
      source !== c.url ||
      Date.now() - (lastFrame || started) > (lastFrame ? 3500 : 10000))
  )
    stop();
  if (layout && c.url && !peer && Date.now() > retry) connect(c.url);
  const on = !!(layout && (previewData ? sampleId : lastFrame));

  status = on ? "Live" : layout ? "Fallback • waiting for feed" : "Playlist";
  service.classList.toggle("active", on);
  if (on) {
    still.hidden = true;
    image(frame, layout.bg);
    const width = Math.min(100, Math.max(10, layout.w));
    place(
      live,
      Math.max(0, Math.min(layout.x, 100 - width)),
      Math.max(
        0,
        Math.min(
          layout.y,
          100 - (((width * box.clientWidth) / box.clientHeight) * 9) / 16,
        ),
      ),
    );
    live.style.width = width + "%";
  }
  updateClock(clock, c.clock);
  if (on) updateClock($("#service time"), layout);
  function updateClock(clock, style) {
    place(clock, style.cx, style.cy);
    clock.style.font = style.size + "cqmin " + style.font;
    clock.style.color = style.color;
    clock.style.textShadow = style.textShadow || "";
    clock.textContent = style.show
      ? new Date(now).toLocaleTimeString("en-US", {
          timeZone: c.zone,
          hour: "numeric",
          minute: "2-digit",
        })
      : "";
  }
  const list = c.lists.find((l) => l.id === s.list) || c.lists[0];
  const visual = position(list.slides, now),
    video = visual.item?.type === "video";
  transition(visual.item);
  image(slide, !video && visual.item?.id);
  clip.hidden = !video;
  timed(clip, video ? visual : {});
  $("section").hidden = !!visual.item;
  $("section").style.visibility = $("section").hidden ? "hidden" : "visible";
  const volume = c.mute ? 0 : s.volume / 100;
  if (browser) {
    sound.hidden =
      !!previewData ||
      !volume ||
      !(on || list.music.length) ||
      !(on ? live : music).muted;
    if (!on && list.music.length && music.error)
      status = "Audio failed to load";
    else if (!sound.hidden) status += " · waiting for sound";
  }
  if (on) {
    music.volume = 0;
    if (!music.paused) music.pause();
    music.restart = null;
    live.volume = volume;
    return;
  }
  live.volume = 0;
  music.volume = volume;
  // Let the decoder repeat a single track even when browser timers slow down.
  music.loop = list.music.length === 1;
  const restart = c.audioRestart || 0;
  if (music.restart !== restart) {
    music.restart = restart;
    music.pause();
    music.removeAttribute("src");
    music.load();
    music.scheduledStart = null;
  }
  const song = position(list.music, Math.max(0, now - restart));
  // Track the scheduled start, including consecutive copies of the same file.
  const start = song.item ? Math.round(now - song.offset * 1000) : null;
  if (start !== music.scheduledStart) {
    music.scheduledStart = start;
    if (
      music.ended &&
      song.item &&
      music.getAttribute("src")?.split("?")[0] === media + song.item.id
    )
      music.currentTime = 0;
  } else if (music.ended && song.item) {
    // An early decoder end must not replay the tail before the next slot.
    return;
  }
  timed(music, song);
}
// Advance immediately across the last-to-first boundary, even in a background tab.
music.addEventListener("ended", tick);
setInterval(tick, 150);
if (!browser)
  for (const event of ["keydown", "contextmenu", "pointerdown", "touchstart"])
    window.addEventListener(event, (e) => e.preventDefault(), {
      passive: false,
    });
