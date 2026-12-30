"use strict";
// ---------------------------------------------------------------- helpers
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
async function api(path, body) {
  const opt = body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
  const r = await fetch(path, opt);
  return r.json();
}
let toastTimer;
function toast(msg) { const t = $("toast"); t.textContent = msg; t.classList.remove("hidden"); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add("hidden"), 3500); }

// ---------------------------------------------------------------- book names
const SHORT = ["Gen","Exo","Lev","Num","Deu","Josh","Judg","Ruth","1Sam","2Sam","1Kgs","2Kgs","1Chr","2Chr","Ezra","Neh","Esth","Job","Ps","Prov","Eccl","Song","Isa","Jer","Lam","Ezek","Dan","Hos","Joel","Amos","Obad","Jon","Mic","Nah","Hab","Zeph","Hag","Zech","Mal",
  "Matt","Mark","Luke","John","Acts","Rom","1Cor","2Cor","Gal","Eph","Phil","Col","1Th","2Th","1Tim","2Tim","Titus","Phm","Heb","Jas","1Pet","2Pet","1Jn","2Jn","3Jn","Jude","Rev"];
const ALIASES = {
  gen:0,ge:0,gn:0, ex:1,exo:1,exod:1, lev:2,lv:2,le:2, num:3,nu:3,nm:3,nb:3, deut:4,dt:4,de:4,deu:4, josh:5,jos:5,jsh:5, judg:6,jdg:6,jg:6,jdgs:6, ru:7,rth:7,rut:7,
  "1sam":8,"1sa":8,"1sm":8,"1s":8, "2sam":9,"2sa":9,"2sm":9,"2s":9, "1kgs":10,"1ki":10,"1kg":10,"1k":10,"1kings":10, "2kgs":11,"2ki":11,"2kg":11,"2k":11,
  "1chr":12,"1ch":12,"1chron":12, "2chr":13,"2ch":13,"2chron":13, ezr:14, neh:15,ne:15, est:16,esth:16,es:16, jb:17,
  ps:18,psa:18,psalm:18,pss:18,psm:18,pslm:18, prov:19,pr:19,prv:19,pro:19, eccl:20,ecc:20,ec:20,eccles:20,qoh:20,
  song:21,sos:21,ss:21,so:21,songofsongs:21,songs:21,canticles:21,sng:21, isa:22,is:22, jer:23,je:23,jr:23, lam:24,la:24, ezek:25,eze:25,ezk:25,
  dan:26,da:26,dn:26, hos:27,ho:27, jl:28,joe:28, am:29,amo:29, ob:30,obad:30,oba:30, jon:31,jnh:31, mic:32,mi:32, nah:33,na:33, hab:34,hb:34,
  zeph:35,zep:35,zp:35, hag:36,hg:36, zech:37,zec:37,zc:37, mal:38,ml:38,
  matt:39,mt:39,mat:39, mk:40,mrk:40,mar:40,mr:40, lk:41,luk:41,lu:41, jn:42,jhn:42,joh:42, ac:43,act:43, rom:44,ro:44,rm:44,
  "1cor":45,"1co":45, "2cor":46,"2co":46, gal:47,ga:47, eph:48,ephes:48, phil:49,php:49,pp:49,phi:49, col:50,
  "1thess":51,"1th":51,"1thes":51, "2thess":52,"2th":52,"2thes":52, "1tim":53,"1ti":53,"1tm":53, "2tim":54,"2ti":54,"2tm":54, tit:55,ti:55,
  philem:56,phm:56,phlm:56,phile:56, heb:57,he:57, jas:58,jm:58,jam:58,ja:58, "1pet":59,"1pe":59,"1pt":59,"1p":59, "2pet":60,"2pe":60,"2pt":60,"2p":60,
  "1jn":61,"1jo":61,"1jhn":61,"1j":61,"1joh":61, "2jn":62,"2jo":62,"2jhn":62,"2j":62, "3jn":63,"3jo":63,"3jhn":63,"3j":63, jud:64,jude:64,jd:64,
  rev:65,re:65,rv:65,revelations:65,revelation:65,apocalypse:65,
};
const ONE_CHAPTER = new Set([30, 56, 62, 63, 64]); // Obadiah, Philemon, 2 John, 3 John, Jude

// ---------------------------------------------------------------- state
const bibles = {};          // id -> bible
const bibleInfo = {};       // id -> {name, copyright, editable}
let bibleId = null;
let nav = { book: 42, chapter: 0 };          // what the grid shows (0-based)
let cursor = null;                            // what is live: {kind:'bible',book,chapter,v1,v2} | {kind:'song',title,index}
let anchor = null;                            // first verse for shift-click
let songs = [], currentSong = null;
let history = store.get("history", []);
let settings = null;

const bible = () => bibles[bibleId];
const bookName = (i) => (bible()?.books[i]?.name) || "";

async function loadBible(id) {
  if (!bibles[id]) bibles[id] = await api("/api/bible/" + encodeURIComponent(id));
  bibleId = id;
  store.set("bible", id);
  runHooks("bible", id);
  buildBooks();
  showChapter(nav.book, nav.chapter, false);
}

// ---------------------------------------------------------------- reference parsing
function norm(s) { return s.toLowerCase().replace(/[^a-z0-9]/g, ""); }
function findBook(raw) {
  let s = raw.toLowerCase().trim().replace(/\./g, " ").replace(/\s+/g, " ");
  s = s.replace(/^(iii|3rd|third)\s+/, "3").replace(/^(ii|2nd|second)\s+/, "2").replace(/^(i|1st|first)\s+/, "1");
  const n = norm(s);
  if (!n) return -1;
  if (n in ALIASES) return ALIASES[n];
  const books = bible().books;
  for (let i = 0; i < books.length; i++) if (norm(books[i].name) === n) return i;
  for (let i = 0; i < books.length; i++) if (norm(books[i].name).startsWith(n)) return i;
  if (n.length >= 3) for (let i = 0; i < books.length; i++) if (norm(books[i].name).includes(n)) return i;
  return -1;
}
// Returns {book, chapter, v1, v2} (0-based book/chapter, 1-based verses, v may be null) or null
function parseRef(q) {
  const m = q.trim().match(/^((?:[123]|i{1,3}|1st|2nd|3rd|first|second|third)?\s*[a-z][a-z .]*?)\s*(\d+)?(?:\s*[:.,\s]\s*(\d+)(?:\s*[-–]\s*(\d+))?)?\s*$/i);
  if (!m) return null;
  const book = findBook(m[1]);
  if (book < 0) return null;
  let ch = m[2] ? +m[2] : null, v1 = m[3] ? +m[3] : null, v2 = m[4] ? +m[4] : null;
  if (ONE_CHAPTER.has(book) && ch != null && v1 == null && ch > 1) { v1 = ch; ch = 1; }
  const chapters = bible().books[book].chapters;
  if (ch != null && (ch < 1 || ch > chapters.length)) return { book, error: `${bookName(book)} has ${chapters.length} chapters` };
  if (ch != null && v1 != null) {
    const n = chapters[ch - 1].length;
    if (v1 < 1 || v1 > n) return { book, chapter: ch - 1, error: `${bookName(book)} ${ch} has ${n} verses` };
    if (v2 != null) v2 = Math.min(Math.max(v2, v1), n);
  }
  return { book, chapter: ch == null ? null : ch - 1, v1, v2 };
}
function refText(book, chapter, v1, v2) {
  return `${book === 18 ? "Psalm" : bookName(book)} ${chapter + 1}:${v1}${v2 && v2 !== v1 ? "-" + v2 : ""}`;
}

