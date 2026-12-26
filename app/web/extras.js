"use strict";
// ---------------------------------------------------------------- Settings sections, phone remote, credits, updates, welcome wizard

// ---- settings side menu
function settingsSection(sec) {
  document.querySelectorAll("#setSide button").forEach((b) => b.classList.toggle("on", b.dataset.sec === sec));
  document.querySelectorAll(".set-sec").forEach((s) => s.classList.toggle("hidden", s.id !== "sec-" + sec));
  if (sec === "remote") loadRemote();
  if (sec === "vmix") loadNdi();
  if (sec === "help") renderCredits();
}
document.querySelectorAll("#setSide button").forEach((b) => b.onclick = () => settingsSection(b.dataset.sec));
function helpTab(v) {
  document.querySelectorAll("#helpTabs button").forEach((b) => b.classList.toggle("on", b.dataset.v === v));
  for (const k of ["howto", "credits", "about"]) $("help-" + k).classList.toggle("hidden", k !== v);
}
document.querySelectorAll("#helpTabs button").forEach((b) => b.onclick = () => helpTab(b.dataset.v));

// ---- phone remote
async function loadRemote() {
  const r = settings.remote || {};
  $("remEnabled").checked = r.enabled !== false;
  $("remPin").textContent = r.pin || "----";
  let n = null;
  try { n = await api("/api/network"); } catch {}
  const net = n && n.allow;
  $("remOff").classList.toggle("hidden", !!net);
  const rows = [];
  if (n) for (const h of net ? [...n.addresses, n.computer] : []) {
    const url = `http://${h}:${n.port}/remote`;
    const row = el("div", "copyrow"), b = el("button", "small", "Copy");
    b.onclick = async () => { try { await navigator.clipboard.writeText(url); toast("Copied."); } catch { toast("Select the address and press Ctrl+C."); } };
    row.append(el("code", null, url), b);
    rows.push(row);
  }
  if (net && n && !n.addresses.length) rows.push(el("p", "muted", "This computer is not on a network right now."));
  $("remAddresses").replaceChildren(...rows);
}
$("remEnabled").onchange = () => saveSome({ remote: { enabled: $("remEnabled").checked } });
$("remNewPin").onclick = async () => {
  await saveSome({ remote: { pin: String(Math.floor(Math.random() * 10000)).padStart(4, "0") } });
  loadRemote(); toast("New PIN. Phones must type it again.");
};
$("remNet").onclick = () => { $("vmixWhere").value = "other"; $("vmixWhere").onchange({ target: $("vmixWhere") }); setTimeout(loadRemote, 9000); };

