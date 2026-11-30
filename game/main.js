// Wires the rules, the drawing, the controls, the sound and the platform together. Fixed time step: TICK_RATE steps per second.
import { create, step, reachedMilestones, interactTarget, markerPos, supportAt, TICK_RATE, STAGES, TOYS_NEEDED, MG_HITS } from "./sim.js";
import { createView } from "./render.js";
import { sessionStarted, milestoneReached, sessionEnded } from "./platform.js";

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const canvas = $("game");
const view = createView(canvas);
addEventListener("resize", () => view.resize());

/* ---------- sound (made in code, no files) ---------- */
let AC = null, master = null, muted = false;
function audioOn() {
  if (!AC) {
    try { AC = new (window.AudioContext || window.webkitAudioContext)(); master = AC.createGain(); master.gain.value = 0.55; master.connect(AC.destination); }
    catch { AC = null; }
  }
  if (AC && AC.state === "suspended") AC.resume();
}
function tone({ type = "sine", f0 = 440, f1 = f0, dur = 0.15, vol = 0.3, delay = 0, bp = 0 }) {
  if (!AC || muted) return;
  const t = AC.currentTime + delay, o = AC.createOscillator(), g = AC.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  if (bp) { const f = AC.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = bp; f.Q.value = 1.6; o.connect(f); f.connect(g); } else o.connect(g);
  g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}
function noiseBurst(dur, vol) {
  if (!AC || muted) return;
  const len = Math.floor(AC.sampleRate * dur), buf = AC.createBuffer(1, len, AC.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const s = AC.createBufferSource(), g = AC.createGain(), lp = AC.createBiquadFilter();
  s.buffer = buf; g.gain.value = vol; lp.type = "lowpass"; lp.frequency.value = 500;
  s.connect(lp); lp.connect(g); g.connect(master); s.start();
}
const SFX = {
  pip() { for (let i = 0; i < 2; i++) { const b = 390 + Math.random() * 170; tone({ type: "triangle", f0: b, f1: b * (1.2 + Math.random() * .35), dur: .13, vol: .2, delay: i * .17, bp: 1400 }); tone({ f0: b, f1: b * 1.3, dur: .12, vol: .1, delay: i * .17 }); } },
  mom() { for (let i = 0; i < 3; i++) { const b = 210 + Math.random() * 70; tone({ type: "triangle", f0: b, f1: b * 1.12, dur: .12, vol: .14, delay: i * .14, bp: 800 }); } },
  cat() { tone({ type: "sawtooth", f0: 540, f1: 840, dur: .17, vol: .09, bp: 1300 }); tone({ type: "sawtooth", f0: 840, f1: 470, dur: .32, vol: .09, delay: .16, bp: 1100 }); },
  pick() { [660, 880, 1320].forEach((f, i) => tone({ f0: f, f1: f * 1.02, dur: .16, vol: .16, delay: i * .06 })); },
  plop() { tone({ f0: 170, f1: 50, dur: .3, vol: .5 }); noiseBurst(.14, .25); },
  hit() { tone({ type: "square", f0: 520, f1: 800, dur: .1, vol: .07 }); },
  miss() { tone({ type: "square", f0: 230, f1: 140, dur: .2, vol: .07 }); },
  fanfare() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone({ type: "triangle", f0: f, f1: f, dur: .3, vol: .17, delay: i * .11 })); },
  nom() { tone({ type: "triangle", f0: 300, f1: 260, dur: .08, vol: .12 }); tone({ type: "triangle", f0: 320, f1: 270, dur: .08, vol: .12, delay: .14 }); },
  step() { tone({ f0: 120, f1: 70, dur: .06, vol: .06 }); },
};
function toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.55; $("muteBtn").textContent = muted ? "Sound off" : "Sound on"; }

