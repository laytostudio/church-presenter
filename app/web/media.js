"use strict";
// ---------------------------------------------------------------- Media: my pictures & videos, background library, more graphics
let mediaFiles = [], mediaSel = "", mediaLive = null, usePickSpec = "";

// ---- sub tabs
function mediaTab(v) {
  document.querySelectorAll("#mediaTabs button").forEach((b) => b.classList.toggle("on", b.dataset.v === v));
  for (const k of ["mine", "library", "more"]) $("media-" + k).classList.toggle("hidden", k !== v);
  store.set("mediaTab", v);
}
document.querySelectorAll("#mediaTabs button").forEach((b) => b.onclick = () => mediaTab(b.dataset.v));
mediaTab(store.get("mediaTab", "mine"));

// ---- my pictures & videos (shown on their own, full screen)
async function loadMedia() {
  try { mediaFiles = await api("/api/backgrounds"); } catch { mediaFiles = []; }
  svcFiles = mediaFiles;
  renderMedia();
}
function renderMedia() {
  $("mFit").value = fitOf(fitFile()); $("mFit").disabled = !fitFile();
  const grid = $("mediaGrid");
  if (!mediaFiles.length) { grid.replaceChildren(el("div", "empty", "No pictures or videos yet. Click “+ Add pictures or videos”.")); return; }
  const files = [...mediaFiles.filter(CP.isVideo), ...mediaFiles.filter((n) => !CP.isVideo(n))];
  grid.replaceChildren(...files.map((name) => {
    const video = CP.isVideo(name);
    const t = el("div", "media-tile" + (name === mediaSel ? " sel" : "") + (mediaLive && mediaLive.file === name ? " live" : ""));
    const sw = el("div", "media-sw");
    if (video) {
      const v = document.createElement("video");
      v.muted = true; v.loop = true; v.preload = "metadata"; v.src = CP.fileUrl(name) + "#t=1";
      sw.append(v, el("span", "bg-play", "▶ video"));
      t.onmouseenter = () => v.play().catch(() => {});
      t.onmouseleave = () => v.pause();
    } else sw.style.background = `#000 url("${CP.fileUrl(name)}") center / cover`;
    const nm = el("div", "media-name", name.replace(/\.[^.]+$/, ""));
    const acts = el("div", "media-acts");
    const bgb = el("button", "small", "Use as background…");
    bgb.onclick = (e) => { e.stopPropagation(); openUsePick("file:" + name); };
    const del = el("button", "small ghost", "×"); del.title = video ? "Remove this video" : "Remove this picture";
    del.onclick = async (e) => {
      e.stopPropagation();
      if (!confirm(`Remove "${name}" from Church Presenter? (It is deleted from the backgrounds folder.)`)) return;
      await api("/api/backgrounds/delete", { name });
      const b = settings.display.backgrounds || {};
      const fix = {};
      for (const k of Object.keys(b)) if (b[k] === "file:" + name) fix[k] = "color:#000000";
      if (Object.keys(fix).length) await saveSome({ display: { backgrounds: fix } });
      loadMedia();
    };
    acts.append(bgb, del);
    t.append(sw, nm, acts);
    t.title = "Click = preview · Double-click = show it on screen";
    t.onclick = () => { mediaSel = name; showMedia(name); renderMedia(); };
    t.ondblclick = () => { mediaSel = name; live(() => showMedia(name)); };
    return t;
  }));
}
function mediaOpts() { return { loop: $("mLoop").checked, sound: $("mSound").checked }; }
// size on screen: stretched to the screen, unless another choice was made for that picture or video
const fitOf = (file) => store.get("mediaFits", {})[file] || "fill";
const fitFile = () => mediaSel || mediaLive?.file || "";
function showMedia(file, cur, action) {
  const media = { file, ...mediaOpts(), fit: fitOf(file) };
  if (action) media.action = action;
  goLive("media", "", "", cur || { kind: "media", file }, (CP.isVideo(file) ? "Video · " : "Picture · ") + file.replace(/\.[^.]+$/, ""), { media });
}
hooks.medialive.push((media) => { mediaLive = media; mediaSel = media.file; renderMediaNow(); renderMedia(); });
function renderMediaNow() {
  const on = mediaLive && cursor && (cursor.kind === "media" || (cursor.kind === "plan" && svc.items[cursor.index]?.type === "media")) && !cursor.cleared;
  $("mediaNow").textContent = on ? mediaLive.file : "No picture or video showing.";
  for (const id of ["mPlay", "mPause", "mRestart"]) $(id).disabled = !(on && CP.isVideo(mediaLive.file));
}
hooks.live.push(() => { renderMediaNow(); });
const resend = (action) => { if (mediaLive && !cursor?.cleared) live(() => showMedia(mediaLive.file, cursor, action)); };
$("mPlay").onclick = () => resend("play");
$("mPause").onclick = () => resend("pause");
$("mRestart").onclick = () => resend("restart");
for (const id of ["mLoop", "mSound"]) $(id).onchange = () => { store.set("mediaOpts", mediaOpts()); resend(); };
{ const o = store.get("mediaOpts", null); if (o) { $("mLoop").checked = !!o.loop; $("mSound").checked = !!o.sound; } }
$("mFit").onchange = () => {
  const f = fitFile(), fits = store.get("mediaFits", {});
  if ($("mFit").value === "fill") delete fits[f]; else fits[f] = $("mFit").value;
  store.set("mediaFits", fits);
  if (pending && pending.kind === "media" && pending.extra.media.file === f) { pending.extra.media.fit = fitOf(f); postPreview(); }
  if (mediaLive && mediaLive.file === f && cursor && (cursor.kind === "media" || (cursor.kind === "plan" && svc.items[cursor.index]?.type === "media"))) resend();
};
$("mClear").onclick = clearScreen;
$("mToPlan").onclick = () => { const f = mediaSel || mediaLive?.file; if (!f) return toast("Click a picture or video first."); svcAddMedia(f); };
$("openMediaFolder").onclick = () => api("/api/open-folder", { which: "backgrounds" });
$("mediaAdd").onclick = $("moreImport").onclick = () => $("mediaFile").click();
$("mediaFile").onchange = async (e) => {
  const btn = $("mediaAdd");
  btn.disabled = true;
  let added = 0;
  for (const f of e.target.files) {
    const mb = Math.round(f.size / 1048576);
    btn.textContent = `Adding ${f.name}${mb > 20 ? ` (${mb} MB, please wait…)` : "…"}`;
    const r = await fetch("/api/backgrounds/upload?name=" + encodeURIComponent(f.name), { method: "POST", body: f }).then((x) => x.json()).catch(() => ({ ok: false }));
    if (r.ok) { added++; mediaSel = r.name; } else toast(r.error || `Could not add ${f.name}`);
  }
  btn.disabled = false;
  btn.textContent = "+ Add pictures or videos";
  e.target.value = "";
  await loadMedia();
  if (added) { mediaTab("mine"); toast(added === 1 ? "Added. Double-click it to show it." : `${added} files added.`); }
};