// ---------------------------------------------------------------- going live
// extra: {template, media, bg, label} for Order of Service graphics, pictures/videos and the countdown
// PREVIEW FIRST: a single click only puts things in the Preview panel. Double-click, the "Go live" button,
// a click on the preview picture, or Enter in the empty type box sends it to the projector and vMix.
// Next / Previous (arrows) move the LIVE verse or slide on air, as before.
let sendTo = "preview";          // where the next show... call goes; live() switches it for one action
let pending = null;              // what is in Preview: {kind, text, reference, cursor, label, extra, hist, plan}
let planContext = null;          // Order of Service item being shown (set by service.js)
const previewFirst = () => (settings?.click_to || "preview") !== "live";
function live(fn) { const old = sendTo; sendTo = "live"; try { return fn(); } finally { sendTo = old; } }
function goLive(kind, text, reference, newCursor, label, extra, hist) {
  const item = { kind, text, reference, cursor: newCursor, label: label || "", extra: extra || {}, hist, plan: planContext };
  if (sendTo === "preview" && previewFirst()) { setPreview(item); return; }
  sendLive(item);
}
function sendLive(item) {
  cursor = item.cursor;
  if (item.hist) addHistory(item.hist);
  if (item.plan != null) runHooks("planlive", item.plan);
  if (item.kind === "media") runHooks("medialive", item.extra.media);
  updateLiveUI(item.reference || item.label);
  if (pending) { pending.onAir = samePlace(pending.cursor, cursor); renderPreviewInfo(); }
  api("/api/show", { kind: item.kind, text: item.text, reference: item.reference, ...(item.label ? { label: item.label } : {}), ...item.extra, cursor: item.cursor })
    .catch(() => toast("Could not reach Church Presenter. Please start it again."));
}
function samePlace(a, b) { return !!a && !!b && !b.cleared && JSON.stringify({ ...a, cleared: 0 }) === JSON.stringify({ ...b, cleared: 0 }); }
function setPreview(item) {
  pending = item;
  pending.onAir = samePlace(item.cursor, cursor);
  postPreview();
  renderPreviewInfo();
  markVerses(); markSlides(); runHooks("preview", item);
}
function postPreview() {
  const f = $("pvFrame");
  if (!f || !f.contentWindow) return;
  const p = pending;
  f.contentWindow.postMessage(p ? { type: "live", kind: p.kind, text: p.text, reference: p.reference, label: p.label, ...p.extra, version: Date.now() }
    : { type: "live", kind: "clear", version: Date.now() }, location.origin);
}
function renderPreviewInfo() {
  const p = pending;
  $("pvLabel").textContent = p ? (p.reference || p.label || "Ready") : "Click a verse, song or item to see it here first";
  $("pvGo").disabled = !p;
  $("pvGo").textContent = p && p.onAir ? "On air ✓" : "Go live ▶";
  $("pvGo").classList.toggle("primary", !!p && !p.onAir);
  $("pvBox").classList.toggle("has", !!p && !p.onAir);
  $("pvLabel2").textContent = p ? (p.onAir ? "on air" : (p.reference || p.label || "Ready")) : "—";
  $("pvGo2").disabled = !p || p.onAir; $("pvGo2").classList.toggle("primary", !!p && !p.onAir);
}
// send what is in Preview to the projector and vMix
function goLivePreview() {
  if (!pending) return false;
  sendLive(pending);
  return true;
}
// other parts of the screen (Order of Service, Media, Timer) plug in here
const hooks = { step: [], message: [], settings: [], live: [], preview: [], planlive: [], medialive: [], bible: [], songs: [], online: [] };
const runHooks = (name, ...a) => { for (const f of hooks[name]) { try { if (f(...a)) return true; } catch (e) { console.error(e); } } return false; };
// Long text -> parts of about `limit` letters, broken at a natural pause (. ; : , ) so words stay big.
function splitLong(text, limit) {
  if (!limit || text.length <= limit * 1.15) return [text];
  const count = Math.ceil(text.length / limit), target = text.length / count;
  const words = text.split(" "), parts = [];
  let cur = "";
  for (let i = 0; i < words.length; i++) {
    cur = cur ? cur + " " + words[i] : words[i];
    const left = words.slice(i + 1).join(" ").length;
    if (parts.length === count - 1 || !left) continue;
    const pause = /[.;:,!?]["'’”)]?$/.test(words[i]);
    // break at a pause once we are near the target size, or anywhere if we are well past it
    if ((pause && cur.length >= target * 0.7) || cur.length >= target * 1.25) { parts.push(cur); cur = ""; }
  }
  if (cur) parts.push(cur);
  return parts;
}
function versesText(book, chapter, v1, v2, part = 0) {
  const ch = bible().books[book].chapters[chapter];
  v2 = v2 || v1;
  const lines = [];
  for (let v = v1; v <= v2; v++) lines.push(v2 > v1 ? `${v} ${ch[v - 1]}` : ch[v - 1]);
  const pieces = splitLong(lines.join(" "), settings?.display?.split_chars ?? 230);
  if (part < 0) part = pieces.length - 1;
  part = Math.min(part, pieces.length - 1);
  const ref = refText(book, chapter, v1, v2);
  const more = pieces.length > 1 ? `  (${part + 1}/${pieces.length})` : "";
  const text = pieces[part] + (part < pieces.length - 1 ? " …" : "");
  return { text, ref, reference: `${ref} (${bibleId})${more}`, v2, part, parts: pieces.length };
}
function showVerses(book, chapter, v1, v2, part = 0) {
  const t = versesText(book, chapter, v1, v2, part);
  goLive("bible", t.text, t.reference, { kind: "bible", bible: bibleId, book, chapter, v1, v2: t.v2, part: t.part, parts: t.parts }, "", null,
    { type: "bible", label: t.ref, bible: bibleId, book, chapter, v1, v2: t.v2, preview: bible().books[book].chapters[chapter][v1 - 1] });
  if (nav.book !== book || nav.chapter !== chapter) showChapter(book, chapter, false);
  else markVerses();
  scrollToVerse(v1);
}
function showSlide(song, index) {
  const slides = splitSlides(song.lyrics);
  if (!slides[index]) return;
  goLive("song", slides[index].text, "", { kind: "song", id: song.id, index }, `${songName(song)} — ${slides[index].label || "slide " + (index + 1)}`, null,
    { type: "song", label: songName(song), id: song.id, index, preview: slides[index].text.split("\n")[0] });
  markSlides();
}
// A message typed on the phone. An empty line in it starts another screen; Next goes through them and then
// back to the verse, song or item that was on before the message (cursor.back).
function showWords(screens, n, look, back) {
  if (!back && cursor) { back = cursor.kind === "words" ? cursor.back : cursor; if (back) back = { ...back, cleared: false }; }
  if (back && !["bible", "song", "plan"].includes(back.kind)) back = null;
  goLive("text", screens[n], "", { kind: "words", screens, screen: n, look, back: back || null }, "Message · " + screens[0].split("\n")[0].slice(0, 60), { look });
}
function wordsStep(dir) {
  const { screens, screen, look, back } = cursor, n = screen + dir;
  if (!cursor.cleared && n >= 0 && n < screens.length) showWords(screens, n, look, back);
  else if (!cursor.cleared && dir < 0) return;
  else if (!back) { if (cursor.cleared) showWords(screens, screen, look, back); }
  else if (back.kind === "bible") showVerses(back.book, back.chapter, back.v1, back.v2, back.part || 0);
  else if (back.kind === "song") { const s = songById(back.id); if (s) showSlide(s, back.index); }
  else runHooks("message", { type: "command", cmd: "plan", index: back.index });
}
function clearScreen() {
  cursor = cursor ? { ...cursor, cleared: true } : null;
  updateLiveUI(null);
  api("/api/clear", {});
}
function step(dir) { live(() => stepLive(dir)); }
// where Next / Prev lands, without showing it (the phone remote shows what comes next): arguments for showVerses, or null
function bibleStep(dir) {
  const b = bible();
  let { book, chapter } = cursor;
  const part = cursor.part || 0, parts = cursor.parts || 1;
  if (cursor.cleared) return [book, chapter, cursor.v1, cursor.v2, part];
  // a long verse shown in parts: move through its parts first
  if (dir > 0 && part < parts - 1) return [book, chapter, cursor.v1, cursor.v2, part + 1];
  if (dir < 0 && part > 0) return [book, chapter, cursor.v1, cursor.v2, part - 1];
  let v = dir > 0 ? (cursor.v2 || cursor.v1) + 1 : cursor.v1 - 1;
  if (v > b.books[book].chapters[chapter].length) {
    if (chapter + 1 < b.books[book].chapters.length) { chapter++; v = 1; } else return null;
  } else if (v < 1) {
    if (chapter > 0) { chapter--; v = b.books[book].chapters[chapter].length; } else return null;
  }
  return [book, chapter, v, v, dir < 0 ? -1 : 0]; // going back lands on the last part
}
function songStep(dir) {      // {song, index} or null
  const song = songById(cursor.id), index = cursor.cleared ? cursor.index : cursor.index + dir;
  return song && index >= 0 && index < splitSlides(song.lyrics).length ? { song, index } : null;
}
function stepLive(dir) {
  if (!cursor) return;
  if (cursor.kind === "bible") {
    const to = bibleStep(dir);
    if (to) showVerses(...to);
  } else if (cursor.kind === "song") {
    const to = songStep(dir);
    if (to) showSlide(to.song, to.index);
  } else if (cursor.kind === "words") wordsStep(dir);
  else runHooks("step", dir);
}
function updateLiveUI(label) {
  const on = !!label;
  $("liveBadge").textContent = on ? "LIVE" : "OFF";
  $("liveBadge").classList.toggle("on", on);
  $("liveBadge2").textContent = on ? "LIVE" : "OFF";
  $("liveBadge2").classList.toggle("on", on);
  $("liveRef").textContent = on ? label : "Nothing on screen";
  markVerses(); markSlides();
  runHooks("live", cursor, on);
}
function addHistory(item) {
  history = history.filter((h) => h.label !== item.label || h.type !== item.type);
  history.unshift(item);
  history = history.slice(0, 40);
  store.set("history", history);
  renderHistory();
}
function renderHistory() {
  const box = $("history");
  box.replaceChildren(...history.map((h) => {
    const row = el("div", "hist");
    row.append(el("span", null, h.label), el("span", null, h.preview || ""));
    const show = () => {
      if (h.type === "bible") { nav.book = h.book; showVerses(h.book, h.chapter, h.v1, h.v2); }
      else { const s = songById(h.id) || songs.find((x) => x.title === h.title); if (s) { openSong(s); showSlide(s, h.index || 0); } }
    };
    row.onclick = show;
    row.ondblclick = () => live(show);
    row.title = "Click = preview · Double-click = live";
    return row;
  }));
}

// ---------------------------------------------------------------- bible browser
function buildBooks() {
  const ot = $("otBooks"), nt = $("ntBooks");
  ot.replaceChildren(); nt.replaceChildren();
  bible().books.forEach((b, i) => {
    const btn = el("button", "book " + (i < 39 ? "ot" : "nt"), SHORT[i] || b.name.slice(0, 4));
    btn.title = b.name;
    btn.dataset.i = i;
    btn.onclick = () => { showChapter(i, 0, true); openChapters(); };
    (i < 39 ? ot : nt).append(btn);
  });
  // drop-down version for small windows
  $("bookSel").replaceChildren(...bible().books.map((b, i) => new Option(b.name, i)));
}
$("bookSel").onchange = (e) => showChapter(+e.target.value, 0, true);
// The chapter numbers only appear after you click a book (or the chapter name above the verses),
// and close again when you pick a chapter - so the verses, Preview and Live get the room.
function openChapters() {
  const p = $("chapPanel");
  p.style.left = document.querySelector("#tab-bible .books").offsetWidth + "px";
  p.classList.add("open");
  p.querySelector("button.active")?.scrollIntoView({ block: "nearest" });
}
function closeChapters() { $("chapPanel").classList.remove("open"); }
$("chapClose").onclick = closeChapters;
$("verseTitle").onclick = () => $("chapPanel").classList.contains("open") ? closeChapters() : openChapters();
$("verseList").addEventListener("mousedown", closeChapters);
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && $("chapPanel").classList.contains("open")) { closeChapters(); e.stopImmediatePropagation(); } }, true);
$("chapSel").onchange = (e) => showChapter(nav.book, +e.target.value, true);
function showChapter(book, chapter, fromClick) {
  const b = bible().books[book];
  if (!b) return;
  chapter = Math.min(chapter, b.chapters.length - 1);
  nav = { book, chapter };
  document.querySelectorAll(".book").forEach((x) => x.classList.toggle("active", +x.dataset.i === book));
  $("chapTitle").textContent = `${b.name} — chapter`;
  const grid = $("chapGrid");
  grid.replaceChildren(...b.chapters.map((_, c) => {
    const btn = el("button", c === chapter ? "active" : "", c + 1);
    btn.onclick = () => { showChapter(book, c, true); closeChapters(); };
    return btn;
  }));
  $("verseTitle").textContent = `${b.name} ${chapter + 1} ▾`;
  $("bookSel").value = String(book);
  $("chapSel").replaceChildren(...b.chapters.map((_, c) => new Option(`Chapter ${c + 1}`, c)));
  $("chapSel").value = String(chapter);
  const list = $("verseList");
  const frag = document.createDocumentFragment();
  const editable = !!bibleInfo[bibleId]?.editable;
  b.chapters[chapter].forEach((t, v) => {
    const row = el("div", "verse");
    row.dataset.v = v + 1;
    row.append(el("span", "vn", v + 1), el("span", t ? null : "missing", t || (editable ? "(missing — click ✎ to type it in)" : "")));
    if (editable) {
      const e = el("button", "vedit", "✎");
      e.title = "Edit this verse";
      row.append(e);
    }
    frag.append(row);
  });
  list.replaceChildren(frag);
  list.scrollTop = 0;
  markVerses();
  if (fromClick) anchor = null;
}
$("verseList").addEventListener("click", (e) => {
  const row = e.target.closest(".verse");
  if (!row) return;
  const v = +row.dataset.v;
  // ✎ button, or a missing verse in an editable Bible: open the verse editor instead of showing it
  if (e.target.closest(".vedit") || (!bible().books[nav.book].chapters[nav.chapter][v - 1] && bibleInfo[bibleId]?.editable)) {
    openVerseEditor(nav.book, nav.chapter, v);
    return;
  }
  if (e.shiftKey && anchor && anchor.book === nav.book && anchor.chapter === nav.chapter) {
    showVerses(nav.book, nav.chapter, Math.min(anchor.v, v), Math.max(anchor.v, v));
  } else {
    anchor = { book: nav.book, chapter: nav.chapter, v };
    showVerses(nav.book, nav.chapter, v, v);
  }
});
$("verseList").addEventListener("dblclick", (e) => {
  const row = e.target.closest(".verse");
  if (!row || e.target.closest(".vedit") || !pending || pending.kind !== "bible") return;
  goLivePreview();       // the verse(s) the clicks just put in Preview
});
// ---- correcting a verse (only Bibles marked editable, like the scanned 1900 Yoruba)
let veTarget = null;
function openVerseEditor(book, chapter, v) {
  veTarget = { bible: bibleId, book, chapter, v };
  $("veRef").textContent = `Edit ${refText(book, chapter, v)} (${bibleId})`;
  $("veText").value = bible().books[book].chapters[chapter][v - 1] || "";
  $("verseEditor").classList.remove("hidden");
  $("veText").focus();
}
$("veCancel").onclick = () => $("verseEditor").classList.add("hidden");
$("veSave").onclick = async () => {
  if (!veTarget) return;
  const t = veTarget, text = $("veText").value.replace(/\s+/g, " ").trim();
  const r = await api("/api/bible/edit", { bible: t.bible, book: t.book, chapter: t.chapter, verse: t.v, text });
  if (!r.ok) return toast(r.error || "Could not save the verse.");
  bibles[t.bible].books[t.book].chapters[t.chapter][t.v - 1] = text;
  $("verseEditor").classList.add("hidden");
  const keep = $("verseList").scrollTop;
  if (bibleId === t.bible && nav.book === t.book && nav.chapter === t.chapter) { showChapter(t.book, t.chapter, false); $("verseList").scrollTop = keep; }
  // if that verse is on screen right now, show the corrected words
  if (cursor && cursor.kind === "bible" && !cursor.cleared && cursor.bible === t.bible && cursor.book === t.book
      && cursor.chapter === t.chapter && t.v >= cursor.v1 && t.v <= (cursor.v2 || cursor.v1)) showVerses(cursor.book, cursor.chapter, cursor.v1, cursor.v2);
  toast("Verse saved.");
};

