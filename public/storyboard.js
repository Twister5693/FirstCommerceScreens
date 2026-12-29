function duration(seconds) {
  const n = Math.round(seconds);
  return [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60]
    .map((v) => String(v).padStart(2, "0"))
    .join(":");
}

export function mountSlides({
  root,
  updateClockSlides = () => {},
  slides,
  media,
  change,
  esc,
  upload,
  toast,
}) {
  const files = media.filter((m) => ["image", "video"].includes(m.type));
  const find = (s) => root.querySelector(s);
  root.innerHTML = `<article class="sequence">
 <div class="sectionHead"><h2>Slide order</h2><small role="status"></small><button id="playSlides">Preview playlist</button></div>
 <div class="strip" aria-label="Slides in playback order" tabindex="0"></div>
 <small>Drag to reorder or use the arrows. Click a thumbnail to preview. Videos play muted.</small>
 </article>
 <article class="shelf"><div class="sectionHead"><h2>Media library</h2><button id="uploadSlides" class="quiet">+ Upload media</button><input hidden type="file" multiple accept=".jpg,.jpeg,.png,.webp,.mp4,.webm"></div>
 <div class="mediaTools"><input type="search" placeholder="Search images and videos" aria-label="Search images and videos"><select aria-label="Media type"><option value="">All media</option><option value="image">Images</option><option value="video">Videos</option></select><small role="status"></small></div>
 <div class="assetGrid"></div><p class="note" hidden>No matches. Try another search or media type.</p></article>
 <dialog aria-label="Media preview"><div class="sectionHead"><b></b><button class="quiet">Close</button></div><div class="viewer"></div></dialog>`;
  const strip = find(".strip"),
    grid = find(".assetGrid"),
    dialog = find("dialog"),
    viewer = find(".viewer");
  const url = (m) => "/api/file/" + encodeURIComponent(m.id);
  const thumb = (m) =>
    `<button draggable="true" class="thumb" aria-label="Preview ${esc(m.name)}">${m.type === "image" ? `<img draggable="false" loading="lazy" alt="" src="${url(m)}">` : `<video muted playsinline preload="metadata" src="${url(m)}#t=0.1"></video><span>Video</span>`}</button><b title="${esc(m.name)}">${esc(m.name)}</b>`;
  let timer;
  function show(items, index = 0) {
    const m = items[index];
    if (!m) return;
    if (!dialog.open) dialog.showModal();
    find("dialog b").textContent =
      (items.length > 1 ? index + 1 + " / " + items.length + "  ·  " : "") +
      m.name;
    const el = document.createElement(m.type === "image" ? "img" : "video");
    viewer.replaceChildren(el);
    const next = () => {
      if (dialog.open && el.isConnected)
        show(items, (index + 1) % items.length);
    };
    if (m.type === "video") {
      el.muted = true;
      el.controls = true;
      el.autoplay = true;
      el.playsInline = true;
      if (items.length > 1) el.onended = next;
    } else if (items.length > 1)
      el.onload = () => {
        if (el.isConnected)
          timer = setTimeout(next, Math.max(0.1, m.seconds) * 1000);
      };
    el.onerror = () => {
      if (el.isConnected) viewer.textContent = "Unable to load this file.";
    };
    el.src = url(m);
  }
  find("dialog button").onclick = () => dialog.close();
  dialog.onclose = () => {
    clearTimeout(timer);
    viewer.replaceChildren();
  };
  find("#playSlides").onclick = () => show(slides);
  const picker = find("input[type=file]");
  find("#uploadSlides").onclick = () => picker.click();
  picker.onchange = () =>
    upload([...picker.files]).catch((err) => toast(err.message));
  function total() {
    find(".sequence [role=status]").textContent =
      slides.length +
      " slide" +
      (slides.length === 1 ? "" : "s") +
      " · " +
      duration(slides.reduce((v, m) => v + Number(m.seconds), 0));
    find("#playSlides").disabled = !slides.length;
  }
  function draw(index) {
    strip.innerHTML =
      slides
        .map(
          (m, i) => `<div draggable="true" class="tile" data-position="${i}">
 ${thumb(m)}<div class="timing"><span>${i + 1}</span>${m.type === "image" ? `<input aria-label="Slide ${i + 1} seconds" type="number" min="0.1" step="any" value="${Number(m.seconds)}"> sec` : duration(m.seconds)}</div>
 <div class="slideActions"><button aria-label="Move slide ${i + 1} left" ${i ? "" : "disabled"}>←</button><button aria-label="Move slide ${i + 1} right" ${i < slides.length - 1 ? "" : "disabled"}>→</button><button>Remove</button></div></div>`,
        )
        .join("") || "<p>Add images or videos from the library below.</p>";
    total();
    updateClockSlides();
    if (index !== undefined) {
      change();
      const el = strip.children[index];
      if (el)
        strip.scrollLeft =
          el.offsetLeft - (strip.clientWidth - el.offsetWidth) / 2;
    }
  }
  function move(from, to) {
    if (from === to || !slides[from] || !slides[to]) return;
    slides.splice(to, 0, slides.splice(from, 1)[0]);
    draw(to);
  }
  strip.onclick = (e) => {
    const tile = e.target.closest(".tile"),
      button = e.target.closest("button");
    if (!tile || !button) return;
    const i = +tile.dataset.position;
    if (button.matches(".thumb")) return show([slides[i]]);
    const action = [...tile.querySelectorAll(".slideActions button")].indexOf(
      button,
    );
    if (action === 2) {
      slides.splice(i, 1);
      draw(Math.max(0, i - 1));
    } else move(i, i + (action === 0 ? -1 : 1));
  };
  strip.oninput = (e) => {
    const m = slides[+e.target.closest(".tile").dataset.position];
    m.seconds = Number(e.target.value);
    change();
    total();
  };
  let origin = null;
  strip.ondragstart = (e) => {
    e.stopPropagation();
    origin = +e.target.closest(".tile").dataset.position;
    e.dataTransfer.setData("text/plain", String(origin));
  };
  strip.ondragover = (e) => {
    e.preventDefault();
    const bounds = strip.getBoundingClientRect();
    if (e.clientX < bounds.left + 36) strip.scrollLeft -= 16;
    if (e.clientX > bounds.right - 36) strip.scrollLeft = 16;
  };
  strip.ondragend = () => {
    origin = null;
  };
  let draggedFile;
  grid.ondragstart = (e) => {
    e.stopPropagation();
    draggedFile = files[e.target.closest(".tile").dataset.file];
    e.dataTransfer.setData("text/plain", draggedFile.name);
    e.dataTransfer.effectAllowed = "copy";
  };
  grid.ondragend = () => {
    draggedFile = null;
  };
  strip.ondrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const target = e.target.closest(".tile");
    if (draggedFile) {
      const i = target ? +target.dataset.position : slides.length;
      slides.splice(i, 0, { ...draggedFile });
      draggedFile = null;
      draw(i);
      return;
    }
    if (target && origin !== null) move(origin, +target.dataset.position);
    origin = null;
  };
  grid.innerHTML = files
    .map(
      (m, i) =>
        `<div class="tile" draggable="true" data-file="${i}">${thumb(m)}<button class="quiet">+ Add</button></div>`,
    )
    .join("");
  grid.onclick = (e) => {
    const button = e.target.closest("button");
    if (!button) return;
    const m = files[+button.closest(".tile").dataset.file];
    if (button.matches(".thumb")) return show([m]);
    slides.push({ ...m });
    draw(slides.length - 1);
    toast("Added slide " + slides.length);
  };
  function filter() {
    const q = find("input[type=search]").value.trim().toLowerCase(),
      type = find("select").value;
    let count = 0;
    [...grid.children].forEach((el, i) => {
      const m = files[i];
      el.hidden =
        !m.name.toLowerCase().includes(q) || !!(type && type !== m.type);
      if (!el.hidden) count++;
    });
    find(".mediaTools small").textContent =
      count + " of " + files.length + " files";
    find(".note").hidden = !!count;
    if (!files.length)
      find(".note").textContent = "Upload an image or video to get started.";
  }
  find("input[type=search]").oninput = find("select").onchange = filter;
  filter();
  draw();
}
