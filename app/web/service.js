"use strict";
// ---------------------------------------------------------------- Order of Service
// An item is one of:
//   {type:"graphic", tpl, name, layout, lettering, words:{top,main,sub,sub2}, bg}   (a designed title slide)
//   {type:"countdown", name, minutes, layout, lettering, bg}
//   {type:"song", id, name}   {type:"bible", ref, name}   {type:"media", file, name}   {type:"text", text, name}
const svc = { name: store.get("svcName", ""), items: [], current: -1, selected: -1, dirty: false, names: [], loaded: false };
let svcSaveTimer = null, svcFiles = [];

// kinds you can add (graphics grouped by their kind; Praise & Worship has 4 designs)
function svcKindList() {
  const seen = new Set(), out = [];
  for (const t of CP.TEMPLATES) {
    if (seen.has(t.kind)) continue;
    seen.add(t.kind);
    const name = t.kind === "worship" ? "Praise & Worship" : t.name;
    out.push({ label: name, make: () => t.kind === "countdown"
      ? { type: "countdown", name: "Countdown", minutes: 5, layout: "", lettering: "own", bg: "" }
      : { type: "graphic", tpl: t.id, name, layout: "", lettering: "own", words: {}, bg: "" }, bg: t.bg });
  }
  out.push({ sep: true });
  out.push({ label: "Song or hymn", make: () => ({ type: "song", id: currentSong?.id || "", name: currentSong ? songName(currentSong) : "Song" }) });
  out.push({ label: "Bible reading (verses)", make: () => ({ type: "bible", ref: "", name: "Bible reading" }) });
  out.push({ label: "Picture or video", make: () => ({ type: "media", file: svcFiles[0] || "", name: svcFiles[0] ? svcFiles[0].replace(/\.[^.]+$/, "") : "Picture or video" }) });
  out.push({ label: "Words (type your own)", make: () => ({ type: "text", text: "", name: "Words" }) });
  return out;
}
const USUAL_ORDER = ["welcome", "countdown", "prayer", "worship-a", "bible", "announcements", "offering", "sermon"];
function usualOrder() {
  return USUAL_ORDER.map((id) => {
    const t = CP.templateById(id);
    return t.kind === "countdown" ? { type: "countdown", name: "Countdown", minutes: 5, layout: "", lettering: "own", bg: "" }
      : { type: "graphic", tpl: id, name: t.kind === "worship" ? "Praise & Worship" : t.name, layout: "", lettering: "own", words: {}, bg: "" };
  });
}
const svcTypeLabel = { graphic: "Graphic", countdown: "Countdown", song: "Song", bible: "Bible", media: "Media", text: "Words" };

function itemBg(it) {
  if (it.type === "graphic" || it.type === "countdown") return it.bg || CP.templateById(it.tpl || "countdown")?.bg || "color:#000";
  if (it.type === "media") return it.file ? "file:" + it.file : "color:#111";
  if (it.type === "song") return settings?.display?.backgrounds?.song || "color:#000";
  return settings?.display?.backgrounds?.bible || "color:#000";
}
function swatch(it) {
  const sw = el("span", "svc-sw");
  sw.style.background = CP.swatchCss(itemBg(it));
  if (it.type === "media" && CP.isVideo(it.file)) sw.textContent = "▶";
  return sw;
}