function markVerses() {
  const live = cursor && cursor.kind === "bible" && !cursor.cleared && cursor.bible === bibleId && cursor.book === nav.book && cursor.chapter === nav.chapter;
  const isCursor = cursor && cursor.kind === "bible" && cursor.book === nav.book && cursor.chapter === nav.chapter;
  document.querySelectorAll("#verseList .verse").forEach((r) => {
    const v = +r.dataset.v, inside = isCursor && v >= cursor.v1 && v <= (cursor.v2 || cursor.v1);
    r.classList.toggle("live", !!(live && inside));
    r.classList.toggle("cursor", !!(inside && !live));
    const pc = pending && !pending.onAir && pending.kind === "bible" ? pending.cursor : null;
    r.classList.toggle("pv", !!(pc && pc.bible === bibleId && pc.book === nav.book && pc.chapter === nav.chapter && v >= pc.v1 && v <= (pc.v2 || pc.v1)));
  });
}
function scrollToVerse(v) {
  const row = document.querySelector(`#verseList .verse[data-v="${v}"]`);
  if (row) row.scrollIntoView({ block: "nearest" });
}

// ---------------------------------------------------------------- songs
const { splitSlides, bookCode } = CP;
// hymn books: each has a short code from its initials ("Sacred Songs and Solos" -> SSS) for typing "sss 23"
let books = [];
const songName = (s) => (s.number ? `${s.number}. ` : "") + s.title;
const songById = (id) => songs.find((x) => x.id === id);
async function loadSongs(selectId) {
  const r = await api("/api/songs");
  songs = r.songs; books = r.books;
  // book filter + editor's book list
  const bf = $("bookFilter"), keep = bf.value || store.get("hymnBook", "");
  bf.replaceChildren(new Option("All hymn books", ""), ...books.map((b) => new Option(`${b.name} (${bookCode(b.name)})`, b.name)));
  bf.value = [...bf.options].some((o) => o.value === keep) ? keep : (books[0]?.name || "");
  $("bookList").replaceChildren(...books.map((b) => new Option(b.name)));
  renderSongList();
  if (selectId) { const s = songById(selectId); if (s) openSong(s); }
  else if (currentSong) { const s = songById(currentSong.id); s ? openSong(s) : clearSongView(); }
  runHooks("songs");
}
function renderSongList() {
  const f = $("songFilter").value.trim().toLowerCase();
  const section = songSection, book = section === "hymns" ? $("bookFilter").value : section === "mine" ? "__mine" : "";
  $("bookPick").classList.toggle("hidden", section !== "hymns" || !books.length);
  const list = songs.filter((s) => (!book || (book === "__mine" ? !s.book : s.book === book)) && (section !== "hymns" || s.book)
    && (!f || String(s.number) === f || s.title.toLowerCase().includes(f) || s.lyrics.toLowerCase().includes(f)));
  // draw at most 400 at a time so the list stays quick (use the filter to find the rest)
  $("songList").replaceChildren(...list.slice(0, 400).map((s) => {
    const d = el("div", "song-item" + (currentSong && currentSong.id === s.id ? " active" : ""));
    if (s.number) d.append(el("span", "song-num", s.number));
    d.append(el("span", null, s.title));
    if (s.book && !book) d.title = s.book;
    d.onclick = () => openSong(s);
    return d;
  }));
  if (list.length > 400) $("songList").append(el("div", "muted", `…and ${list.length - 400} more. Type in the filter box, or a number.`));
  if (!list.length) $("songList").append(el("div", "muted", songs.length ? "No match." : "No songs yet. Click + New song."));
  // drop-down version for small windows
  const ss = $("songSel");
  ss.replaceChildren(new Option(songs.length ? "— Pick a song —" : "No songs yet", ""),
    ...list.slice(0, 1500).map((s) => new Option((s.book ? bookCode(s.book) + " " : "") + songName(s), s.id)));
  ss.value = currentSong ? currentSong.id : "";
}
$("songSel").onchange = (e) => { const s = songById(e.target.value); if (s) openSong(s); };
$("bookFilter").onchange = () => { store.set("hymnBook", $("bookFilter").value); renderSongList(); };
// Songs sections: Hymns (by hymn book) | My Songs | All
let songSection = store.get("songSection", "hymns");
function setSongSection(v) {
  songSection = v; store.set("songSection", v);
  document.querySelectorAll("#songSection button").forEach((b) => b.classList.toggle("on", b.dataset.v === v));
  renderSongList();
}
document.querySelectorAll("#songSection button").forEach((b) => b.onclick = () => setSongSection(b.dataset.v));
document.querySelectorAll("#songSection button").forEach((b) => b.classList.toggle("on", b.dataset.v === songSection));
$("newSong2").onclick = () => openEditor(null);
function clearSongView() { currentSong = null; $("songTitle").textContent = "Pick a song"; $("slides").replaceChildren(); ["editSong", "deleteSong", "songToPlan"].forEach((id) => $(id).classList.add("hidden")); }
function openSong(s, stay) {
  currentSong = s;
  if (!stay) switchTab("songs");
  $("songTitle").textContent = (s.book ? `${s.book} · ` : "") + songName(s);
  ["editSong", "deleteSong", "songToPlan"].forEach((id) => $(id).classList.remove("hidden"));
  const slides = splitSlides(s.lyrics);
  $("slides").replaceChildren(...slides.map((sl, i) => {
    const card = el("div", "slide");
    card.dataset.i = i;
    const lab = el("div", "s-label");
    lab.append(el("span", null, sl.label || `Slide ${i + 1}`), el("span", null, i + 1));
    card.append(lab, el("div", null, sl.text));
    card.onclick = () => showSlide(s, i);
    card.ondblclick = () => live(() => showSlide(s, i));
    card.title = "Click = preview · Double-click = live";
    return card;
  }));
  renderSongList();
  markSlides();
}
function markSlides() {
  document.querySelectorAll("#slides .slide").forEach((c) => {
    c.classList.toggle("live", !!(cursor && cursor.kind === "song" && !cursor.cleared && currentSong && cursor.id === currentSong.id && cursor.index === +c.dataset.i));
    const pc = pending && !pending.onAir && pending.kind === "song" ? pending.cursor : null;
    c.classList.toggle("pv", !!(pc && currentSong && pc.id === currentSong.id && pc.index === +c.dataset.i));
  });
}
function openEditor(song) {
  $("editorHead").textContent = song ? "Edit song" : "New song";
  $("edTitle").value = song ? song.title : "";
  $("edBook").value = song ? song.book : (songSection === "hymns" ? $("bookFilter").value : "");
  $("edNumber").value = song && song.number ? song.number : "";
  $("edLyrics").value = song ? song.lyrics : "";
  $("editor").dataset.old = song ? song.id : "";
  $("editor").classList.remove("hidden");
  (song ? $("edLyrics") : $("edTitle")).focus();
}
$("newSong").onclick = () => openEditor(null);
$("editSong").onclick = () => currentSong && openEditor(currentSong);
$("deleteSong").onclick = async () => {
  if (!currentSong || !confirm(`Delete "${songName(currentSong)}"${currentSong.book ? " from " + currentSong.book : ""}?`)) return;
  await api("/api/songs/delete", { id: currentSong.id });
  clearSongView(); loadSongs();
};
$("edCancel").onclick = () => $("editor").classList.add("hidden");
$("edSave").onclick = async () => {
  const title = $("edTitle").value.trim();
  if (!title) return toast("Please give the song a title.");
  const r = await api("/api/songs/save", { title, lyrics: $("edLyrics").value, book: $("edBook").value.trim(),
    number: $("edNumber").value.trim(), old_id: $("editor").dataset.old || null });
  $("editor").classList.add("hidden");
  await loadSongs(r.id);
  toast("Saved.");
};
$("songFilter").oninput = renderSongList;
$("openSongsFolder").onclick = () => api("/api/open-folder", { which: "songs" });
$("openBiblesFolder").onclick = () => api("/api/open-folder", { which: "bibles" });