/* ---------- HUD ---------- */
const SKILLS = [["crawl", "Crawl"], ["stand", "Stand"], ["walk", "Walk"], ["words", "Words"], ["climb", "Climb"]];
function renderSkills(s, pop) {
  $("skills").innerHTML = SKILLS.map(([k, label]) => {
    const on = k === "crawl" || s[k] === true, later = k === "words" || k === "climb";
    return `<span class="pill${on ? " on" : ""}${later ? " later" : ""}${pop === k ? " pop" : ""}" data-k="${k}"><i></i>${label}</span>`;
  }).join("");
  if (pop) setTimeout(() => document.querySelector(`.pill[data-k="${pop}"]`)?.classList.remove("pop"), 450);
}
function renderGoal(s) {
  const st = STAGES[Math.min(s.stage, STAGES.length - 1)];
  $("chapter").textContent = st.chapter; $("goalTitle").textContent = st.title; $("goalText").textContent = st.text;
  $("goalProg").textContent = s.stage === 0 ? `Toys found ${Math.min(s.toys, TOYS_NEEDED)} / ${TOYS_NEEDED}` : "";
  $("curNum").textContent = s.curiosity;
  $("curFill").style.width = Math.min(100, s.curiosity % 100 || (s.curiosity ? 100 : 0)) + "%";
}
let toastT = null;
function toast(msg) { const t = $("toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 2400); }
const bubbles = [];
function say(who, text) {
  const old = bubbles.find((b) => b.who === who);
  if (old) { old.el.remove(); bubbles.splice(bubbles.indexOf(old), 1); }
  const el = document.createElement("div"); el.className = "bubble " + who; el.textContent = text; document.body.appendChild(el);
  bubbles.push({ who, el, until: performance.now() + (who === "mom" ? 2900 : 1500) });
  SFX[who]?.();
}
function updateBubbles() {
  const now = performance.now(), w = innerWidth, h = innerHeight;
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i];
    if (now > b.until) { b.el.remove(); bubbles.splice(i, 1); continue; }
    const sp = view.screenPos(b.who, state);
    b.el.hidden = !sp;
    if (sp) { b.el.style.left = clamp(sp.x * w, 70, w - 70) + "px"; b.el.style.top = clamp(sp.y * h, 60, h - 20) + "px"; }
  }
}
function handleEvent(e) {
  if (e.k === "say") { if (e.delay) setTimeout(() => say(e.who, e.text), e.delay * 1000 / TICK_RATE); else say(e.who, e.text); }
  else if (e.k === "sfx") SFX[e.id]?.();
  else if (e.k === "toast") toast(e.text);
  else if (e.k === "burst") view.burst(e);
  else if (e.k === "skill") renderSkills(state, e.id);
  else if (e.k === "mgmiss") { const tr = $("mgTrack"); tr.classList.remove("shake"); void tr.offsetWidth; tr.classList.add("shake"); }
  else if (e.k === "finish") showEnd();
}

/* ---------- controls ---------- */
const keys = new Set();
const joy = { f: 0, r: 0, id: null };
const cam = { yaw: 0.25, pitch: 0.3 };
let queued = { grab: false, stand: false, babble: false }, slowToggle = false;
const isTouch = matchMedia("(pointer: coarse)").matches;

addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if ([" ", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) e.preventDefault();
  if (!$("start").hidden) { if (k === "enter" || k === " ") begin(); return; }
  if (!$("end").hidden) { if (k === "enter") restart(); return; }
  keys.add(k);
  if (e.repeat) return;
  if (k === "e") queued.grab = true;
  if (k === " ") queued.stand = true;
  if (k === "b") queued.babble = true;
  if (k === "m") toggleMute();
});
addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
addEventListener("blur", () => keys.clear());

let drag = null;
canvas.addEventListener("pointerdown", (e) => { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); canvas.focus(); });
canvas.addEventListener("pointermove", (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  cam.yaw -= (e.clientX - drag.x) * 0.006; cam.pitch = clamp(cam.pitch + (e.clientY - drag.y) * 0.004, 0.02, 0.95);
  drag.x = e.clientX; drag.y = e.clientY;
});
const endDrag = (e) => { if (drag && drag.id === e.pointerId) drag = null; };
canvas.addEventListener("pointerup", endDrag); canvas.addEventListener("pointercancel", endDrag);

if (isTouch) {
  document.body.classList.add("touch"); $("touch").hidden = false;
  const jEl = $("joy"), knob = $("knob");
  const setJoy = (e) => {
    const r = jEl.getBoundingClientRect(); let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const L = Math.hypot(dx, dy), max = r.width / 2 - 8; if (L > max) { dx *= max / L; dy *= max / L; }
    knob.style.transform = `translate(${dx}px,${dy}px)`; joy.r = dx / max; joy.f = -dy / max;
  };
  jEl.addEventListener("pointerdown", (e) => { joy.id = e.pointerId; jEl.setPointerCapture(e.pointerId); setJoy(e); });
  jEl.addEventListener("pointermove", (e) => { if (joy.id === e.pointerId) setJoy(e); });
  const jEnd = (e) => { if (joy.id === e.pointerId) { joy.id = null; joy.f = joy.r = 0; knob.style.transform = ""; } };
  jEl.addEventListener("pointerup", jEnd); jEl.addEventListener("pointercancel", jEnd);
  $("tGrab").addEventListener("click", () => { queued.grab = true; });
  $("tStand").addEventListener("click", () => { queued.stand = true; });
  $("tBabble").addEventListener("click", () => { queued.babble = true; });
  $("tSlow").addEventListener("click", () => { slowToggle = !slowToggle; });
  $("keyList").innerHTML = "<kbd>Left stick</kbd><span>Crawl, cruise, toddle</span><kbd>Drag</kbd><span>Look around</span><kbd>Grab</kbd><span>Grab, pull up, play</span><kbd>Stand</kbd><span>Stand up / get down</span><kbd>Stick left / right</kbd><span>Keep balance with nothing to hold</span><kbd>Slow</kbd><span>Careful steps (run, once you can walk)</span>";
}
$("muteBtn").addEventListener("click", () => { audioOn(); toggleMute(); canvas.focus(); });
$("helpBtn").addEventListener("click", () => { paused = true; $("start").hidden = false; $("startBtn").textContent = "Back to playing"; });
$("mgBtn").addEventListener("click", () => { queued.grab = true; });