// ---- list
function renderKinds() {
  $("svcKinds").replaceChildren(...svcKindList().map((k) => {
    if (k.sep) return el("div", "svc-sep");
    const b = el("button", "svc-kind");
    if (k.bg) { const s = el("span", "svc-sw"); s.style.background = CP.swatchCss(k.bg); b.append(s); }
    b.append(el("span", null, k.label), el("span", "svc-plus", "+"));
    b.onclick = () => { svc.items.push(k.make()); svcSelect(svc.items.length - 1); svcChanged(); };
    return b;
  }));
}
function renderItems() {
  const box = $("svcItems");
  $("svcEmpty").classList.toggle("hidden", svc.items.length > 0);
  box.replaceChildren(...svc.items.map((it, i) => {
    const row = el("div", "svc-item" + (i === svc.selected ? " sel" : "") + (i === svc.current ? " live" : "") + (isPv(i) ? " pv" : ""));
    row.draggable = true; row.dataset.i = i;
    row.append(el("span", "svc-n", i + 1), swatch(it));
    const t = el("span", "svc-t");
    t.append(el("b", null, it.name || svcTypeLabel[it.type]), el("small", null, svcDetail(it)));
    row.append(t, el("span", "svc-type", svcTypeLabel[it.type]));
    const show = el("button", "small", "Live ▶"); show.title = "Put it on screen now";
    show.onclick = (e) => { e.stopPropagation(); svcShow(i, true); };
    const x = el("button", "small ghost", "×"); x.title = "Remove from the order";
    x.onclick = (e) => { e.stopPropagation(); svc.items.splice(i, 1); if (svc.selected >= svc.items.length) svc.selected = svc.items.length - 1; if (svc.current === i) svc.current = -1; else if (svc.current > i) svc.current--; svcChanged(); renderEditor(); };
    row.append(show, x);
    row.onclick = () => { svcSelect(i); svcShow(i); };
    row.ondblclick = () => svcShow(i, true);
    row.title = "Click = preview and edit · Double-click = live";
    row.ondragstart = (e) => { e.dataTransfer.setData("text/plain", String(i)); row.classList.add("drag"); };
    row.ondragend = () => row.classList.remove("drag");
    row.ondragover = (e) => { e.preventDefault(); row.classList.add("over"); };
    row.ondragleave = () => row.classList.remove("over");
    row.ondrop = (e) => {
      e.preventDefault(); row.classList.remove("over");
      const from = +e.dataTransfer.getData("text/plain"), to = i;
      if (Number.isNaN(from) || from === to) return;
      const liveItem = svc.items[svc.current], selItem = svc.items[svc.selected];
      const [m] = svc.items.splice(from, 1); svc.items.splice(to, 0, m);
      svc.current = svc.items.indexOf(liveItem); svc.selected = svc.items.indexOf(selItem);
      svcChanged();
    };
    return row;
  }));
  renderMini();
}
function svcDetail(it) {
  if (it.type === "graphic") { const t = CP.templateById(it.tpl); return [it.words?.main ?? t?.main, it.words?.sub ?? t?.sub].filter(Boolean).join(" · ").replace(/\n/g, " "); }
  if (it.type === "countdown") return `${it.minutes || 5} minutes`;
  if (it.type === "song") { const s = songById(it.id); return s ? (s.book ? s.book : "My songs") : "Choose a song"; }
  if (it.type === "bible") return it.ref || "Type the verses";
  if (it.type === "media") return it.file || "Choose a picture or video";
  return (it.text || "").split("\n")[0];
}
function renderMini() {
  $("planName").textContent = svc.name || "No service open";
  const box = $("planMini");
  if (!svc.items.length) { box.replaceChildren(el("div", "muted pad-s", "Build your Order of Service in the Service tab.")); return; }
  box.replaceChildren(...svc.items.map((it, i) => {
    const r = el("div", "mini-item" + (i === svc.current ? " live" : "") + (isPv(i) ? " pv" : ""));
    r.append(el("span", "svc-n", i + 1), swatch(it), el("span", null, it.name || svcTypeLabel[it.type]));
    r.title = "Click = preview · Double-click = live";
    r.ondblclick = () => svcShow(i, true);
    r.onclick = () => { svcSelect(i, true); svcShow(i); };
    return r;
  }));
  box.querySelector(".live")?.scrollIntoView({ block: "nearest" });
}
function svcSelect(i) { svc.selected = i; renderItems(); renderEditor(); }
const isPv = (i) => !!pending && !pending.onAir && pending.plan === i;