// ---------------------------------------------------------------- command bar
let results = [], sel = 0, searchTimer;
function highlight(text, words) {
  let h = esc(text);
  for (const w of words) if (w.length > 1) h = h.replace(new RegExp(`(${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi"), "<mark>$1</mark>");
  return h;
}
function computeResults(q) {
  const out = [];
  if (!q.trim() || !bible()) return out;
    // Hymn by number: "hymn 23", "h 23", "sss 23" (book initials) -> show its first slide
  const hm = q.trim().match(/^([a-z]{1,6})\s*\.?\s*(\d{1,5})$/i);
  if (hm && books.length) {
    const code = hm[1].toUpperCase();
    // "hymn"/"h" = the first hymn book; otherwise the book's initials (a Bible reference like "jn 3" still wins)
    const book = ["H", "HYMN", "HY"].includes(code) ? books[0]
      : (parseRef(q) && !parseRef(q).error ? null : books.find((b) => bookCode(b.name) === code));
    const s = book && songs.find((x) => x.book === book.name && x.number === +hm[2]);
    if (book) return [s
      ? { ref: `${bookCode(book.name)} ${s.number}`, text: s.title, kind: "Enter = show", run: () => { openSong(s); showSlide(s, 0); } }
      : { ref: "Not found", text: `No hymn ${hm[2]} in ${book.name}`, kind: "", run: () => {} }];
  }
  // Just numbers = a place in the book/chapter already open:  "16" -> verse 16,  "5:3" or "5 3" -> chapter 5 verse 3
  const nm = q.trim().match(/^(\d+)(?:\s*[:.,\s]\s*(\d+))?(?:\s*[-–]\s*(\d+))?$/);
  if (nm) {
    const b = bible().books[nav.book];
    let ch = nav.chapter, v1 = +nm[1], v2 = nm[3] ? +nm[3] : null;
    if (nm[2]) { ch = +nm[1] - 1; v1 = +nm[2]; }
    if (ch < 0 || ch >= b.chapters.length) return [{ ref: "Not found", text: `${b.name} has ${b.chapters.length} chapters`, kind: "", run: () => {} }];
    const n = b.chapters[ch].length;
    if (v1 < 1 || v1 > n) return [{ ref: "Not found", text: `${b.name} ${ch + 1} has ${n} verses`, kind: "", run: () => {} }];
    if (v2) v2 = Math.min(Math.max(v2, v1), n);
    return [{ ref: refText(nav.book, ch, v1, v2), text: b.chapters[ch].slice(v1 - 1, v2 || v1).join(" "), kind: "Enter = show",
      run: () => { switchTab("bible"); showVerses(nav.book, ch, v1, v2 || v1); } }];
  }
  const r = parseRef(q);
  if (r && !r.error) {
    const b = bible().books[r.book];
    if (r.chapter == null) {
      out.push({ ref: b.name, text: `Open ${b.name} (${b.chapters.length} chapters)`, kind: "Book", run: () => { switchTab("bible"); showChapter(r.book, 0, true); openChapters(); } });
    } else if (r.v1 == null) {
      out.push({ ref: `${b.name} ${r.chapter + 1}`, text: b.chapters[r.chapter][0], kind: "Show verse 1", run: () => { switchTab("bible"); showVerses(r.book, r.chapter, 1, 1); } });
    } else {
      out.push({ ref: refText(r.book, r.chapter, r.v1, r.v2), text: b.chapters[r.chapter].slice(r.v1 - 1, r.v2 || r.v1).join(" "), kind: "Enter = show",
        run: () => { switchTab("bible"); showVerses(r.book, r.chapter, r.v1, r.v2 || r.v1); } });
    }
  } else if (r && r.error) {
    out.push({ ref: "Not found", text: r.error, kind: "", run: () => { if (r.chapter != null) showChapter(r.book, r.chapter, true); } });
  }
  const words = q.toLowerCase().split(/\s+/).filter((w) => w.length > 1 && !/^\d+$/.test(w));
  if (q.trim().length >= 3 && words.length) {
    const ql = q.toLowerCase().trim();
    // songs first (titles, then lyrics)
    for (const s of songs) {
      const t = s.title.toLowerCase(), l = s.lyrics.toLowerCase();
      if (t.includes(ql) || words.every((w) => t.includes(w)) || l.includes(ql)) {
        out.push({ ref: (s.book ? bookCode(s.book) + " " : "") + songName(s), html: highlight(s.lyrics.split("\n").find((x) => x.toLowerCase().includes(words[0])) || s.lyrics.split("\n")[0] || "", words), kind: s.book ? "Hymn" : "Song", song: s,
          run: () => openSong(s) });
        if (out.length > 6) break;
      }
    }
    // Bible text search: whole phrase first, then all words
    if (!r || r.error) {
      const hits = [], loose = [];
      const books = bible().books;
      outer: for (let bi = 0; bi < books.length; bi++) {
        const chs = books[bi].chapters;
        for (let c = 0; c < chs.length; c++) {
          const vs = chs[c];
          for (let v = 0; v < vs.length; v++) {
            const t = vs[v].toLowerCase();
            if (t.includes(ql)) { hits.push([bi, c, v]); if (hits.length >= 40) break outer; }
            else if (loose.length < 40 && words.length > 1 && words.every((w) => t.includes(w))) loose.push([bi, c, v]);
          }
        }
      }
      for (const [bi, c, v] of hits.concat(loose).slice(0, 40)) {
        out.push({ ref: refText(bi, c, v + 1), html: highlight(books[bi].chapters[c][v], words), kind: "Bible",
          run: () => { switchTab("bible"); showVerses(bi, c, v + 1, v + 1); } });
      }
    }
  }
  return out;
}
function renderResults() {
  const box = $("results");
  if (!results.length) { box.classList.add("hidden"); return; }
  box.replaceChildren(...results.map((r, i) => {
    const d = el("div", "result" + (i === sel ? " sel" : ""));
    const t = el("span", "r-text");
    if (r.html != null) t.innerHTML = r.html; else t.textContent = r.text;
    d.append(el("span", "r-ref", r.ref), t, el("span", "r-kind", r.kind));
    d.onmousedown = (e) => { e.preventDefault(); sel = i; runSelected(); };
    return d;
  }));
  box.classList.remove("hidden");
  box.children[sel]?.scrollIntoView({ block: "nearest" });
}
function runSelected() {
  const r = results[sel];
  if (!r) return;
  r.run();
  // empty the box so arrow keys move to the next verse straight away
  $("cmd").value = "";
  results = []; renderResults();
}
const cmd = $("cmd");
cmd.addEventListener("input", () => {
  clearTimeout(searchTimer);
  const q = cmd.value;
  const quick = /^\s*\d/.test(q) && /^[\d\s:.,\-–]+$/.test(q) ? true : parseRef(q);
  // references are instant; word searches wait a moment for typing to stop
  const run = () => { results = computeResults(q); sel = 0; renderResults(); };
  if (quick === true || (quick && !quick.error)) run(); else searchTimer = setTimeout(run, 140);
});
cmd.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    clearTimeout(searchTimer);
    if (!results.length && cmd.value.trim()) { results = computeResults(cmd.value); sel = 0; }
    if (results.length) runSelected();
    else if (cmd.value.trim()) toast("Nothing found for that.");
    else if (pending && !pending.onAir && previewFirst()) goLivePreview();   // empty box + Enter = send the Preview live
    else if (cursor && cursor.cleared) step(1); // empty box + Enter = put the last verse/slide back
  } else if (e.key === "ArrowDown" && results.length) { e.preventDefault(); sel = Math.min(sel + 1, results.length - 1); renderResults(); }
  else if (e.key === "ArrowUp" && results.length) { e.preventDefault(); sel = Math.max(sel - 1, 0); renderResults(); }
  else if (e.key === "Escape") {
    e.preventDefault(); e.stopPropagation();
    if (cmd.value || results.length) { cmd.value = ""; results = []; renderResults(); } else clearScreen();
  } else if (!cmd.value && !results.length && ["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown", "PageDown", "PageUp"].includes(e.key)) {
    e.preventDefault(); step(["ArrowRight", "ArrowDown", "PageDown"].includes(e.key) ? 1 : -1);
  }
});
cmd.addEventListener("blur", () => setTimeout(() => { results = []; renderResults(); }, 150));

// ---------------------------------------------------------------- global keys
document.addEventListener("keydown", (e) => {
  const tag = document.activeElement?.tagName;
  const typing = (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT");
  if (e.key === "F1") { e.preventDefault(); switchTab("bible"); cmd.focus(); return; }
  if (e.key === "F2") { e.preventDefault(); switchTab("songs"); return; }
  if (e.key === "F4") { e.preventDefault(); live(() => runHooks("message", { type: "command", cmd: "nextitem" })); return; }
  if (e.key === "Enter" && e.ctrlKey && !document.querySelector(".modal:not(.hidden)")) { e.preventDefault(); goLivePreview(); return; }
  if (e.key === "F3") { e.preventDefault(); toggleLayout(); return; }
  if (!$("editor").classList.contains("hidden")) { if (e.key === "Escape") $("edCancel").click(); return; }
  if (!$("verseEditor").classList.contains("hidden")) { if (e.key === "Escape") $("veCancel").click(); return; }
  if (!$("usePick").classList.contains("hidden")) { if (e.key === "Escape") $("useCancel").click(); return; }
  if (!$("wizard").classList.contains("hidden")) return;
  if (typing) return;
  if (e.key === "Escape") { e.preventDefault(); clearScreen(); return; }
  if ((e.key === "n" || e.key === "N") && !e.ctrlKey && !e.altKey && !e.metaKey) { e.preventDefault(); live(() => runHooks("message", { type: "command", cmd: "nextitem" })); return; }
  if (["ArrowRight", "ArrowDown", "PageDown", " "].includes(e.key)) { e.preventDefault(); step(1); return; }
  if (["ArrowLeft", "ArrowUp", "PageUp"].includes(e.key)) { e.preventDefault(); step(-1); return; }
  if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey && /[\w]/.test(e.key)) { cmd.focus(); cmd.value = ""; }
});

// ---------------------------------------------------------------- tabs, live panel
function switchTab(name) {
  document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t.dataset.tab === name));
  document.querySelectorAll(".pane").forEach((p) => p.classList.toggle("active", p.id === "tab-" + name));
}
document.querySelectorAll(".tab").forEach((t) => t.onclick = () => switchTab(t.dataset.tab));
$("prevBtn").onclick = () => step(-1);
$("nextBtn").onclick = () => step(1);
$("clearBtn").onclick = clearScreen;
document.querySelectorAll("#live button").forEach((b) => b.addEventListener("mouseup", () => b.blur()));
// The two small pictures (Preview and Live) show what is really going out, by themselves:
// vMix / OBS connected -> the stream picture; otherwise the projector picture (NDI on and no projector open: the stream).
let screens = { stream: false, projector: false, ndi: false }, screensTimer = null, lookUntil = 0;
function followScreens() {
  clearTimeout(screensTimer);
  const wait = lookUntil - Date.now();
  if (wait > 0) { screensTimer = setTimeout(followScreens, wait); setPreviewLayout("lower"); return; }
  setPreviewLayout(screens.stream || (screens.ndi && !screens.projector) ? "lower" : "full");
}
hooks.message.push((m) => {
  if (m.type !== "screens") return;
  const lost = screens.stream && !m.stream;
  screens = m;
  clearTimeout(screensTimer);
  if (lost) screensTimer = setTimeout(followScreens, 3000); else followScreens();      // vMix reloading its page is not "gone"
});
function setPreviewLayout(lay) {
  if (!$("previewFrame").src.includes("layout=" + lay)) $("previewFrame").src = "/output?preview=1&layout=" + lay;
  if (!$("pvFrame").src.includes("layout=" + lay)) $("pvFrame").src = "/output?preview=1&feed=local&layout=" + lay;
}
function scalePreview() {
  document.querySelectorAll(".preview").forEach((box) => { const f = box.querySelector("iframe"); if (f) f.style.transform = `scale(${box.clientWidth / 1920})`; });
}
addEventListener("resize", scalePreview);
try { const ro = new ResizeObserver(scalePreview); document.querySelectorAll(".preview").forEach((b) => ro.observe(b)); } catch {}
// Preview panel: click the picture or "Go live" to put it on the projector and vMix
$("pvFrame").addEventListener("load", () => setTimeout(postPreview, 300));
$("pvBox").onclick = () => { if (!goLivePreview()) toast("Click a verse, song or item first — it shows here, then click here to go live."); };
$("pvGo").onclick = $("pvGo2").onclick = goLivePreview;
renderPreviewInfo();
$("projectorBtn").onclick = $("projectorBtn2").onclick = async () => { const r = await api("/api/projector", {}); toast(r.message || "Opened."); };
// small windows: the look switches hide behind a "Look" button
$("lookToggle").onclick = () => $("live").classList.toggle("show-look");
// small windows: a shorter hint in the type box
const smallScreen = matchMedia("(max-width: 640px)");
const setHint = () => { $("cmd").placeholder = smallScreen.matches ? "John 3:16 + Enter, Enter again = live" : "Type  John 3:16  (or just 16)  + Enter = Preview  ·  Enter again = on screen"; };
smallScreen.addEventListener("change", setHint); setHint();
$("bibleSelect").onchange = (e) => loadBible(e.target.value);

// vMix / stream look: lower third or full screen + the background style. Changes the live output at once.
//   Lower third: Shadow (see-through) | Dark box.   Full screen: B Background | T Transparent | D Dark.
const LOOK_STYLES = {
  lower: [["shadow", "Shadow"], ["box", "Dark box"]],
  full: [["picture", "Background"], ["shadow", "Shadow"], ["box", "Dark"]],
};
// Bible verses and songs each have their own: lower third or full screen
const layoutOf = (kind) => (settings.display["layout_" + kind] || settings.display.stream_layout) === "full" ? "full" : "lower";
function toggleLayout() {      // F3: the one on screen; with nothing on screen, the tab you are in
  const kind = cursor && !cursor.cleared && (cursor.kind === "bible" || cursor.kind === "song") ? cursor.kind
    : $("tab-songs").classList.contains("active") ? "song" : "bible";
  const to = layoutOf(kind) === "full" ? "lower" : "full";
  setLook("layout_" + kind, to);
  toast(`${kind === "bible" ? "Bible" : "Songs"}: ${to === "full" ? "full screen" : "lower third"}`);
}
function markLook() {
  if (!settings) return;
  document.querySelectorAll("[data-look] button").forEach((b) => b.classList.toggle("active", b.dataset.v === layoutOf(b.parentElement.dataset.look)));
  document.querySelectorAll("[data-style]").forEach((sel) => {       // the style of the layout that is chosen now
    const lay = layoutOf(sel.dataset.style);
    sel.replaceChildren(...LOOK_STYLES[lay].map(([v, t]) => new Option(t, v)));
    sel.value = settings.display[`style_${sel.dataset.style}_${lay}`] || LOOK_STYLES[lay][0][0];
  });
}
async function setLook(key, value) {
  settings = await api("/api/settings", { display: { [key]: value } });
  markLook();
  // vMix not connected yet: show the stream look for a moment so you can see the change
  lookUntil = Date.now() + 8000;
  followScreens();
}
document.querySelectorAll("[data-look] button").forEach((b) => b.onclick = () => setLook("layout_" + b.parentElement.dataset.look, b.dataset.v));
document.querySelectorAll("[data-style]").forEach((s) => s.onchange = () => setLook(`style_${s.dataset.style}_${layoutOf(s.dataset.style)}`, s.value));
document.querySelectorAll(".seg2 button").forEach((b) => b.addEventListener("mouseup", () => b.blur()));
// right panel: Order of Service | Recent
document.querySelectorAll("#panelTabs button").forEach((b) => b.onclick = () => {
  document.querySelectorAll("#panelTabs button").forEach((x) => x.classList.toggle("active", x === b));
  const plan = b.dataset.v === "plan";
  $("planHead").classList.toggle("hidden", !plan); $("planMini").classList.toggle("hidden", !plan);
  $("history").classList.toggle("hidden", plan);
  store.set("panelTab", b.dataset.v);
});
if (store.get("panelTab", "plan") === "recent") document.querySelector('#panelTabs button[data-v="recent"]').click();

// light / dark / auto (follows Windows)
const THEMES = ["auto", "light", "dark"];
function applyTheme(t) {
  if (t === "auto") delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
  $("themeBtn").textContent = $("themeBtn2").textContent = "Theme: " + t[0].toUpperCase() + t.slice(1);
  store.set("theme", t);
}
$("themeBtn").onclick = $("themeBtn2").onclick = () => applyTheme(THEMES[(THEMES.indexOf(store.get("theme", "auto")) + 1) % 3]);
applyTheme(THEMES.includes(store.get("theme", "auto")) ? store.get("theme", "auto") : "auto");

// connection light: listen to the same live feed the outputs use
function watchConnection() {
  const es = new EventSource("/api/events?role=control");
  es.onopen = () => { $("conn").classList.add("ok"); runHooks("online"); };
  es.onerror = () => $("conn").classList.remove("ok");
  es.onmessage = (e) => {
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m.type === "command") remoteCommand(m);
    else if (m.type === "live" && !cursor && m.kind !== "clear") {
      // the window was opened again while something is on screen: show what it is
      cursor = m.cursor && ["bible", "song", "words"].includes(m.cursor.kind) ? m.cursor : { kind: "restored" };
      updateLiveUI(m.kind === "bible" ? m.reference : m.label || m.kind);
    } else runHooks("message", m);
  };
}
// the phone remote asks; this screen does the work (so it works exactly like typing here)
async function remoteSong(id, index) {
  if (!songById(id)) await loadSongs();      // a song file added after this window was opened
  const s = songById(id);
  if (!s) return;
  openSong(s, true);
  live(() => showSlide(s, index));
}
async function remoteBible(id) {
  if (![...$("bibleSelect").options].some((o) => o.value === id) || id === bibleId) return;
  $("bibleSelect").value = id;
  await loadBible(id);
  if (cursor && cursor.kind === "bible" && !cursor.cleared) {      // a verse is on screen: show it in the new version
    const n = bible().books[cursor.book]?.chapters[cursor.chapter]?.length;
    if (n) live(() => showVerses(cursor.book, cursor.chapter, Math.min(cursor.v1, n), Math.min(cursor.v2 || cursor.v1, n)));
  }
}
async function loadSongsQuietly() {      // a song was added on a phone: do not move this screen away from what is open
  const r = await api("/api/songs");
  songs = r.songs; books = r.books;
  const s = currentSong && songById(currentSong.id);
  if (s) openSong(s, true); else renderSongList();
  runHooks("songs");
}
function remoteCommand(m) {
  if (m.cmd === "clear") { cursor = cursor ? { ...cursor, cleared: true } : null; updateLiveUI(null); return; }
  if (m.cmd === "look") { if (["bible", "song"].includes(m.data.kind)) setLook("layout_" + m.data.kind, m.data.value === "full" ? "full" : "lower"); return; }
  if (m.cmd === "bible") { remoteBible(String(m.data.id)); return; }
  if (m.cmd === "song") { remoteSong(String(m.data.id), +m.data.index || 0); return; }
  if (m.cmd === "songs") { loadSongsQuietly(); return; }
  if (m.cmd === "words") {
    const screens = String(m.data.text || "").replace(/\r/g, "").split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);
    if (screens.length) live(() => showWords(screens, 0, m.data.look === "full" ? "full" : "lower"));
    return;
  }
  if (m.cmd === "planedit") { runHooks("message", m); return; }
  live(() => remoteCommandLive(m));
}   // the phone has no preview: straight to live
function remoteCommandLive(m) {
  if (m.cmd === "next") step(1);
  else if (m.cmd === "prev") step(-1);
  else if (m.cmd === "query" && m.q) {
    results = computeResults(m.q); sel = 0;
    if (results.length && results[0].ref !== "Not found") { results[0].run(); if (results[0].song) showSlide(results[0].song, 0); }
    results = []; renderResults();
  } else runHooks("message", m);   // plan / nextitem: Order of Service
}

// ---------------------------------------------------------------- settings
const origin = location.origin;
$("urlLower").textContent = `${origin}/output?layout=lower&bg=transparent`;
$("urlFull").textContent = `${origin}/output?layout=full`;
document.querySelectorAll("[data-copy]").forEach((b) => b.onclick = async () => {
  try { await navigator.clipboard.writeText($(b.dataset.copy).textContent); toast("Copied. Paste it into vMix."); }
  catch { toast("Select the address and press Ctrl+C."); }
});
// ---- vMix on another computer
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); toast("Copied. Paste it into vMix on the other computer."); }
  catch { toast("Select the address and press Ctrl+C."); }
}
async function loadNetwork() {
  let n;
  try { n = await api("/api/network"); } catch { return; }
  $("vmixWhere").value = n.allow ? "other" : "same";
  $("netBox").classList.toggle("hidden", !n.allow);
  $("sameText").classList.toggle("hidden", n.allow);
  $("urlLower").parentElement.classList.toggle("hidden", n.allow);   // the 127.0.0.1 address only works on this computer
  const rows = [];
  const hosts = [...n.addresses, n.computer];
  if (!n.addresses.length) rows.push(el("p", "muted", "This computer is not on a network right now. Connect it to the church network (cable or Wi-Fi)."));
  hosts.forEach((h, i) => {
    const url = `http://${h}:${n.port}/output?layout=lower&bg=transparent`;
    const row = el("div", "copyrow");
    const b = el("button", "small", "Copy");
    b.onclick = () => copyText(url);
    row.append(el("code", null, url), b);
    rows.push(el("div", "muted", i < n.addresses.length ? (i === 0 ? "Network address (use this one):" : "Other address of this computer:")
      : "Or by computer name (works on many networks, and keeps working if the number above changes):"), row);
  });
  $("netAddresses").replaceChildren(...rows);
  $("fwText").textContent = n.firewall === true ? "✓ Windows Firewall lets vMix in."
    : n.firewall === false ? "Windows Firewall may block vMix. Click the button below and choose “Yes” in the Windows box."
    : "";
  $("fwBtn").classList.toggle("hidden", n.firewall === true);
}
// ---- NDI video output
let ndiTimer = null;
async function loadNdi() {
  clearTimeout(ndiTimer);
  let s;
  try { s = await api("/api/ndi"); } catch { return; }
  const box = $("ndiStatus");
  box.textContent = s.state === "on" ? (s.receivers ? `✓ On. ${s.receivers} program${s.receivers > 1 ? "s are" : " is"} receiving it.` : "✓ On. Waiting for vMix or OBS to pick “Church Presenter”.")
    : s.state === "starting" ? "Starting…"
    : s.state === "no-library" ? "This computer has no NDI library yet. Install the free “NDI Tools”, then switch this off and on again. "
    : s.state === "error" ? "NDI could not start: " + (s.note || "") : "";
  if (s.state === "no-library") {
    const b = el("button", "small", "Get NDI Tools");
    b.onclick = () => api("/api/open-url", { url: "https://ndi.video/tools/" });
    box.append(b);
  }
  if (s.state !== "off" && !$("sec-vmix").classList.contains("hidden")) ndiTimer = setTimeout(loadNdi, 2000);
}
$("ndiOn").onchange = async (e) => {
  settings = await api("/api/settings", { ndi: { enabled: e.target.checked } });
  loadNdi();
};
$("vmixWhere").onchange = async (e) => {
  const allow = e.target.value === "other";
  const r = await api("/api/network", { allow });
  if (r.restarting) {
    toast(allow ? "Opening Church Presenter to the church network… (a few seconds)" : "Switching back to this computer only… (a few seconds)");
    for (let i = 0; i < 30; i++) {                 // wait for the app to come back
      await new Promise((ok) => setTimeout(ok, 700));
      try { await api("/api/network"); break; } catch {}
    }
  }
  loadNetwork();
};
$("fwBtn").onclick = async () => {
  const r = await api("/api/firewall", {});
  toast(r.ok ? "Windows will ask “Do you want to allow…” – click Yes." : "Could not ask Windows. Please allow Church Presenter in Windows Firewall yourself.");
  setTimeout(loadNetwork, 8000);
};