// One input for the rules: movement and the camera direction as integers, buttons pressed since the last step.
function input() {
  const kf = (keys.has("w") || keys.has("arrowup") ? 1 : 0) - (keys.has("s") || keys.has("arrowdown") ? 1 : 0);
  const kr = (keys.has("d") ? 1 : 0) - (keys.has("a") ? 1 : 0);
  const inp = {
    f: Math.round(clamp(kf + joy.f, -1, 1) * 1000), r: Math.round(clamp(kr + joy.r, -1, 1) * 1000),
    cx: Math.round(-Math.sin(cam.yaw) * 1000), cz: Math.round(-Math.cos(cam.yaw) * 1000),
    slow: keys.has("shift") || slowToggle ? 1 : 0, ...queued,
  };
  queued = { grab: false, stand: false, babble: false };
  return inp;
}

/* ---------- game loop ---------- */
let state, reported, ended, last, acc, paused = true, stepDist = 0;
function newGame() {
  // The seed may come from outside the rules (the URL or the clock); the rules themselves stay deterministic.
  const seed = Number(new URLSearchParams(location.search).get("seed")) || (Date.now() % 2147483647);
  state = create(seed);
  reported = new Set(); ended = false; acc = 0; last = performance.now();
  view.reset(); renderSkills(state); renderGoal(state);
  return seed;
}
function begin() {
  audioOn();
  $("start").hidden = true; canvas.focus();
  if (paused && state.tick === 0) { sessionStarted(state.rand); setTimeout(() => say("mom", "Where's my little explorer?"), 600); }
  paused = false; last = performance.now();
}
function restart() { $("end").hidden = true; newGame(); sessionStarted(state.rand); paused = false; canvas.focus(); }
function showEnd() {
  const m = Math.floor(state.tick / TICK_RATE / 60), sec = Math.floor(state.tick / TICK_RATE) % 60;
  $("sTime").textContent = `${m}:${String(sec).padStart(2, "0")}`;
  $("sPlops").textContent = state.plops; $("sToys").textContent = `${state.toys}/6`; $("sCur").textContent = state.curiosity;
  setTimeout(() => { $("end").hidden = false; }, 900);
}
$("startBtn").addEventListener("click", begin);
$("againBtn").addEventListener("click", restart);

const dt = 1000 / TICK_RATE;
function frame(now) {
  const real = Math.min(now - last, 250); last = now;
  if (!paused && !state.over) {
    acc += real;
    while (acc >= dt) {
      const before = { stage: state.stage };
      step(state, input());
      acc -= dt;
      for (const e of state.events) handleEvent(e);
      if (state.stage !== before.stage || state.events.length) renderGoal(state);
      for (const id of reachedMilestones(state)) if (!reported.has(id)) { reported.add(id); milestoneReached(id, state.tick); }
      if (state.over && !ended) { ended = true; sessionEnded(state.score, state.tick); }
      stepDist += state.p.moving;
      if (stepDist > (state.p.pose === "crawl" ? 220 : 180)) { stepDist = 0; SFX.step(); }
    }
  }
  if (keys.has("arrowleft")) cam.yaw += 1.8 * real / 1000;
  if (keys.has("arrowright")) cam.yaw -= 1.8 * real / 1000;

  const p = state.p, wobbly = p.pose === "stand" && !state.walk && !supportAt(p.x, p.z);
  view.draw(state, real / 1000, { yaw: cam.yaw, pitch: cam.pitch, running: !paused, wobbly });

  // HUD that follows the state
  $("balance").hidden = !wobbly || paused;
  if (wobbly) $("balDot").style.left = (50 + clamp(p.theta / 1000, -1, 1) * 50) + "%";
  const mg = state.mg;
  $("mg").hidden = !mg.active;
  if (mg.active) {
    $("mgHand").style.left = markerPos(mg) / 10 + "%";
    $("mgZone").style.width = mg.zone / 10 + "%";
    [...$("mgPips").children].forEach((el, i) => el.classList.toggle("on", i < mg.hits));
  }
  const t = paused || state.over || mg.active ? null : interactTarget(state);
  const key = isTouch ? "Grab" : "E";
  $("prompt").innerHTML = "";
  if (t) { const k = document.createElement("kbd"); k.textContent = key; $("prompt").append(k, t.label); }
  else if (!paused && p.pose === "sit") $("prompt").textContent = "Plop! Move to crawl again";
  $("tSlow").textContent = state.walk ? (slowToggle ? "Run on" : "Run") : (slowToggle ? "Slow on" : "Slow");
  updateBubbles();
  requestAnimationFrame(frame);
}

newGame();
$("mgPips").innerHTML = "<i></i>".repeat(MG_HITS);
requestAnimationFrame(frame);