// ---- editor (right side of the Service tab)
function bgOptions(selectEl, value, firstLabel) {
  selectEl.replaceChildren(new Option(firstLabel, ""));
  const group = (label, list) => { const g = document.createElement("optgroup"); g.label = label; list.forEach(([v, t]) => g.append(new Option(t, v))); selectEl.append(g); };
  group("Moving", Object.entries(CP.MOTIONS).map(([id, m]) => ["motion:" + id, m.name]));
  group("Deep gradients", Object.entries(CP.GRADIENTS).filter(([, g]) => g.group === "Deep").map(([id, g]) => ["gradient:" + id, g.name]));
  group("Gradients", Object.entries(CP.GRADIENTS).filter(([, g]) => g.group !== "Deep").map(([id, g]) => ["gradient:" + id, g.name]));
  group("Photos", Object.entries(CP.PHOTOS).map(([id, p]) => ["photo:" + id, p.name]));
  if (svcFiles.length) group("My pictures & videos", svcFiles.map((f) => ["file:" + f, f.replace(/\.[^.]+$/, "")]));
  if (value && ![...selectEl.options].some((o) => o.value === value)) selectEl.add(new Option(CP.label(value), value));
  selectEl.value = value || "";
}
function field(label, input) { const l = el("label", "field"); l.append(label, input); return l; }
function input(value, onInput, ph) { const i = el("input"); i.value = value || ""; if (ph) i.placeholder = ph; i.oninput = () => onInput(i.value); return i; }
function selectOf(pairs, value, onChange) {
  const s = el("select"); pairs.forEach(([v, t]) => s.add(new Option(t, v))); s.value = value || ""; s.onchange = () => onChange(s.value); return s;
}

