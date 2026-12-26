// Church Presenter shared library: backgrounds (gradients, photos, moving), templates and lettering.
// Used by the control screen (previews) and the output screens (projector / vMix), so both look the same.
"use strict";
// This file and output.html must also run inside OLD vMix / OBS versions (vMix 20-23 = Chromium 62, vMix 24 = 86).
// So here: no "?." or "??", no CSS "inset", no flex "gap".
if (!Element.prototype.replaceChildren) Element.prototype.replaceChildren = function (...nodes) {
  while (this.lastChild) this.removeChild(this.lastChild);
  this.append(...nodes);
};
const CP = (() => {
  // ---------------------------------------------------------------- gradients (12 standard + 16 deep)
  const G = (name, css, group) => ({ name, css, group });
  const GRADIENTS = {
    "midnight": G("Midnight", "radial-gradient(circle at 80% 20%,rgba(90,140,220,.35) 0%,rgba(90,140,220,0) 45%),linear-gradient(135deg,#050b1d 0%,#0d1f45 55%,#1d3d7a 100%)", "Standard"),
    "royal": G("Royal Purple", "radial-gradient(circle at 25% 20%,rgba(200,140,255,.35) 0%,rgba(200,140,255,0) 45%),linear-gradient(135deg,#12052a 0%,#3b0f63 55%,#6c1f8f 100%)", "Standard"),
    "sunset-worship": G("Sunset Worship", "radial-gradient(circle at 22% 18%,rgba(255,176,90,.6) 0%,rgba(255,176,90,0) 42%),linear-gradient(135deg,#21083f 0%,#4d0f6b 40%,#93205f 72%,#e2642b 100%)", "Standard"),
    "emerald-gold": G("Emerald Gold", "radial-gradient(circle at 78% 22%,rgba(255,214,120,.55) 0%,rgba(255,214,120,0) 38%),radial-gradient(circle at 15% 90%,rgba(40,180,130,.35) 0%,rgba(40,180,130,0) 45%),linear-gradient(135deg,#07261d 0%,#0f4a37 45%,#6f6a25 78%,#c99a35 100%)", "Standard"),
    "ocean": G("Ocean", "radial-gradient(circle at 92% 12%,rgba(255,255,255,.14) 0%,rgba(255,255,255,0) 30%),linear-gradient(135deg,#081f38 0%,#0d4a73 52%,#12a197 100%)", "Standard"),
    "warm-welcome": G("Warm Welcome", "radial-gradient(circle at 50% 42%,rgba(255,255,255,.28) 0%,rgba(255,255,255,0) 45%),radial-gradient(circle at 10% 100%,rgba(255,200,90,.55) 0%,rgba(255,200,90,0) 40%),linear-gradient(120deg,#ff8a3d 0%,#ff5470 46%,#7b2ff7 100%)", "Standard"),
    "crimson": G("Crimson", "radial-gradient(circle at 50% 40%,rgba(255,110,110,.35) 0%,rgba(255,110,110,0) 50%),linear-gradient(135deg,#1e0408 0%,#5c0b17 55%,#9b1b2a 100%)", "Standard"),
    "gold-glory": G("Gold Glory", "radial-gradient(circle at 50% 110%,rgba(255,220,140,.7) 0%,rgba(255,220,140,0) 55%),linear-gradient(180deg,#1a1206 0%,#3d2a0b 60%,#7a5414 100%)", "Standard"),
    "dawn": G("Dawn", "linear-gradient(180deg,#2b3a67 0%,#6b4e71 55%,#c0846a 100%)", "Standard"),
    "teal-glow": G("Teal Glow", "radial-gradient(circle at 30% 70%,rgba(60,230,200,.4) 0%,rgba(60,230,200,0) 50%),linear-gradient(135deg,#031a1c 0%,#08403f 60%,#0e6b63 100%)", "Standard"),
    "rose": G("Rose", "radial-gradient(circle at 70% 30%,rgba(255,190,210,.45) 0%,rgba(255,190,210,0) 45%),linear-gradient(135deg,#3a0f2a 0%,#7d1d4f 55%,#c8507a 100%)", "Standard"),
    "slate": G("Slate", "radial-gradient(circle at 50% 0%,rgba(255,255,255,.18) 0%,rgba(255,255,255,0) 50%),linear-gradient(180deg,#2e3238 0%,#16181b 100%)", "Standard"),
    "violet-night": G("Violet Night", "radial-gradient(ellipse at 12% -5%,#8a3dff 0%,rgba(138,61,255,.38) 26%,rgba(138,61,255,0) 62%),#050208", "Deep"),
    "blue-rise": G("Blue Rise", "linear-gradient(180deg,#000000 0%,#02031a 42%,#0b14b8 100%)", "Deep"),
    "crimson-fall": G("Crimson Fall", "linear-gradient(180deg,#c9070f 0%,#6d040a 42%,#160203 100%)", "Deep"),
    "ember": G("Ember", "linear-gradient(180deg,#0b0503 0%,#2b0d03 42%,#b7420c 84%,#f2a54c 100%)", "Deep"),
    "aurora-mesh": G("Aurora Mesh", "radial-gradient(circle at 20% 30%,rgba(110,50,170,.95) 0%,rgba(110,50,170,0) 42%),radial-gradient(circle at 78% 62%,rgba(205,90,35,.9) 0%,rgba(205,90,35,0) 42%),radial-gradient(circle at 42% 92%,rgba(15,100,130,.95) 0%,rgba(15,100,130,0) 45%),#07070d", "Deep"),
    "wine-teal": G("Wine & Teal", "radial-gradient(ellipse at 0% 0%,#8f0d38 0%,rgba(143,13,56,0) 58%),radial-gradient(ellipse at 100% 45%,#0b5252 0%,rgba(11,82,82,0) 58%),#070707", "Deep"),
    "purple-dots": G("Purple Dots", "radial-gradient(rgba(255,255,255,.10) 1px,rgba(255,255,255,0) 1.6px) 0 0/14px 14px,radial-gradient(ellipse at 30% -10%,#7a1fd6 0%,rgba(122,31,214,.25) 35%,rgba(122,31,214,0) 65%),#040206", "Deep"),
    "light-streak": G("Light Streak", "linear-gradient(115deg,rgba(0,0,0,0) 40%,rgba(255,150,60,.85) 50%,rgba(0,0,0,0) 60%),radial-gradient(ellipse at 55% 45%,rgba(255,110,30,.35) 0%,rgba(255,110,30,0) 50%),#050302", "Deep"),
    "horizon-dawn": G("Horizon Dawn", "radial-gradient(ellipse at 50% 112%,rgba(255,190,110,.85) 0%,rgba(255,190,110,0) 45%),linear-gradient(180deg,#04060e 0%,#161f48 52%,#b45a38 90%,#e9a362 100%)", "Deep"),
    "royal-glory": G("Royal Glory", "radial-gradient(ellipse at 50% 118%,rgba(255,168,70,.62) 0%,rgba(255,168,70,0) 55%),radial-gradient(ellipse at 12% -8%,rgba(150,70,255,.70) 0%,rgba(150,70,255,0) 58%),radial-gradient(ellipse at 95% 10%,rgba(60,90,255,.35) 0%,rgba(60,90,255,0) 45%),linear-gradient(180deg,#05020d 0%,#12062b 55%,#24093f 100%)", "Deep"),
    "emerald-deep": G("Emerald Deep", "radial-gradient(ellipse at 88% 12%,#12a874 0%,rgba(18,168,116,.25) 30%,rgba(18,168,116,0) 60%),#020b07", "Deep"),
    "ocean-deep": G("Ocean Deep", "radial-gradient(ellipse at 50% 125%,#0aa8cc 0%,rgba(10,168,204,.25) 35%,rgba(10,168,204,0) 62%),linear-gradient(180deg,#010810 0%,#04203b 100%)", "Deep"),
    "nebula-red": G("Nebula Red", "radial-gradient(circle at 32% 42%,rgba(150,18,34,.95) 0%,rgba(150,18,34,0) 42%),radial-gradient(circle at 70% 66%,rgba(80,8,18,.95) 0%,rgba(80,8,18,0) 48%),radial-gradient(circle at 60% 28%,rgba(255,90,70,.35) 0%,rgba(255,90,70,0) 28%),#050102", "Deep"),
    "gold-leaf": G("Gold Leaf", "radial-gradient(ellipse at 72% 28%,#dca843 0%,rgba(220,168,67,.28) 28%,rgba(220,168,67,0) 60%),#0d0904", "Deep"),
    "rose-night": G("Rose Night", "radial-gradient(ellipse at 100% 100%,#c8195e 0%,rgba(200,25,94,0) 58%),radial-gradient(ellipse at 0% 0%,#43103f 0%,rgba(67,16,63,0) 62%),#070206", "Deep"),
    "silver-smoke": G("Silver Smoke", "radial-gradient(ellipse at 30% 18%,rgba(255,255,255,.18) 0%,rgba(255,255,255,0) 45%),linear-gradient(160deg,#1e1f24 0%,#050506 100%)", "Deep"),
    "echo-pink": G("Echo Pink", "radial-gradient(circle at 50% 50%,rgba(255,255,255,.30) 0%,rgba(255,255,255,0) 45%),linear-gradient(135deg,#d91e5b 0%,#ff5a3c 50%,#ffb72e 100%)", "Standard"),
  };
  // names used by version 1 of the app
  const OLD_PRESETS = { warm: "ember", forest: "emerald-deep", sky: "ocean" };

  // ---------------------------------------------------------------- photos (Unsplash licence, no people)
  const PHOTOS = {
    "candle": { name: "Candle", file: "library/candle.jpg", by: "Sixteen Miles Out", url: "https://unsplash.com/photos/lighted-candle-in-dark-room-3CA_-xcpulY", pos: "center 70%" },
    "open-bible": { name: "Open Bible", file: "library/open-bible.jpg", by: "Sixteen Miles Out", url: "https://unsplash.com/photos/an-open-book-with-gold-gilded-pages-on-a-wooden-surface-wbDetieEDq0" },
    "golden-lights": { name: "Golden lights", file: "library/golden-lights.jpg", by: "Karine Germain", url: "https://unsplash.com/photos/golden-bokeh-lights-festive-VOoo-QFL7Uo" },
    "clouds": { name: "Clouds & light", file: "library/clouds.jpg", by: "Daniel Páscoa", url: "https://unsplash.com/photos/bright-light-through-blue-clouds-tjiPN3e45WE" },
    "microphone": { name: "Microphone", file: "library/microphone.jpg", by: "Matthias Wagner", url: "https://unsplash.com/photos/black-and-gray-microphone-on-black-stand-QrqeusbpFMM" },
    "church-light": { name: "Church light", file: "library/church-light.jpg", by: "Chad Greiter", url: "https://unsplash.com/photos/sunlight-beams-inside-ornate-cathedral--0gBnnMdQPw" },
    "stage-beams": { name: "Stage beams", file: "library/stage-beams.jpg", by: "Scarlett Alt", url: "https://unsplash.com/photos/teal-and-purple-nightclub-spotlights-QOajY0MNp8Y" },
    "light-haze": { name: "Light through haze", file: "library/light-haze.jpg", by: "Liana S", url: "https://unsplash.com/photos/stage-lights-shining-through-smoke-on-a-dark-background-Z4dBIqRR9j0" },
  };

  // ---------------------------------------------------------------- moving backgrounds (made by the app)
  const MOTIONS = {
    "aurora": { name: "Flowing Aurora", desc: "colours flow slowly" },
    "rise": { name: "Rising Light", desc: "sparks float upward" },
    "rays": { name: "Glory Rays", desc: "light rays turn slowly" },
    "bokeh": { name: "Drifting Lights", desc: "soft lights drift" },
    "horizon": { name: "Breathing Horizon", desc: "warm glow pulses" },
    "sky": { name: "Moving Sky", desc: "slow zoom on clouds" },
  };

  const isVideo = (n) => /\.(mp4|webm|m4v|mov|ogv)$/i.test(n || "");
  const fileUrl = (n) => "/backgrounds/" + encodeURIComponent(n);

  // spec: "none" | "color:#000" | "gradient:id" | "photo:id" | "motion:id" | "file:name" | "css:<css>"
  function parse(spec) {
    if (!spec || spec === "none") return { type: "none" };
    const i = spec.indexOf(":");
    return { type: spec.slice(0, i), value: spec.slice(i + 1) };
  }
  function label(spec) {
    const p = parse(spec);
    if (p.type === "none") return "See-through (no background)";
    if (p.type === "color") return "Plain colour";
    if (p.type === "gradient") return "Gradient · " + ((GRADIENTS[p.value] || {}).name || p.value);
    if (p.type === "photo") return "Photo · " + ((PHOTOS[p.value.split(";")[0]] || {}).name || p.value);
    if (p.type === "motion") return "Moving · " + ((MOTIONS[p.value] || {}).name || p.value);
    if (p.type === "file") return (isVideo(p.value) ? "Your video · " : "Your picture · ") + p.value.replace(/\.[^.]+$/, "");
    return "Custom";
  }
  // cheap CSS preview of a spec (for small swatches)
  function swatchCss(spec) {
    const p = parse(spec);
    if (p.type === "color") return p.value;
    if (p.type === "gradient") return (GRADIENTS[p.value] || {}).css || "#000";
    if (p.type === "css") return p.value;
    if (p.type === "photo") { const ph = PHOTOS[p.value.split(";")[0]]; return ph ? `#000 url("/web/${ph.file}") center/cover` : "#000"; }
    if (p.type === "file" && !isVideo(p.value)) return `#000 url("${fileUrl(p.value)}") center/cover`;
    if (p.type === "motion") return { aurora: GRADIENTS["sunset-worship"].css, rise: GRADIENTS["midnight"].css, rays: GRADIENTS["gold-glory"].css,
      bokeh: GRADIENTS["crimson"].css, horizon: GRADIENTS["horizon-dawn"].css, sky: `#000 url("/web/${PHOTOS.clouds.file}") center/cover` }[p.value] || "#000";
    return "#000";
  }

  const el = (tag, cls, style) => { const e = document.createElement(tag); if (cls) e.className = cls; if (style) e.style.cssText = style; return e; };

  // Fill `box` with the background. opts: {dim: 0..1, still: true for previews (no video play)}
  function applyBackground(box, spec, opts = {}) {
    const p = parse(spec);
    box.className = "bgx";
    box.replaceChildren();
    box.style.background = "";
    if (p.type === "none") { box.style.background = "transparent"; return; }
    if (p.type === "color") box.style.background = p.value;
    else if (p.type === "gradient") box.style.background = (GRADIENTS[p.value] || {}).css || "#000";
    else if (p.type === "css") box.style.background = p.value;
    else if (p.type === "photo") {
      const [id, ...mods] = p.value.split(";");
      const ph = PHOTOS[id];
      const d = el("div", "bg-photo"); d.style.backgroundImage = `url("/web/${ph ? ph.file : ""}")`;
      if (ph && ph.pos) d.style.backgroundPosition = ph.pos;
      box.append(d);
      if (mods.includes("gold")) box.append(el("div", "", "position:absolute;top:0;right:0;bottom:0;left:0;background:linear-gradient(135deg,#2a1400 0%,#d79a2b 100%);mix-blend-mode:color"),
        el("div", "", "position:absolute;top:0;right:0;bottom:0;left:0;background:radial-gradient(ellipse at 50% 105%,rgba(255,170,60,.50) 0%,rgba(0,0,0,0) 55%)"));
    } else if (p.type === "motion") {
      box.classList.add("m-" + p.value);
      if (p.value === "rise") for (let i = 0; i < 26; i++) {
        const s = 3 + (i * 7) % 6;
        box.append(el("span", "dot", `left:${(i * 37 + 11) % 100}%;width:${s * 0.08}vmin;height:${s * 0.08}vmin;min-width:3px;min-height:3px;animation-duration:${7 + (i * 5) % 7}s;animation-delay:${-((i * 13) % 12)}s`));
      }
      if (p.value === "rays") box.append(el("div", "rays"), el("div", "glow"));
      if (p.value === "bokeh") {
        const cols = ["rgba(255,190,90,.55)", "rgba(255,120,150,.45)", "rgba(255,220,150,.5)", "rgba(200,90,140,.45)"];
        for (let i = 0; i < 14; i++) {
          const s = 5 + (i * 23) % 12;
          box.append(el("span", "bk", `left:${(i * 29 + 5) % 92}%;top:${(i * 41 + 7) % 85}%;width:${s}vmin;height:${s}vmin;background:${cols[i % 4]};animation-duration:${9 + (i * 3) % 9}s;animation-delay:${-i}s`));
        }
      }
      if (p.value === "horizon") box.append(el("div", "hz"));
      if (p.value === "sky") { const d = el("div", "bg-photo"); d.style.backgroundImage = `url("/web/${PHOTOS.clouds.file}")`; box.append(d); }
      if (opts.still) box.classList.add("paused");
    } else if (p.type === "file") {
      if (isVideo(p.value)) {
        const v = document.createElement("video");
        v.muted = true; v.loop = true; v.playsInline = true; v.preload = "auto";
        const still = opts.still || opts.stillVideo;
        v.src = fileUrl(p.value) + (still ? "#t=1" : "");
        if (!still) { v.autoplay = true; v.play().catch(() => {}); }
        box.append(v);
      } else { const d = el("div", "bg-photo"); d.style.backgroundImage = `url("${fileUrl(p.value)}")`; box.append(d); }
    }
    if (opts.dim) box.append(el("div", "bg-dim", `opacity:${opts.dim}`));
  }

  // ---------------------------------------------------------------- templates
  // layout: bold | classic | fresh (any template can use these) + special: gold | echo | deep
  const T = (o) => o;
  const TEMPLATES = [
    T({ id: "prayer", name: "Opening Prayer", kind: "prayer", layout: "bold", valign: "top", top: "OPENING", main: "PRAYER", sub: "Let us bow our heads",
        bg: "photo:candle", shade: "radial-gradient(ellipse at 50% 85%,rgba(0,0,0,0) 0%,rgba(0,0,0,.35) 60%)" }),
    T({ id: "worship-a", name: "Praise & Worship · A Gold Glory", kind: "worship", layout: "gold", top: "PRAISE", main: "& Worship", sub: "COME, LET US SING TO THE LORD",
        bg: "photo:light-haze;gold" }),
    T({ id: "worship-b", name: "Praise & Worship · B Stage Light", kind: "worship", layout: "fresh", top: "LIFT YOUR VOICE", main: "PRAISE &\nWORSHIP", sub: "",
        bg: "photo:stage-beams", shade: "linear-gradient(0deg,rgba(4,6,22,.92) 0%,rgba(4,6,22,.55) 38%,rgba(4,6,22,0) 70%)", accent: "#3ff0c8", accent2: "#a45bff" }),
    T({ id: "worship-c", name: "Praise & Worship · C Echo", kind: "worship", layout: "echo", top: "Praise", main: "& WORSHIP", echo: "WORSHIP", sub: "",
        bg: "gradient:echo-pink" }),
    T({ id: "worship-d", name: "Praise & Worship · D Deep Glory", kind: "worship", layout: "deep", top: "Praise", main: "& WORSHIP", sub: "COME, LET US SING TO THE LORD",
        bg: "gradient:royal-glory" }),
    T({ id: "bible", name: "Bible Reading", kind: "bible", layout: "classic", align: "left", top: "Bible", main: "READING", sub: "John 3:16–18 · KJV", kicker: "THE WORD OF GOD",
        bg: "photo:open-bible", shade: "linear-gradient(90deg,rgba(14,10,6,.94) 0%,rgba(14,10,6,.74) 40%,rgba(14,10,6,.08) 78%)", accent: "#e6c98a" }),
    T({ id: "announcements", name: "Announcements", kind: "announcement", layout: "fresh", top: "THIS WEEK", main: "ANNOUNCEMENTS", sub: "Stay connected with church life",
        bg: "gradient:ocean", accent: "#ff6b4a" }),
    T({ id: "offering", name: "Tithes & Offering", kind: "offering", layout: "classic", top: "Tithes &", main: "OFFERING", sub: "“God loves a cheerful giver.” — 2 Cor 9:7",
        bg: "gradient:emerald-gold", accent: "#f3d58b" }),
    T({ id: "sermon", name: "Sermon", kind: "sermon", layout: "bold", align: "right", top: "TODAY’S MESSAGE", main: "SERMON", sub: "Walking by Faith", sub2: "[PASTOR’S NAME]",
        bg: "photo:microphone", shade: "linear-gradient(270deg,rgba(10,8,32,.88) 0%,rgba(10,8,32,.45) 50%,rgba(10,8,32,0) 78%)", accent: "#c2b6ff" }),
    T({ id: "welcome", name: "Welcome", kind: "welcome", layout: "classic", top: "Welcome", main: "TO CHURCH", sub: "We’re so glad you’re here",
        bg: "gradient:warm-welcome", accent: "#ffffff", mainSmall: true }),
    T({ id: "countdown", name: "Countdown", kind: "countdown", layout: "bold", top: "SERVICE STARTS IN", main: "05:00", sub: "Find a seat · Silence your phone",
        bg: "photo:clouds", shade: "linear-gradient(0deg,rgba(6,20,40,.55) 0%,rgba(6,20,40,.25) 100%)", accent: "#ffffff" }),
  ];
  const templateById = (id) => TEMPLATES.find((t) => t.id === id);

  const LETTERING = {
    own: "Template’s own", default: "Default (big & bold)", bold: "Bold", clean: "Clean (sans-serif)",
    elegant: "Elegant (serif)", script: "Script", handwriting: "Handwriting",
  };
  const STYLES = { bold: "Bold", classic: "Classic", fresh: "Fresh" };

  // fit a font size so the longest line fits the width
  function fitSize(text, base, width, factor) {
    const longest = Math.max(...String(text).split("\n").map((l) => l.length), 1);
    return Math.min(base, (width * 0.9) / (longest * factor));
  }

  // Render the words of a template into `box` (positioned over the background). opts: {layout, lettering, words, width}
  function renderTemplate(box, tpl, opts = {}) {
    const W = opts.width || box.clientWidth || 1920;
    const s = W / 1920;
    const w = { top: tpl.top, main: tpl.main, sub: tpl.sub, sub2: tpl.sub2, ...(opts.words || {}) };
    let layout = opts.layout || tpl.layout;
    const lettering = opts.lettering || "own";
    box.replaceChildren();
    const align = layout === "fresh" ? "left" : (tpl.align || "center");
    box.style.cssText = `position:absolute;top:0;right:0;bottom:0;left:0;display:flex;flex-direction:column;box-sizing:border-box;padding:${90 * s}px ${130 * s}px;` +
      `justify-content:${layout === "fresh" ? "flex-end" : tpl.valign === "top" ? "flex-start" : "center"};` +
      `align-items:${align === "left" ? "flex-start" : align === "right" ? "flex-end" : "center"};text-align:${align};color:#fff`;
    const accent = tpl.accent || "#f2dfb4";
    const add = (txt, css) => { if (!txt) return null; const e = el("span", "", css); e.textContent = txt; e.style.whiteSpace = "pre-line"; e.style.position = "relative"; box.append(e); return e; };
    const goldText = "background:linear-gradient(180deg,#fff7dc 0%,#f6c766 48%,#b8721c 100%);-webkit-background-clip:text;background-clip:text;color:transparent;";
    const shadow = "text-shadow:0 " + 6 * s + "px " + 24 * s + "px rgba(0,0,0,.6);";

    if (lettering !== "own") layout = "plain";
    if (layout === "bold") {
      add(w.top, `font-family:Cinzel,serif;font-weight:600;font-size:${70 * s}px;letter-spacing:.5em;margin-right:${align === "center" ? "-.5em" : 0};color:${accent}`);
      add(w.main, `font-family:Anton,Impact,sans-serif;font-size:${fitSize(w.main, 360, 1700, 0.46) * s}px;line-height:.92;letter-spacing:.02em;${shadow}`);
      add(w.sub, `font-family:'Playfair Display',Georgia,serif;font-style:italic;font-weight:600;font-size:${fitSize(w.sub, 86, 1700, 0.5) * s}px;margin-top:${14 * s}px;color:#f3ecff`);
      add(w.sub2, `font-family:Montserrat,sans-serif;font-weight:500;font-size:${44 * s}px;margin-top:${10 * s}px;color:#d9d3ee`);
    } else if (layout === "classic") {
      if (tpl.kicker) add(tpl.kicker, `font-family:Montserrat,sans-serif;font-weight:600;font-size:${38 * s}px;letter-spacing:.38em;color:${accent}`);
      add(w.top, `font-family:'Great Vibes',cursive;font-size:${(tpl.mainSmall ? 380 : 240) * s}px;line-height:.9;color:${tpl.mainSmall ? "#fff" : accent};text-shadow:0 0 ${30 * s}px rgba(0,0,0,.25)`);
      add(w.main, `font-family:${tpl.mainSmall ? "Cinzel,serif;font-weight:600" : "'Playfair Display',Georgia,serif;font-weight:700"};font-size:${fitSize(w.main, tpl.mainSmall ? 84 : 210, 1600, 0.62) * s}px;letter-spacing:${tpl.mainSmall ? ".5em" : ".08em"};line-height:1.05;margin-right:${align === "center" ? (tpl.mainSmall ? "-.5em" : "-.08em") : 0}`);
      const line = el("span", "", `width:${190 * s}px;height:${5 * s}px;background:${accent};margin:${34 * s}px 0;opacity:.9`); if (!tpl.mainSmall && tpl.kicker == null) box.append(line);
      if (tpl.kicker && w.sub) { add(w.sub, `margin-top:${40 * s}px;font-family:Montserrat,sans-serif;font-weight:600;font-size:${44 * s}px;color:#1b140b;background:${accent};border-radius:${60 * s}px;padding:${14 * s}px ${40 * s}px`); }
      else add(w.sub, `font-family:'Cormorant Garamond',serif;font-style:italic;font-weight:500;font-size:${fitSize(w.sub, 66, 1600, 0.45) * s}px;margin-top:${tpl.mainSmall ? 30 * s : 0}px;color:#f7ead0`);
    } else if (layout === "fresh") {
      const tag = add(w.top, `font-family:Montserrat,sans-serif;font-weight:800;font-size:${40 * s}px;letter-spacing:.22em;color:${tpl.accent2 ? tpl.accent : "#fff"};${tpl.accent2 ? "" : `background:${tpl.accent || "#ff6b4a"};border-radius:${12 * s}px;padding:${16 * s}px ${28 * s}px;`}`);
      if (tag) tag.style.alignSelf = "flex-start";
      add(w.main, `font-family:Montserrat,sans-serif;font-weight:900;font-size:${fitSize(w.main, 230, 1660, 0.66) * s}px;line-height:.95;letter-spacing:-.01em;margin-top:${26 * s}px`);
      const bar = el("span", "", `width:${tpl.accent2 ? 520 * s : 150 * s}px;height:${16 * s}px;border-radius:${8 * s}px;margin-top:${36 * s}px;background:${tpl.accent2 ? `linear-gradient(90deg,${tpl.accent},${tpl.accent2})` : (tpl.accent || "#ff6b4a")}`);
      box.append(bar);
      add(w.sub, `font-family:Montserrat,sans-serif;font-weight:500;font-size:${52 * s}px;margin-top:${22 * s}px;color:#e6eef2`);
    } else if (layout === "gold") {
      add(w.top, `font-family:Anton,Impact,sans-serif;font-size:${fitSize(w.top, 560, 1700, 0.44) * s}px;line-height:.9;letter-spacing:.03em;${goldText}filter:drop-shadow(0 ${8 * s}px ${24 * s}px rgba(0,0,0,.65))`);
      const sc = add(w.main, `font-family:'Great Vibes',cursive;font-size:${300 * s}px;line-height:.8;margin-top:${-170 * s}px;transform:rotate(-5deg);text-shadow:0 0 ${60 * s}px rgba(255,200,120,.75),0 ${10 * s}px ${36 * s}px rgba(0,0,0,.6)`);
      add(w.sub, `font-family:Montserrat,sans-serif;font-weight:600;font-size:${44 * s}px;letter-spacing:.5em;margin:${90 * s}px -.5em 0 0;color:#f6d79a`);
    } else if (layout === "echo") {
      const echo = el("span", "", `position:absolute;left:0;right:0;top:${20 * s}px;display:flex;flex-direction:column;align-items:center;font-family:Anton,Impact,sans-serif;font-size:${400 * s}px;line-height:.98;letter-spacing:.06em;color:transparent;-webkit-text-stroke:${5 * s}px rgba(255,255,255,.42)`);
      for (let i = 0; i < 3; i++) { const r = el("span"); r.textContent = tpl.echo || w.main; echo.append(r); }
      box.append(echo);
      add(w.top, `font-family:'Great Vibes',cursive;font-size:${480 * s}px;line-height:.85;text-shadow:0 ${20 * s}px ${70 * s}px rgba(120,10,40,.5)`);
      add(w.main, `font-family:Montserrat,sans-serif;font-weight:900;font-size:${96 * s}px;letter-spacing:.5em;margin:${16 * s}px -.5em 0 0`);
    } else if (layout === "deep") {
      add(w.top, `font-family:'Great Vibes',cursive;font-size:${450 * s}px;line-height:.82;text-shadow:0 0 ${90 * s}px rgba(190,140,255,.75),0 ${16 * s}px ${50 * s}px rgba(0,0,0,.6)`);
      add(w.main, `font-family:Anton,Impact,sans-serif;font-size:${fitSize(w.main, 280, 1600, 0.5) * s}px;line-height:1;letter-spacing:.1em;margin-right:-.1em;${goldText}filter:drop-shadow(0 ${16 * s}px ${48 * s}px rgba(0,0,0,.6))`);
      box.append(el("span", "", `width:${240 * s}px;height:${5 * s}px;background:linear-gradient(90deg,rgba(244,196,99,0),#f4c463,rgba(244,196,99,0));margin:${58 * s}px 0 ${40 * s}px`));
      add(w.sub, `font-family:Montserrat,sans-serif;font-weight:600;font-size:${44 * s}px;letter-spacing:.5em;margin-right:-.5em;color:#e9dcff`);
    } else { // plain lettering choices
      const fam = { default: "'Segoe UI',Arial,sans-serif;font-weight:700", bold: "Anton,Impact,sans-serif", clean: "Montserrat,sans-serif;font-weight:800",
        elegant: "'Playfair Display',Georgia,serif;font-style:italic;font-weight:600", script: "'Great Vibes',cursive", handwriting: "Caveat,'Comic Sans MS',cursive;font-weight:700" }[lettering] || "'Segoe UI',sans-serif;font-weight:700";
      const factor = { default: 0.55, bold: 0.46, clean: 0.66, elegant: 0.5, script: 0.4, handwriting: 0.45 }[lettering] || 0.55;
      const title = [w.top, w.main].filter(Boolean).join(lettering === "script" || lettering === "handwriting" ? " " : "\n").replace(/\n+/g, "\n");
      add(title, `font-family:${fam};font-size:${fitSize(title, lettering === "script" ? 260 : 200, 1700, factor) * s}px;line-height:1.05;${shadow}`);
      add(w.sub, `font-family:'Segoe UI',Arial,sans-serif;font-size:${54 * s}px;margin-top:${24 * s}px;opacity:.92;${shadow}`);
    }
  }

  // ---------------------------------------------------------------- free graphics sources (links only; churches download for their own use)
  const MORE_SOURCES = [
    { name: "Church Motion Graphics", url: "https://www.churchmotiongraphics.com/free-worship-media/", what: "5,000 still worship backgrounds, announcement titles, motion sample pack", terms: "Free for your church’s services and live stream. Do not share the files onward." },
    { name: "ChurchCreate — Weekly Drop", url: "https://churchcreate.com/graphics", what: "New free designs every week: series art, announcement slides, scripture cards", terms: "Free for your church’s own ministry use (free account)." },
    { name: "ChurchRaise", url: "https://churchraise.ai/free-resources", what: "30+ still and moving service backgrounds, short scripture clips", terms: "Free for church use; no credit needed." },
    { name: "Church Visuals", url: "https://churchvisuals.com/article/free-sermon-graphics-3-complete-series-media-collections-you-can-download-today/", what: "Three complete sermon series kits: title motions, worship backgrounds, countdowns", terms: "Free with an account — read their terms on the site." },
    { name: "Hillsong worship motion loops", url: "https://www.churchmotiongraphics.com/blog/65-free-hillsong-worship-motion-backgrounds/", what: "65 modern moving backgrounds", terms: "Creative Commons BY-NC-SA 4.0: credit Hillsong, non-commercial use." },
    { name: "Igniter Media", url: "https://www.ignitermedia.com/free-worship-backgrounds", what: "10 HD moving backgrounds (email sign-up)", terms: "Check their terms on the site." },
    { name: "Unsplash", url: "https://unsplash.com/s/photos/worship-background?license=free", what: "Free photos — choose ones without people if you prefer", terms: "Unsplash licence: free to use, credit appreciated." },
  ];

  const FONTS = ["Anton", "Bebas Neue", "Cinzel", "Cormorant Garamond", "Great Vibes", "Montserrat", "Playfair Display", "Caveat"];

  // ---------------------------------------------------------------- songs
  function splitSlides(lyrics) {
    const out = [];
    for (const block of lyrics.replace(/\r/g, "").split(/\n\s*\n/)) {
      const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
      if (!lines.length) continue;
      let label = "";
      const m = lines[0].match(/^\[(.+)\]$/) || lines[0].match(/^(verse\s*\d*|chorus|refrain|bridge|pre-?chorus|tag|ending|intro|outro)\s*\d*:?$/i);
      if (m) { label = m[1] || lines[0]; lines.shift(); }
      if (lines.length) out.push({ label, text: lines.join("\n") });
    }
    return out;
  }
  const bookCode = (name) => name.split(/\s+/).filter((w) => !/^(and|of|the|&)$/i.test(w)).map((w) => w[0]).join("").toUpperCase();

  return { splitSlides, bookCode, GRADIENTS, OLD_PRESETS, PHOTOS, MOTIONS, TEMPLATES, LETTERING, STYLES, MORE_SOURCES, FONTS,
    parse, label, swatchCss, applyBackground, renderTemplate, templateById, isVideo, fileUrl };
})();