// ---- background library
const FOR_LABEL = { bible: "Bible verses", song: "Songs & hymns", countdown: "Countdown" };
function libTile(spec, name, sub) {
  const t = el("button", "lib-tile");
  const sw = el("div", "lib-sw");
  const p = CP.parse(spec);
  if (p.type === "motion") CP.applyBackground(sw, spec, {});
  else sw.style.background = CP.swatchCss(spec);
  sw.classList.add("lib-sw");
  const used = Object.entries(settings?.display?.backgrounds || {}).filter(([, v]) => v === spec).map(([k]) => FOR_LABEL[k]).filter(Boolean);
  if (used.length) sw.append(el("span", "lib-used", "✓ " + used.join(", ")));
  t.append(sw, el("span", "lib-name", name));
  if (sub) t.append(el("span", "lib-sub", sub));
  t.onclick = () => openUsePick(spec);
  return t;
}
function renderLibrary() {
  $("libMotion").replaceChildren(...Object.entries(CP.MOTIONS).map(([id, m]) => libTile("motion:" + id, m.name, m.desc)));
  $("libDeep").replaceChildren(...Object.entries(CP.GRADIENTS).filter(([id, g]) => g.group === "Deep").map(([id, g]) => libTile("gradient:" + id, g.name)));
  $("libStd").replaceChildren(...Object.entries(CP.GRADIENTS).filter(([id, g]) => g.group !== "Deep" && id !== "echo-pink").map(([id, g]) => libTile("gradient:" + id, g.name)));
  $("libPhotos").replaceChildren(...Object.entries(CP.PHOTOS).map(([id, p]) => libTile("photo:" + id, p.name, "Photo: " + p.by + " · Unsplash")));
  renderDefaults();
}
function renderDefaults() {
  const b = settings?.display?.backgrounds || {};
  for (const boxId of ["defaultsRows", "defaultsRows2"]) {
    const rows = [];
    for (const k of ["bible", "song", "countdown"]) {
      const row = el("div", "def-row");
      const spec = k === "countdown" ? (b.countdown === "template" || !b.countdown ? "" : b.countdown) : (b[k] || "color:#000000");
      const sw = el("span", "def-sw"); sw.style.background = CP.swatchCss(spec || CP.templateById("countdown").bg);
      const s = el("select");
      bgOptions(s, spec, k === "countdown" ? "Countdown template’s own (clouds)" : "Plain black");
      if (k !== "countdown") { s.options[0].value = "color:#000000"; if (!spec || spec === "color:#000000") s.value = "color:#000000"; }
      s.onchange = async () => { await saveSome({ display: { backgrounds: { [k]: s.value || (k === "countdown" ? "template" : "color:#000000") } } }); renderLibrary(); };
      const lab = el("div", "def-lab"); lab.append(el("b", null, FOR_LABEL[k]), el("span", "muted", spec ? CP.label(spec) : "Template’s own"));
      row.append(sw, lab, s);
      rows.push(row);
    }
    rows.push(el("p", "muted", "Order of Service graphics use their own template background — change any one in the Service tab."));
    $(boxId).replaceChildren(...rows);
  }
}
function openUsePick(spec) {
  usePickSpec = spec;
  const pv = $("usePreview");
  CP.applyBackground(pv, spec, { still: false });
  pv.classList.add("use-preview");
  pv.append(el("span", "use-label", CP.label(spec)));
  $("usePick").classList.remove("hidden");
}
document.querySelectorAll("#usePick [data-for]").forEach((b) => b.onclick = async () => {
  const f = b.dataset.for, spec = usePickSpec;
  $("usePick").classList.add("hidden");
  $("usePreview").replaceChildren();
  if (f === "show") { live(() => goLive("background", "", "", { kind: "background" }, CP.label(spec), { bg: spec })); return; }
  const set = f === "all" ? { bible: spec, song: spec, countdown: spec } : { [f]: spec };
  await saveSome({ display: { backgrounds: set } });
  renderLibrary();
  toast(f === "all" ? "Used for verses, songs and the countdown." : `Used for ${FOR_LABEL[f].toLowerCase()}.`);
});
$("useCancel").onclick = () => { $("usePick").classList.add("hidden"); $("usePreview").replaceChildren(); };
$("plainUse").onclick = () => openUsePick("color:" + $("plainColor").value);
$("goLibrary").onclick = () => { switchTab("media"); mediaTab("library"); };

// ---- get more graphics: links only (the church downloads for its own use, then imports)
function renderMore() {
  $("moreList").replaceChildren(...CP.MORE_SOURCES.map((s) => {
    const row = el("div", "more-row");
    const t = el("div");
    t.append(el("b", null, s.name), el("div", null, s.what), el("div", "muted", s.terms));
    const go = el("button", "small", "Open website ↗");
    go.onclick = async () => { const r = await api("/api/open-url", { url: s.url }).catch(() => ({})); if (!r.ok) toast("Could not open the website."); };
    row.append(t, go);
    return row;
  }));
}

hooks.settings.push(() => { renderLibrary(); });
renderMore();
loadMedia();
ready.then(renderLibrary);