function renderEditor() {
  const box = $("svcEdit"), it = svc.items[svc.selected];
  if (!it) { box.replaceChildren(el("div", "empty", "Click an item in the order to change its words and graphic.")); return; }
  const parts = [];
  const head = el("div", "col-title"); head.append(el("span", null, `Item ${svc.selected + 1} · ${svcTypeLabel[it.type]}`));
  parts.push(head);
  const prev = el("div", "svc-prev"); const pbg = el("div"), pshade = el("div", "svc-shade"), ptpl = el("div"), ptext = el("div", "svc-ptext");
  prev.append(pbg, pshade, ptpl, ptext); parts.push(prev);
  const drawPreview = () => {
    const w = prev.clientWidth || 300;
    CP.applyBackground(pbg, itemBg(it), { still: true });
    pshade.style.background = "none"; ptpl.replaceChildren(); ptext.textContent = "";
    if (it.type === "graphic" || it.type === "countdown") {
      const t = CP.templateById(it.tpl || "countdown");
      pshade.style.background = it.bg && it.bg !== t.bg ? "rgba(0,0,0,.25)" : (t.shade || "none");
      const words = it.type === "countdown" ? { main: String(it.minutes || 5).padStart(2, "0") + ":00" } : it.words;
      CP.renderTemplate(ptpl, t, { layout: it.layout, lettering: it.lettering, words, width: w });
    } else if (it.type === "text") ptext.textContent = it.text || "";
    else if (it.type === "bible") ptext.textContent = it.ref || "";
    else if (it.type === "song") ptext.textContent = it.name || "";
  };
  const changed = (redrawAll) => { svcChanged(true); drawPreview(); if (redrawAll) renderEditor(); };
  parts.push(field("Name in the list", input(it.name, (v) => { it.name = v; changed(); })));

  if (it.type === "graphic" || it.type === "countdown") {
    const t = CP.templateById(it.tpl || "countdown");
    const designs = CP.TEMPLATES.filter((x) => x.kind === t.kind);
    if (designs.length > 1) parts.push(field("Design", selectOf(designs.map((d) => [d.id, d.name.replace(/^.*· /, "")]), it.tpl, (v) => { it.tpl = v; it.bg = ""; changed(true); })));
    parts.push(field("Style", selectOf([["", "Template’s own"], ...Object.entries(CP.STYLES)], it.layout, (v) => { it.layout = v; changed(); })));
    parts.push(field("Lettering", selectOf(Object.entries(CP.LETTERING).map(([k, v]) => [k === "own" ? "own" : k, v]), it.lettering || "own", (v) => { it.lettering = v; changed(); })));
    if (it.type === "graphic") {
      it.words = it.words || {};
      const w = (key, label) => { if (t[key] == null && key !== "sub") return; parts.push(field(label, input(it.words[key] ?? t[key] ?? "", (v) => { it.words[key] = v; changed(); }))); };
      w("top", "Small words (top)"); w("main", "Big words"); w("sub", "Line under"); w("sub2", "Second line");
    } else {
      const m = el("input"); m.type = "number"; m.min = 1; m.max = 180; m.value = it.minutes || 5;
      m.oninput = () => { it.minutes = Math.max(1, +m.value || 5); changed(); };
      parts.push(field("Minutes", m));
      parts.push(el("p", "muted", "The message and the small line are set in the Timer tab."));
    }
    const bgSel = el("select"); bgOptions(bgSel, it.bg, "Template’s own background"); bgSel.onchange = () => { it.bg = bgSel.value; changed(); };
    parts.push(field("Background", bgSel));
    const all = el("button", "small", "Use this style and lettering for every graphic");
    all.onclick = () => { svc.items.forEach((x) => { if (x.type === "graphic" || x.type === "countdown") { x.layout = it.layout; x.lettering = it.lettering; } }); svcChanged(); toast("Done — every graphic now uses this style."); };
    parts.push(all);
  } else if (it.type === "song") {
    const s = el("select");
    s.add(new Option("— choose a song —", ""));
    for (const x of songs) s.add(new Option((x.book ? bookCode(x.book) + " " : "") + songName(x), x.id));
    s.value = it.id || "";
    s.onchange = () => { it.id = s.value; const x = songById(s.value); if (x) it.name = songName(x); changed(true); };
    parts.push(field("Song or hymn", s));
    parts.push(el("p", "muted", "Tip: open any song in the Songs tab and click “+ Add to Order of Service”."));
  } else if (it.type === "bible") {
    const i = input(it.ref, (v) => { it.ref = v; if (!it.name || it.name === "Bible reading" || it.name === it._autoname) { it.name = it._autoname = v || "Bible reading"; } changed(); }, "e.g. John 3:16-18");
    parts.push(field("Verses", i));
  } else if (it.type === "media") {
    const s = el("select");
    s.add(new Option(svcFiles.length ? "— choose —" : "No pictures or videos yet (Media tab)", ""));
    svcFiles.forEach((f) => s.add(new Option(f, f)));
    s.value = it.file || "";
    s.onchange = () => { it.file = s.value; it.name = s.value.replace(/\.[^.]+$/, ""); changed(true); };
    parts.push(field("Picture or video", s));
  } else if (it.type === "text") {
    const ta = el("textarea"); ta.value = it.text || ""; ta.rows = 5; ta.placeholder = "Words to show (an empty line starts a new screen)";
    ta.oninput = () => { it.text = ta.value; changed(); };
    parts.push(field("Words", ta));
  }
  const btns = el("div", "row-btns");
  const show = el("button", "primary", "Go live ▶"); show.onclick = () => svcShow(svc.selected, true);
  const up = el("button", "small", "▲"), down = el("button", "small", "▼"), rm = el("button", "small danger", "Remove");
  up.title = "Move up"; down.title = "Move down";
  const move = (d) => { const i = svc.selected, j = i + d; if (j < 0 || j >= svc.items.length) return; [svc.items[i], svc.items[j]] = [svc.items[j], svc.items[i]]; if (svc.current === i) svc.current = j; else if (svc.current === j) svc.current = i; svc.selected = j; svcChanged(); };
  up.onclick = () => move(-1); down.onclick = () => move(1);
  rm.onclick = () => { svc.items.splice(svc.selected, 1); svc.selected = Math.min(svc.selected, svc.items.length - 1); svcChanged(); renderEditor(); };
  btns.append(show, up, down, rm);
  parts.push(btns);
  box.replaceChildren(...parts);
  requestAnimationFrame(drawPreview);
}