let vmixInputs = [];
function fillFieldSelects() {
  const inp = vmixInputs.find((i) => i.title === $("vmixTitle").value);
  const fields = inp ? inp.fields : [];
  for (const [id, key] of [["vmixText", "text_field"], ["vmixRef", "reference_field"]]) {
    const s = $(id), cur = settings.vmix[key];
    s.replaceChildren(new Option("— none —", ""));
    const all = new Set(fields); if (cur) all.add(cur);
    for (const f of all) s.add(new Option(f, f, false, f === cur));
  }
}
// text size choices, in percent of the standard size (100% = normal)
const SIZES = [60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 175, 200];
function fillSizeSelect(sel, value) {
  sel.replaceChildren(...SIZES.map((p) => new Option(p === 100 ? "100% (normal)" : p + "%", p)));
  if (!SIZES.includes(+value)) sel.add(new Option(value + "%", value));
  sel.value = String(value);
}
const REF_POS = [["under", "Under the verse"], ["above", "Above the verse"], ["end", "At the end of the verse"], ["corner", "Small, in the corner"], ["none", "Don't show it"]];
for (const id of ["dRefFull", "dRefLower"]) $(id).replaceChildren(...REF_POS.map(([v, t]) => new Option(t, v)));
function fillSettings() {
  const v = settings.vmix, d = settings.display;
  $("ndiOn").checked = !!(settings.ndi && settings.ndi.enabled);
  $("vmixEnabled").checked = !!v.enabled; $("vmixHost").value = v.host; $("vmixPort").value = v.port;
  $("vmixOverlay").value = String(v.overlay || 0);
  const t = $("vmixTitle");
  if (v.title_input && ![...t.options].some((o) => o.value === v.title_input)) t.add(new Option(v.title_input, v.title_input));
  t.value = v.title_input || "";
  fillFieldSelects();
  $("dFont").value = d.font; $("dColor").value = d.color;
  fillSizeSelect($("dSizeFull"), d.size_full || 100);
  fillSizeSelect($("dSizeLower"), d.size_lower || 100);
  $("dRefFull").value = d.ref_full || "under"; $("dRefLower").value = d.ref_lower || "under";
  $("dShadow").checked = d.shadow; $("dUpper").checked = d.uppercase_songs;
  $("dBold").checked = d.bold !== false; $("dDim").value = d.bg_dim ?? 30;
  const sp = String(d.split_chars ?? 230), ss = $("dSplit");
  if (![...ss.options].some((o) => o.value === sp)) ss.add(new Option(`Split into parts of ${sp} letters`, sp));
  ss.value = sp;
  runHooks("settings", settings);
}
async function saveSettings(extra) {
  settings = await api("/api/settings", {
    vmix: { enabled: $("vmixEnabled").checked, host: $("vmixHost").value.trim() || "127.0.0.1", port: +$("vmixPort").value || 8088,
            title_input: $("vmixTitle").value, text_field: $("vmixText").value, reference_field: $("vmixRef").value, overlay: +$("vmixOverlay").value },
    display: { font: $("dFont").value, color: $("dColor").value,
               size_full: +$("dSizeFull").value, size_lower: +$("dSizeLower").value,
               ref_full: $("dRefFull").value, ref_lower: $("dRefLower").value,
               shadow: $("dShadow").checked, uppercase_songs: $("dUpper").checked,
               bold: $("dBold").checked, bg_dim: +$("dDim").value, split_chars: +$("dSplit").value },
  });
  return settings;
}
// save just some settings (other parts of the screen use this)
async function saveSome(part) { settings = await api("/api/settings", part); runHooks("settings", settings); return settings; }
["vmixEnabled", "vmixHost", "vmixPort", "vmixOverlay", "vmixText", "vmixRef", "dFont", "dColor", "dSizeFull", "dSizeLower", "dRefFull", "dRefLower",
 "dShadow", "dUpper", "dBold", "dDim", "dSplit"]
  .forEach((id) => $(id).addEventListener("change", () => saveSettings()));