// ---- credits (never projected)
const FONT_CREDITS = [
  ["Anton", "Vernon Adams"], ["Bebas Neue", "Ryoichi Tsunekawa (Dharma Type)"], ["Caveat", "Impallari Type"], ["Cinzel", "Natanael Gama"],
  ["Cormorant Garamond", "Christian Thalmann"], ["Great Vibes", "Robert Leuschke (TypeSETit)"], ["Montserrat", "Julieta Ulanovsky and contributors"],
  ["Playfair Display", "Claus Eggers Sørensen"],
];
function creditsData() {
  const sec = [];
  sec.push({ title: "Photos (Unsplash licence — free to use; we credit the photographers)", rows: Object.values(CP.PHOTOS).map((p) => [p.name, `Photo by ${p.by} on Unsplash`, p.url]) });
  sec.push({ title: "Fonts (SIL Open Font License 1.1 — the licence is in the program folder, app/web/fonts/OFL.txt)", rows: FONT_CREDITS.map(([f, by]) => [f, `by ${by}`, "https://fonts.google.com/specimen/" + f.replace(/ /g, "+")]) });
  sec.push({ title: "Gradients, moving backgrounds and templates", rows: [["All 28 gradients, 6 moving backgrounds and the Order of Service templates", "Made for Church Presenter — free to use in your church", ""]] });
  sec.push({ title: "Bibles", rows: bibleList.map((b) => [b.name, b.copyright || "No owner note yet.", ""]) });
  const bookNames = [...new Set(songs.filter((s) => s.book).map((s) => s.book))];
  sec.push({ title: "Hymn books", rows: bookNames.length ? bookNames.map((b) => [b, "Words of old hymns are public domain. For newer songs you add, your church needs its own licence (for example CCLI).", ""])
    : [["(none yet)", "", ""]] });
  sec.push({ title: "Free graphics websites (links only — nothing from them is included in the app)", rows: CP.MORE_SOURCES.map((s) => [s.name, s.terms, s.url]) });
  return sec;
}
function renderCredits() {
  $("creditsBox").replaceChildren(...creditsData().map((s) => {
    const c = el("div", "set-card pad credit-sec");
    c.append(el("h2", null, s.title));
    for (const [a, b, url] of s.rows) {
      const r = el("div", "credit-row");
      r.append(el("b", null, a), el("span", null, b));
      if (url) { const l = el("a", "link", "source ↗"); l.href = "#"; l.onclick = (e) => { e.preventDefault(); api("/api/open-url", { url }); }; r.append(l); }
      c.append(r);
    }
    return c;
  }));
}
$("creditsSave").onclick = () => {
  const lines = ["Church Presenter — credits and sources", "(For your records. These are never shown on the projector or live stream.)", ""];
  for (const s of creditsData()) { lines.push(s.title, "-".repeat(Math.min(70, s.title.length))); for (const [a, b, url] of s.rows) lines.push(`${a}: ${b}${url ? "  " + url : ""}`); lines.push(""); }
  const blob = new Blob([lines.join("\r\n")], { type: "text/plain" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "Church Presenter credits.txt"; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast("Saved to your Downloads folder.");
};

// ---- version and updates
let updateInfo = null;
async function loadVersion() {
  const v = await api("/api/version").catch(() => ({}));
  $("verText").textContent = "Church Presenter " + (v.version || "");
  $("verText2").textContent = v.version || "";
  $("updRepo").value = settings.update_repo || "";
  $("autoUpd").checked = settings.auto_update_check !== false;
}
function showUpdate(info) {
  updateInfo = info;
  const st = $("updStatus");
  st.replaceChildren();
  if (!info.ok) { st.textContent = info.error; return; }
  if (!info.newer) { st.textContent = `You have the newest version (${info.current}).`; return; }
  st.append(`Version ${info.latest} is ready. `);
  const b = el("button", "primary small", `Install version ${info.latest}`);
  b.onclick = installUpdate;
  st.append(b);
  $("updateBadge").textContent = `Update ${info.latest} available`;
  $("updateBadge").classList.remove("hidden");
}
async function checkUpdate(force) {
  $("updStatus").textContent = "Checking…";
  const info = await api("/api/update/check" + (force ? "?force=1" : "")).catch(() => ({ ok: false, error: "Could not check." }));
  showUpdate(info);
  return info;
}
async function installUpdate() {
  if (!updateInfo?.newer) return;
  if (!confirm(`Install Church Presenter ${updateInfo.latest} now?\n\nThe app closes, updates itself and opens again in about a minute. Your songs, services, pictures and settings are kept.`)) return;
  $("updStatus").textContent = "Downloading the update…";
  const r = await api("/api/update/install", {}).catch(() => ({ ok: false, error: "Could not download the update." }));
  if (!r.ok) { $("updStatus").textContent = r.error; return; }
  document.body.replaceChildren(el("div", "updating", `Installing Church Presenter ${r.version}… This window comes back by itself in about a minute.`));
  // wait for the new version to start, then reload this window
  const want = r.version;
  for (let i = 0; i < 150; i++) {
    await new Promise((ok) => setTimeout(ok, 2000));
    const v = await fetch("/api/version").then((x) => x.json()).catch(() => null);
    if (v && v.version === want) { location.reload(); return; }
  }
  document.body.replaceChildren(el("div", "updating", "The update is taking long. Please open Church Presenter again from the Desktop icon."));
}
$("updCheck").onclick = $("updCheck2").onclick = () => { settingsSection("help"); helpTab("about"); checkUpdate(true); };
$("updateBadge").onclick = () => { switchTab("settings"); settingsSection("help"); helpTab("about"); if (updateInfo) showUpdate(updateInfo); };
$("updRepo").onchange = () => saveSome({ update_repo: $("updRepo").value.trim() });
$("autoUpd").onchange = () => saveSome({ auto_update_check: $("autoUpd").checked });

// ---- welcome wizard (first start, or Settings › General › Run it again)
let wizStep = 1;
function openWizard() {
  const box = $("wizBibles");
  const cur = store.get("bible", settings.bible);
  box.replaceChildren(...bibleList.map((b) => {
    const l = el("label", "opt");
    const r = el("input"); r.type = "radio"; r.name = "wb"; r.value = b.id; r.checked = b.id === cur;
    const t = el("span"); t.append(el("b", null, b.name), el("small", null, (b.copyright || "").split(/[.\n]/)[0]));
    l.append(r, t);
    return l;
  }));
  if (!box.querySelector("input:checked") && box.querySelector("input")) box.querySelector("input").checked = true;
  document.querySelector(`#wizard input[name=wv][value=${settings.allow_other_computers ? "other" : "same"}]`).checked = true;
  wizStep = 1; wizShow();
  $("wizard").classList.remove("hidden");
}
function wizShow() {
  for (let i = 1; i <= 3; i++) $("wiz-" + i).classList.toggle("hidden", i !== wizStep);
  document.querySelectorAll("#wizSteps li").forEach((li, i) => { li.classList.toggle("on", i + 1 === wizStep); li.classList.toggle("done", i + 1 < wizStep); });
  $("wizCount").textContent = `Question ${wizStep} of 3`;
  $("wizBack").style.visibility = wizStep > 1 ? "visible" : "hidden";
  $("wizNext").textContent = wizStep === 3 ? "Finish" : "Next";
}
$("wizBack").onclick = () => { if (wizStep > 1) { wizStep--; wizShow(); } };
$("wizNext").onclick = async () => {
  if (wizStep < 3) { wizStep++; wizShow(); return; }
  $("wizard").classList.add("hidden");
  const bid = document.querySelector("#wizard input[name=wb]:checked")?.value;
  const where = document.querySelector("#wizard input[name=wv]:checked").value;
  const proj = document.querySelector("#wizard input[name=wp]:checked").value === "yes";
  await saveSome({ first_run_done: true, ...(bid ? { bible: bid } : {}) });
  if (bid) { $("bibleSelect").value = bid; await loadBible(bid); }
  if (proj) api("/api/projector", {}).then((r) => toast(r.message || "Projector window opened."));
  const allow = where === "other";
  if (allow !== !!settings.allow_other_computers) {
    switchTab("settings"); settingsSection("vmix");
    $("vmixWhere").value = allow ? "other" : "same";
    $("vmixWhere").onchange({ target: $("vmixWhere") });
  } else if (allow) { switchTab("settings"); settingsSection("vmix"); }
  else toast("All set. Type John 3:16 and press Enter.");
  cmd.focus();
};
$("wizAgain").onclick = openWizard;
// click = Preview first (safe for live streams) or straight on screen (version 1 behaviour)
$("clickTo").onchange = async () => {
  await saveSome({ click_to: $("clickTo").value });
  if ($("clickTo").value === "live") { pending = null; postPreview(); renderPreviewInfo(); }
  document.body.classList.toggle("no-preview", $("clickTo").value === "live");
  toast($("clickTo").value === "live" ? "One click now puts things on screen straight away." : "Click = Preview, double-click = on screen.");
};

ready.then(async () => {
  loadVersion();
  $("clickTo").value = settings.click_to === "live" ? "live" : "preview";
  document.body.classList.toggle("no-preview", settings.click_to === "live");
  if (!settings.first_run_done) openWizard();
  if (settings.auto_update_check !== false) {
    const last = store.get("updChecked", 0);
    if (Date.now() - last > 20 * 3600 * 1000) {
      store.set("updChecked", Date.now());
      const info = await api("/api/update/check").catch(() => null);
      if (info && info.ok && info.newer) showUpdate(info);
    }
  }
});