// ---- putting an item on screen
// click = Preview, double-click / Next item / "Live" button = straight to the projector and vMix
function svcShow(i, toLive) {
  if (toLive) return live(() => svcShow(i));
  const it = svc.items[i];
  if (!it) return;
  planContext = i;
  try { svcShowItem(i, it); } finally { planContext = null; }
  renderItems();
}
function svcShowItem(i, it) {
  const label = it.name || svcTypeLabel[it.type];
  const cur = { kind: "plan", index: i };
  if (it.type === "graphic") {
    const t = CP.templateById(it.tpl);
    const words = { top: t.top, main: t.main, sub: t.sub, sub2: t.sub2, ...(it.words || {}) };
    goLive("template", [words.top, words.main].filter(Boolean).join(" ").replace(/\n/g, " "), "", cur, label,
      { template: { id: it.tpl, layout: it.layout || "", lettering: it.lettering || "own", words, bg: it.bg || "" }, label });
  } else if (it.type === "countdown") {
    goLive("countdown", "", "", cur, label, { template: { id: "countdown", layout: it.layout || "", lettering: it.lettering || "own", bg: it.bg || "" }, label });
  } else if (it.type === "song") {
    const s = songById(it.id);
    if (!s) { toast("Choose the song for this item first."); svcSelect(i); switchTab("service"); return; }
    openSong(s, true); showSlide(s, 0);
  } else if (it.type === "bible") {
    const r = it.ref && parseRef(it.ref);
    if (!r || r.error || r.chapter == null) { toast(r?.error || "Type the verses for this item first (e.g. John 3:16-18)."); svcSelect(i); switchTab("service"); return; }
    showVerses(r.book, r.chapter, r.v1 || 1, r.v2 || r.v1 || 1);
  } else if (it.type === "media") {
    if (!it.file) { toast("Choose the picture or video for this item first."); svcSelect(i); switchTab("service"); return; }
    showMedia(it.file, cur);
  } else if (it.type === "text") {
    const screens = (it.text || "").replace(/\r/g, "").split(/\n\s*\n/).filter((x) => x.trim());
    goLive("text", screens[0] || "", "", { kind: "plan", index: i, screen: 0, screens: screens.length }, label);
  }
}
// an Order of Service item went live (straight away, or from the Preview)
hooks.planlive.push((i) => {
  svc.current = i;
  const it = svc.items[i];
  if (it && it.type === "countdown") {
    const cd = timerState?.countdown;
    if (!cd || cd.state === "stopped") api("/api/timer", { action: "countdown_start", minutes: it.minutes || 5 });
  }
  renderItems(); publishPlan();
});
hooks.preview.push(() => renderItems());
function svcNext() {
  if (!svc.items.length) return toast("The Order of Service is empty.");
  svcShow(Math.min(svc.current + 1, svc.items.length - 1), true);
}
// "at 0:00 go to the first item" = first item after the countdown
function svcGoFirst() {
  const i = svc.items.findIndex((it) => it.type !== "countdown");
  if (i >= 0) svcShow(i, true);
}
// arrows while a graphic or words item is on screen
hooks.step.push((dir) => {
  if (!cursor || cursor.kind !== "plan") return false;
  const it = svc.items[cursor.index];
  if (it && it.type === "text" && !cursor.cleared) {
    const screens = (it.text || "").replace(/\r/g, "").split(/\n\s*\n/).filter((x) => x.trim());
    const n = cursor.screen + dir;
    if (n >= 0 && n < screens.length) { goLive("text", screens[n], "", { ...cursor, screen: n }, it.name); return true; }
  }
  if (cursor.cleared) { svcShow(cursor.index, true); return true; }
  const j = cursor.index + dir;
  if (j >= 0 && j < svc.items.length) svcShow(j, true);
  return true;
});
hooks.message.push((m) => {
  if (m.type === "command" && m.cmd === "nextitem") { svcNext(); return true; }
  if (m.type === "command" && m.cmd === "planedit") { svcRemoteEdit(m.data).catch(console.error); return true; }
  if (m.type === "command" && m.cmd === "plan") { if (m.index >= 0) svcShow(m.index, true); return true; }
  return false;
});
$("nextItem").onclick = svcNext;

