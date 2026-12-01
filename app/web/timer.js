"use strict";
// ---------------------------------------------------------------- Timer: countdown, sermon timer, clock (kept by the app, so the phone sees the same)
let timerState = null, timerOffset = 0, firedFor = 0;
const tnow = () => Date.now() / 1000 + timerOffset;
function tfmt(sec) {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return (h ? h + ":" + String(m).padStart(2, "0") : String(m).padStart(2, "0")) + ":" + String(s).padStart(2, "0");
}
const timer = (action, extra) => api("/api/timer", { action, ...(extra || {}) }).then(applyTimer).catch(() => toast("Could not reach Church Presenter."));
function applyTimer(m) {
  if (!m || !m.timer) return;
  timerState = m.timer; timerOffset = m.now - Date.now() / 1000;
  const cd = timerState.countdown, sm = timerState.sermon, ck = timerState.clock;
  if (document.activeElement !== $("cdMsg")) $("cdMsg").value = cd.message;
  if (document.activeElement !== $("cdSub")) $("cdSub").value = cd.sub;
  $("cdToFirst").checked = !!cd.to_first;
  $("smPlanned").value = String(sm.planned);
  $("smProj").checked = !!sm.show_projector; $("smStream").checked = !!sm.show_stream;
  $("ckProj").checked = !!ck.show_projector; $("ckStream").checked = !!ck.show_stream;
  tick();
}
function tick() {
  const d = new Date(tnow() * 1000);
  const clock = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  $("ckBig").textContent = clock; $("clockSmall").textContent = clock;
  if (!timerState) return;
  const cd = timerState.countdown, sm = timerState.sermon;
  const rem = cd.state === "running" ? cd.ends - tnow() : cd.state === "paused" ? cd.remaining : 0;
  $("cdBig").textContent = cd.state === "stopped" ? "--:--" : tfmt(rem);
  $("cdState").textContent = cd.state === "running" ? (rem <= 0 ? "TIME" : "RUNNING") : cd.state === "paused" ? "PAUSED" : "STOPPED";
  $("cdState").className = "pill" + (cd.state === "running" ? " on" : "");
  $("cdPause").textContent = cd.state === "paused" ? "Resume" : "Pause";
  // at 0:00 go to the first Order of Service item (once), if the countdown is on screen
  if (cd.state === "running" && rem <= 0 && cd.to_first && firedFor !== cd.ends) {
    firedFor = cd.ends;
    const onScreen = cursor && !cursor.cleared && (cursor.kind === "countdown" || (cursor.kind === "plan" && svc.items[cursor.index]?.type === "countdown"));
    if (onScreen) svcGoFirst();
  }
  const el2 = sm.state === "running" ? tnow() - sm.started : sm.elapsed;
  const left = sm.planned * 60 - el2;
  $("smBig").textContent = tfmt(el2);
  $("smBig").className = "big-time" + (sm.state === "stopped" ? " dim" : left < 0 ? " over" : left < 300 ? " warn" : "");
  $("smStart").textContent = sm.state === "paused" ? "Resume" : "Start";
}
setInterval(tick, 250);
hooks.message.push((m) => { if (m.type === "timer") { applyTimer(m); return true; } return false; });

const cdText = () => ({ countdown: { message: $("cdMsg").value, sub: $("cdSub").value, to_first: $("cdToFirst").checked } });
async function cdStart(extra) { await timer("set", cdText()); await timer("countdown_start", extra); }
document.querySelectorAll("#cdCard [data-min]").forEach((b) => b.onclick = () => cdStart({ minutes: +b.dataset.min }));
$("cdUntilGo").onclick = () => { if ($("cdUntil").value) cdStart({ until: $("cdUntil").value }); };
$("cdPause").onclick = () => timer(timerState?.countdown.state === "paused" ? "countdown_resume" : "countdown_pause");
$("cdReset").onclick = () => timer("countdown_reset");
for (const id of ["cdMsg", "cdSub"]) $(id).onchange = () => timer("set", cdText());
$("cdToFirst").onchange = () => timer("set", cdText());
$("cdShow").onclick = async () => {
  if (!timerState || timerState.countdown.state === "stopped") await cdStart({ minutes: 5 });
  live(() => goLive("countdown", "", "", { kind: "countdown" }, "Countdown", { template: { id: "countdown" }, label: "Countdown" }));
};
$("smStart").onclick = () => timer("sermon_start");
$("smPause").onclick = () => timer("sermon_pause");
$("smReset").onclick = () => timer("sermon_reset");
$("smPlanned").onchange = () => timer("set", { sermon: { planned: +$("smPlanned").value } });
$("smProj").onchange = $("smStream").onchange = () => timer("set", { sermon: { show_projector: $("smProj").checked, show_stream: $("smStream").checked } });
$("ckProj").onchange = $("ckStream").onchange = () => timer("set", { clock: { show_projector: $("ckProj").checked, show_stream: $("ckStream").checked } });
api("/api/timer").then(applyTimer).catch(() => {});
tick();