$("vmixTitle").addEventListener("change", () => {
  fillFieldSelects();
  // pick the first text field automatically
  if (!$("vmixText").value && $("vmixText").options.length > 1) $("vmixText").selectedIndex = 1;
  saveSettings();
});
$("vmixFind").onclick = async () => {
  await saveSettings();
  $("vmixStatus").textContent = "Looking for vMix…";
  const r = await api("/api/vmix/inputs");
  if (!r.ok) { $("vmixStatus").textContent = "vMix not found. Is vMix open, with Web Controller turned on?"; return; }
  vmixInputs = r.inputs.filter((i) => i.fields.length);
  $("vmixStatus").textContent = `Found vMix ${r.version}: ${vmixInputs.length} title input(s).`;
  const t = $("vmixTitle"), cur = settings.vmix.title_input;
  t.replaceChildren(new Option("— choose —", ""));
  for (const i of vmixInputs) t.add(new Option(`${i.number}. ${i.title}`, i.title, false, i.title === cur));
  fillFieldSelects();
};

// ---------------------------------------------------------------- start
let bibleList = [];
const ready = (async function start() {
  scalePreview();
  watchConnection();
  settings = await api("/api/settings");
  fillSettings();
  markLook();
  loadNetwork();
  const list = bibleList = await api("/api/bibles");
  const s = $("bibleSelect");
  for (const b of list) { s.add(new Option(b.name, b.id)); bibleInfo[b.id] = b; }
  // owners / licences, behind the scenes only
  $("bibleOwners").replaceChildren(...list.map((b) => {
    const row = el("div", "owner");
    row.append(el("b", null, b.name), el("span", null, b.copyright || "No owner note yet."));
    return row;
  }));
  const want = store.get("bible", settings.bible);
  const id = list.some((b) => b.id === want) ? want : list[0]?.id;
  if (id) { s.value = id; await loadBible(id); }
  renderHistory();
  await loadSongs();
  cmd.focus();
  return true;
})();