// ---- changes made on the phone remote
// `was` says which item the phone meant; if the order changed meanwhile nothing happens and the phone gets the new list.
const svcSig = (it) => it.type + "|" + (it.name || svcTypeLabel[it.type]);
function svcCleanItem(d) {
  if (!d || !(d.type in svcTypeLabel)) return null;
  const it = { type: d.type, name: String(d.name || "").slice(0, 120) };
  for (const k of ["tpl", "layout", "lettering", "bg", "id", "ref", "file", "text"]) if (typeof d[k] === "string") it[k] = d[k].slice(0, 20000);
  if (it.type === "graphic" && !CP.templateById(it.tpl)) return null;
  if (it.type === "countdown") it.minutes = Math.min(180, Math.max(1, +d.minutes || 5));
  if (d.words && typeof d.words === "object") { it.words = {}; for (const k of ["top", "main", "sub", "sub2"]) if (typeof d.words[k] === "string") it.words[k] = d.words[k].slice(0, 500); }
  return it;
}
async function svcFreeName(name) {        // never overwrite another service
  const used = new Set((await api("/api/services")).map((x) => x.name.toLowerCase()));
  let n = name, i = 2;
  while (used.has(n.toLowerCase())) n = `${name} (${i++})`;
  return n;
}
async function svcRemoteEdit(d) {
  const i = d.index, known = svc.items[i] && svcSig(svc.items[i]) === d.was;
  const liveItem = svc.items[svc.current], selItem = svc.items[svc.selected];
  if (d.op === "open") { if (svc.dirty) await svcSave(); await svcOpen(String(d.name)); return; }
  if (d.op === "new" || d.op === "rename") {
    const wanted = String(d.name || "").replace(/[<>:"/\\|?*]/g, " ").trim().slice(0, 80);
    if (!wanted) return;
    if (svc.dirty) await svcSave();
    const old = svc.name;
    if (d.op === "rename" && wanted.toLowerCase() === old.toLowerCase()) return;
    svc.name = await svcFreeName(wanted);
    if (d.op === "new") Object.assign(svc, { items: d.empty ? [] : usualOrder(), current: -1, selected: -1 });
    await svcSave();
    if (d.op === "rename" && !svc.dirty) { await api("/api/services/delete", { name: old }); await fillSvcSelect(); }
    renderItems(); renderEditor(); publishPlan();
    return;
  }
  if (d.op === "add") { const it = svcCleanItem(d.item); if (it && svc.items.length < 200) svc.items.push(it); }
  else if (!known) { publishPlan(); return; }
  else if (d.op === "remove") svc.items.splice(i, 1);
  else if (d.op === "move") { const to = i + (d.dir < 0 ? -1 : 1); if (to < 0 || to >= svc.items.length) return; [svc.items[i], svc.items[to]] = [svc.items[to], svc.items[i]]; }
  else if (d.op === "update") { const it = svcCleanItem(d.item); if (it && it.type === svc.items[i].type) { for (const k of Object.keys(svc.items[i])) delete svc.items[i][k]; Object.assign(svc.items[i], it); } }
  svc.current = svc.items.indexOf(liveItem); svc.selected = svc.items.indexOf(selItem);
  svcChanged(true); renderEditor();
}

// ---- what comes next, for the phone remote
function describeItem(it) {
  const title = it.name || svcTypeLabel[it.type];
  let text = "";
  if (it.type === "song") { const s = songById(it.id); text = s ? splitSlides(s.lyrics)[0]?.text : "No song chosen yet"; }
  else if (it.type === "bible") { const r = it.ref && parseRef(it.ref); text = r && !r.error && r.chapter != null ? versesText(r.book, r.chapter, r.v1 || 1, r.v2 || r.v1 || 1).text : "No verses chosen yet"; }
  else if (it.type === "text") text = textScreens(it)[0];
  else if (it.type === "graphic") { const t = CP.templateById(it.tpl) || {}, w = { ...t, ...(it.words || {}) }; text = [[w.top, w.main].filter(Boolean).join(" "), w.sub].filter(Boolean).join("\n"); }
  else if (it.type === "countdown") text = `${it.minutes || 5} minutes`;
  return { title, text: text || "" };
}
const textScreens = (it) => (it.text || "").replace(/\r/g, "").split(/\n\s*\n/).filter((x) => x.trim());
function whatNext() {         // what the Next button will put on screen
  if (!cursor) return null;
  if (cursor.kind === "bible") { const to = bibleStep(1); if (!to) return null; const t = versesText(...to); return { title: t.reference, text: t.text }; }
  if (cursor.kind === "song") {
    const to = songStep(1);
    if (!to) return null;
    const sl = splitSlides(to.song.lyrics)[to.index];
    return { title: `${songName(to.song)} — ${sl.label || "slide " + (to.index + 1)}`, text: sl.text, id: to.song.id, index: to.index };
  }
  if (cursor.kind === "words") {
    const { screens, screen, back } = cursor;
    if (!cursor.cleared && screen + 1 < screens.length) return { title: "Message", text: screens[screen + 1] };
    if (!back) return cursor.cleared ? { title: "Message", text: screens[screen] } : null;
    if (back.kind === "bible") { const t = versesText(back.book, back.chapter, back.v1, back.v2, back.part || 0); return { title: t.reference, text: t.text }; }
    if (back.kind === "plan") return svc.items[back.index] ? describeItem(svc.items[back.index]) : null;
    const s = songById(back.id), sl = s && splitSlides(s.lyrics)[back.index];
    return sl ? { title: `${songName(s)} — ${sl.label || "slide " + (back.index + 1)}`, text: sl.text, id: s.id, index: back.index } : null;
  }
  if (cursor.kind !== "plan") return null;
  const it = svc.items[cursor.index];
  if (cursor.cleared) return it ? describeItem(it) : null;
  if (it && it.type === "text") { const x = textScreens(it), n = cursor.screen + 1; if (n < x.length) return { title: it.name, text: x[n] }; }
  const after = svc.items[cursor.index + 1];
  return after ? describeItem(after) : null;
}
function songNow() {          // every slide of the song that is on screen (also after Clear), exactly as split here
  const c = cursor && cursor.kind === "words" ? cursor.back : cursor;        // a message over a song: the song stays listed
  const s = c && c.kind === "song" && songById(c.id);
  return s ? { id: s.id, name: (s.book ? bookCode(s.book) + " " : "") + songName(s), slides: splitSlides(s.lyrics) } : null;
}
let nextSent = "", nextTimer = null;
function publishNext() {      // a moment later, when everything has settled
  clearTimeout(nextTimer);
  nextTimer = setTimeout(() => {
    if (!svc.loaded) return;
    const item = svc.items.length ? svc.items[Math.min(svc.current + 1, svc.items.length - 1)] : null;
    const m = { now: cursor && !cursor.cleared && cursor.kind === "song" ? { id: cursor.id, index: cursor.index } : null,
      on: !!cursor, next: whatNext(), song: songNow(), item: item && svc.current < svc.items.length - 1 ? item.name || svcTypeLabel[item.type] : "" };
    const s = JSON.stringify(m);
    if (s === nextSent) return;
    nextSent = s;
    api("/api/plan/next", m).catch(() => { nextSent = ""; });
  }, 0);
}
hooks.live.push(() => { publishNext(); });
hooks.songs.push(() => { publishNext(); });                                       // a song's words were changed
hooks.online.push(() => { nextSent = ""; if (svc.loaded) publishPlan(); });      // the app was restarted: tell it again

// ---- saving and loading
function svcChanged(noEditor) {
  svc.dirty = true;
  renderItems();
  if (!noEditor && svc.selected >= 0) renderEditor();
  clearTimeout(svcSaveTimer);
  svcSaveTimer = setTimeout(svcSave, 900);
  publishPlan();
}
async function svcSave(manual) {
  clearTimeout(svcSaveTimer);
  if (!svc.name) svc.name = "Sunday Service";
  const items = svc.items.map(({ _autoname, ...x }) => x);
  const r = await api("/api/services/save", { name: svc.name, items });
  if (r.ok) { svc.name = r.name; store.set("svcName", r.name); svc.dirty = false; if (manual) toast("Saved."); await fillSvcSelect(); }
}
async function fillSvcSelect() {
  const list = await api("/api/services");
  const names = list.map((x) => x.name).sort();
  if (names.join("|") !== svc.names.join("|")) { svc.names = names; if (svc.loaded) publishPlan(); }
  const s = $("svcSelect");
  s.replaceChildren(...list.map((x) => new Option(x.name, x.name)));
  if (svc.name && !list.some((x) => x.name === svc.name)) s.add(new Option(svc.name, svc.name));
  if (!s.options.length) s.add(new Option("(none yet)", ""));
  s.value = svc.name || "";
  return list;
}
async function svcOpen(name) {
  const r = await fetch("/api/services/" + encodeURIComponent(name)).then((x) => x.ok ? x.json() : null).catch(() => null);
  if (!r) return false;
  Object.assign(svc, { name: r.name, items: r.items || [], current: -1, selected: -1, dirty: false });
  store.set("svcName", r.name);
  renderItems(); renderEditor(); await fillSvcSelect(); publishPlan();
  return true;
}
function publishPlan() {
  publishNext();
  api("/api/plan/current", { name: svc.name, current: svc.current,
    services: svc.names, bible: bibleId || "",
    items: svc.items.map(({ _autoname, ...it }) => ({ ...it, name: it.name || svcTypeLabel[it.type] })) }).catch(() => {});
}
hooks.bible.push(() => { if (svc.loaded) publishPlan(); });
$("svcSelect").onchange = async (e) => { if (svc.dirty) await svcSave(); if (e.target.value) svcOpen(e.target.value); };
$("svcSave").onclick = () => svcSave(true);
$("svcNew").onclick = async () => {
  if (svc.dirty) await svcSave();
  const d = new Date();
  const name = prompt("Name of the new service:", "Sunday Service " + d.toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" }));
  if (!name) return;
  Object.assign(svc, { name: name.trim(), items: usualOrder(), current: -1, selected: -1 });
  await svcSave(); renderItems(); renderEditor();
  toast("New service with the usual order. Remove or add items as you like.");
};
$("svcCopy").onclick = async () => {
  const name = prompt("Name for the copy:", (svc.name || "Service") + " (copy)");
  if (!name) return;
  svc.name = name.trim(); await svcSave(true);
};
$("svcDelete").onclick = async () => {
  if (!svc.name || !confirm(`Delete the service "${svc.name}"?`)) return;
  await api("/api/services/delete", { name: svc.name });
  const list = await api("/api/services");
  if (list.length) await svcOpen(list[0].name);
  else { Object.assign(svc, { name: "", items: [], current: -1, selected: -1 }); renderItems(); renderEditor(); await fillSvcSelect(); }
};
// add the song that is open in the Songs tab
$("songToPlan").onclick = () => {
  if (!currentSong) return;
  svc.items.push({ type: "song", id: currentSong.id, name: songName(currentSong) });
  svcChanged(true);
  toast(`Added “${songName(currentSong)}” to ${svc.name || "the Order of Service"}.`);
};
function svcAddMedia(file) {
  svc.items.push({ type: "media", file, name: file.replace(/\.[^.]+$/, "") });
  svcChanged(true);
  toast(`Added to ${svc.name || "the Order of Service"}.`);
}
async function svcRefreshFiles() { try { svcFiles = await api("/api/backgrounds"); } catch { svcFiles = []; } }

(async () => {
  renderKinds();
  await svcRefreshFiles();
  await ready;
  const list = await fillSvcSelect();
  if (!(svc.name && await svcOpen(svc.name))) {
    if (list.length) await svcOpen(list[0].name);
    else { svc.name = "Sunday Service"; svc.items = usualOrder(); await svcSave(); renderItems(); }
  }
  svc.loaded = true;
  publishPlan();
})();
