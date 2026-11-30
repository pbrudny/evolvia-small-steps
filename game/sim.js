// All game rules live here. This file is the contract between the game and the Evolvia platform:
//   create(seed) -> state, step(state, input) -> state, hash(state) -> string, milestones, reachedMilestones(state)
// Rules (see constitution.md): deterministic only. Use the seeded random generator below (next(s)),
// integers for positions and speeds, no Math.random(), no clock, no timers, no network, no DOM.
//
// Game "Small Steps": you are Pip, a toddler in a big living room. Crawl and find toys, pull yourself up on the
// couch (Stand), cruise along furniture to get the TV remote, take your first steps to Mama (Walk), then toddle
// to the garden door.
//
// Units: millimetres on the floor plane (x to the right, z towards the front wall), 30 steps per second.
// Directions are vectors scaled so that length 1000 = 1.

export const TICK_RATE = 30;
export const ROOM = { minX: -8000, maxX: 8000, minZ: -6000, maxZ: 6000, height: 2700 };
export const RADIUS = 200;            // Pip's body on the floor
export const SUPPORT_GAP = 320;       // how close to furniture counts as "holding on"
export const CRAWL_REACH = 300;       // highest thing Pip can grab while crawling (mm above the floor)
export const STAND_REACH = 900;       // ... while standing
export const GRAB_DIST = 720;
export const MOM = { x: 1600, z: -600, r: 320 };
export const DOOR = { x: 7300, z: 3500, half: 900 };
export const COUCH_POINT = { x: -3500, z: -4650 };    // where Pip pulls up on the couch
export const ARMCHAIR_POINT = { x: 1600, z: -4170 };  // where the first-steps walk starts

// Speeds in mm per step.
export const SPEED = { crawl: 32, cruise: 20, cruiseSlow: 12, wobble: 21, wobbleSlow: 13, walk: 45, run: 77, cat: 17, catFlee: 57 };
export const SIT_TICKS = 24;          // how long a plop keeps Pip sitting
export const MG_HITS = 3;             // good grips needed to stand up

function box(name, cx, cz, w, d, o = {}) {
  return { name, minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, low: !!o.low, support: o.support !== false };
}
// Furniture. "low" furniture (the coffee table) can be crawled under but not walked through.
export const COLLIDERS = [
  box("couch", -3500, -5400, 3200, 1000),
  box("armchair", 1500, -4900, 1150, 1000),
  box("coffee table", -3500, -2800, 1400, 700, { low: true }),
  box("side table", -5650, -5500, 500, 500),
  box("bookshelf", 7750, -1500, 500, 2000),
  box("TV stand", -3500, 5750, 1800, 500),
  box("plant", 7350, 5350, 500, 500, { support: false }),
];

export const ITEMS = [
  { id: "duck", kind: "toy", name: "rubber duck", x: -5600, y: 0, z: 2300 },
  { id: "blockA", kind: "toy", name: "A block", x: -4300, y: 0, z: 3700 },
  { id: "ball", kind: "toy", name: "red ball", x: -3500, y: 0, z: -2800 },
  { id: "rings", kind: "toy", name: "stacking rings", x: -6700, y: 0, z: 4600 },
  { id: "blockB", kind: "toy", name: "B block", x: -1300, y: 0, z: 1900 },
  { id: "teddy", kind: "toy", name: "teddy", x: 2800, y: 0, z: -3500 },
  { id: "remote", kind: "remote", name: "TV remote", x: -3150, y: 450, z: -2700 },
  { id: "cookie", kind: "cookie", name: "cookie", x: -3900, y: 450, z: -2900 },
  { id: "book1", kind: "book", name: "picture book", x: 7680, y: 800, z: -2150 },
  { id: "book2", kind: "book", name: "picture book", x: 7680, y: 800, z: -1500 },
  { id: "book3", kind: "book", name: "picture book", x: 7680, y: 800, z: -850 },
];
export const TOYS_NEEDED = 4;

export const STAGES = [
  { chapter: "Chapter 1 · Crawl", title: "Crawl & explore", text: "Crawl around the living room and grab toys. One is hiding under the coffee table." },
  { chapter: "Chapter 2 · Stand", title: "Pull yourself up", text: "Crawl to the big blue couch and grab it to pull yourself up." },
  { chapter: "Chapter 2 · Cruise", title: "Get the remote", text: "Hold on to furniture to stay steady. The remote is on the coffee table, too high to reach from the floor." },
  { chapter: "Chapter 3 · Walk", title: "First steps", text: "Stand by the yellow armchair, then walk to Mama with nothing to hold. Keep the wobble in the middle." },
  { chapter: "Chapter 3 · Toddle", title: "Garden time", text: "You can walk! Toddle to the garden door. Run if you like." },
];

// Goals the platform knows about. Reaching one unlocks "What if…?" suggestions for this version.
// minSeconds: the platform rejects a milestone reached faster than this after the session starts.
// Keep it at about half of the bot's fastest time (the gates check this), so a fast human is never rejected.
export const milestones = [
  { id: "explorer", name: "Find 4 toys", minSeconds: 5 },
  { id: "stand", name: "Learn to stand", minSeconds: 9 },
  { id: "first-steps", name: "Take your first steps", minSeconds: 17 },
  { id: "garden", name: "Reach the garden door", minSeconds: 20 },
];

export function reachedMilestones(s) {
  const ids = [];
  if (s.toys >= TOYS_NEEDED) ids.push("explorer");
  if (s.stand) ids.push("stand");
  if (s.walk) ids.push("first-steps");
  if (s.done) ids.push("garden");
  return ids;
}

// Seeded random generator (mulberry32). Its whole state is s.rand, so a state copy replays exactly.
export function next(s) {
  s.rand = (s.rand + 0x6d2b79f5) >>> 0;
  let t = s.rand;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const randInt = (s, lo, hi) => lo + Math.floor(next(s) * (hi - lo + 1));
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const isqrt = (v) => Math.round(Math.sqrt(v));
const tr = Math.trunc;
const dist2 = (ax, az, bx, bz) => (ax - bx) * (ax - bx) + (az - bz) * (az - bz);

export function create(seed = 1) {
  return {
    tick: 0, rand: seed >>> 0, over: false, done: false, score: 0,
    stage: 0, stand: false, walk: false, pending: null,
    p: { x: -5000, z: 3300, pose: "crawl", theta: 0, noise: 0, noiseTarget: 0, noiseT: 0, sitT: 0, fx: 0, fz: -1000, moving: 0, holding: null },
    items: ITEMS.map((i) => ({ ...i, taken: false })),
    cat: { x: 4500, z: 3500, tx: 4500, tz: 3500, wait: 30, flee: 0, cool: 0, fx: 0, fz: 1000, moving: 0 },
    mg: { active: false, t: 0, hits: 0, zone: 260, period: 60 },
    toys: 0, extras: 0, curiosity: 0, plops: 0, momNag: 120, crawlNag: 0,
    events: [],
  };
}

/* ---------- geometry ---------- */
export function distToBox2(x, z, c) {
  const dx = Math.max(c.minX - x, 0, x - c.maxX), dz = Math.max(c.minZ - z, 0, z - c.maxZ);
  return dx * dx + dz * dz;
}
export function supportAt(x, z) {
  const r = RADIUS + SUPPORT_GAP;
  for (const c of COLLIDERS) if (c.support && distToBox2(x, z, c) < r * r) return c.name;
  return null;
}
export function underLow(x, z) {
  const r = RADIUS - 10;
  return COLLIDERS.some((c) => c.low && distToBox2(x, z, c) < r * r);
}
// Pushes a circle of radius r at pos out of furniture, Mama and the walls. crawling: low furniture is passable.
export function resolve(pos, r, crawling) {
  for (const c of COLLIDERS) {
    if (c.low && crawling) continue;
    const cx = clamp(pos.x, c.minX, c.maxX), cz = clamp(pos.z, c.minZ, c.maxZ);
    const dx = pos.x - cx, dz = pos.z - cz, d2 = dx * dx + dz * dz;
    if (d2 < r * r) {
      if (d2 > 0) { const d = Math.sqrt(d2); pos.x = cx + Math.round(dx / d * r); pos.z = cz + Math.round(dz / d * r); }
      else {
        const pen = [pos.x - c.minX, c.maxX - pos.x, pos.z - c.minZ, c.maxZ - pos.z];
        const i = pen.indexOf(Math.min(...pen));
        if (i === 0) pos.x = c.minX - r; else if (i === 1) pos.x = c.maxX + r; else if (i === 2) pos.z = c.minZ - r; else pos.z = c.maxZ + r;
      }
    }
  }
  const mdx = pos.x - MOM.x, mdz = pos.z - MOM.z, md2 = mdx * mdx + mdz * mdz, mr = r + MOM.r;
  if (md2 < mr * mr && md2 > 0) { const md = Math.sqrt(md2); pos.x = MOM.x + Math.round(mdx / md * mr); pos.z = MOM.z + Math.round(mdz / md * mr); }
  pos.x = clamp(pos.x, ROOM.minX + r + 50, ROOM.maxX - r - 50);
  pos.z = clamp(pos.z, ROOM.minZ + r + 50, ROOM.maxZ - r - 50);
  return pos;
}
const nearCouch = (s) => { const c = COLLIDERS[0], r = RADIUS + 400; return distToBox2(s.p.x, s.p.z, c) < r * r; };

/* ---------- events (for drawing and sound; they never change the rules) ---------- */
const emit = (s, e) => { s.events.push(e); };
const say = (s, who, text, delay = 0) => emit(s, { k: "say", who, text, delay });
const sfx = (s, id) => emit(s, { k: "sfx", id });
const toast = (s, text) => emit(s, { k: "toast", text });
const burst = (s, x, y, z, n, big = false) => emit(s, { k: "burst", x, y, z, n, big });
function addCuriosity(s, n) { s.curiosity += n; s.score = s.curiosity; }

/* ---------- what the grab button would do now (pure: the page uses it for the prompt) ---------- */
export function interactTarget(s) {
  const p = s.p;
  if (s.stage === 1 && !s.stand && nearCouch(s)) return { type: "pullup", label: "Pull up on the couch" };
  let best = null, bd = GRAB_DIST * GRAB_DIST;
  for (const it of s.items) {
    if (it.taken) continue;
    const d = dist2(it.x, it.z, p.x, p.z);
    if (d < bd) { bd = d; best = it; }
  }
  if (best) {
    if (p.pose === "sit") return { type: "blocked", label: "Get up first" };
    const reach = p.pose === "stand" ? STAND_REACH : CRAWL_REACH;
    if (best.y > reach) return { type: "high", id: best.id, label: s.stand ? `Too high. Stand up to reach the ${best.name}` : `The ${best.name} is too high to reach` };
    if (best.kind === "remote" && s.stage < 2) return { type: "blocked", id: best.id, label: "Too high to reach" };
    return { type: "grab", id: best.id, label: `Grab the ${best.name}` };
  }
  if (dist2(s.cat.x, s.cat.z, p.x, p.z) < 800 * 800) return { type: "cat", label: "Pat the cat" };
  if (dist2(MOM.x, MOM.z, p.x, p.z) < 1000 * 1000) return { type: "mom", label: "Babble at Mama" };
  return null;
}

/* ---------- actions ---------- */
const BABBLE = ["ba-ba!", "da!", "ga-ga", "ma-ma!", "uh-oh", "bah!", "wa!", "dat!", "hiii"];
const MOM_REPLY = ["Yes, Pip!", "Is that so?", "Clever baby!", "Ma-ma, that's right!"];
function babble(s) {
  say(s, "pip", BABBLE[randInt(s, 0, BABBLE.length - 1)]);
  if (dist2(MOM.x, MOM.z, s.p.x, s.p.z) < 3000 * 3000 && next(s) < 0.6) say(s, "mom", MOM_REPLY[randInt(s, 0, MOM_REPLY.length - 1)], 20);
}
function toggleStand(s) {
  const p = s.p;
  if (p.pose === "stand") { p.pose = "crawl"; return; }
  if (!s.stand) { toast(s, s.stage === 0 ? "Pip can't stand yet. Explore first!" : "Pull up on the couch first."); return; }
  if (underLow(p.x, p.z)) { toast(s, "Bonk! Crawl out from under the table first."); sfx(s, "plop"); return; }
  if (!s.walk && !supportAt(p.x, p.z)) { toast(s, "Pip needs something to hold on to."); return; }
  p.pose = "stand"; p.theta = 0;
}
function interact(s) {
  const t = interactTarget(s);
  if (!t) { babble(s); return; }
  if (t.type === "pullup") { s.mg = { active: true, t: 0, hits: 0, zone: 260, period: 60 }; say(s, "pip", "nnngh!"); return; }
  if (t.type === "high" || t.type === "blocked") { toast(s, t.label + "."); return; }
  if (t.type === "cat") { patCat(s); return; }
  if (t.type === "mom") { babble(s); return; }
  take(s, s.items.find((i) => i.id === t.id));
}
function take(s, it) {
  it.taken = true;
  burst(s, it.x, it.y + 150, it.z, 12);
  sfx(s, "pick");
  emit(s, { k: "take", id: it.id });
  if (it.kind === "toy") {
    s.toys++; addCuriosity(s, 15);
    say(s, "pip", ["ooh!", "dat!", "mine!", "wa!"][s.toys % 4]);
    if (s.stage === 0 && s.toys >= TOYS_NEEDED && !s.pending) s.pending = { stage: 1, tick: s.tick + 27 };
  } else if (it.kind === "cookie") { addCuriosity(s, 10); s.extras++; sfx(s, "nom"); say(s, "pip", "nom nom"); }
  else if (it.kind === "book") { addCuriosity(s, 10); s.extras++; say(s, "pip", "boo!"); }
  else if (it.kind === "remote") { addCuriosity(s, 20); s.p.holding = "remote"; s.pending = { stage: 3, tick: s.tick + 15 }; }
}
function patCat(s) {
  const c = s.cat;
  if (c.cool > 0) { toast(s, "The cat is not in the mood."); return; }
  c.cool = 180; c.flee = 66; addCuriosity(s, 5);
  say(s, "cat", "mrrp!"); say(s, "pip", "kih-kee!", 12);
}
function advance(s, stage) {
  s.stage = stage;
  emit(s, { k: "stage", stage });
  if (stage === 1) { toast(s, "New goal: pull up on the couch"); say(s, "mom", "Ooh, the couch! Can you pull up?"); }
  if (stage === 2) say(s, "mom", "Look at you standing! Can you get the remote?");
  if (stage === 3) { toast(s, "New goal: walk to Mama"); say(s, "mom", "Clever! Now walk it over to me!"); }
  if (stage === 4) say(s, "mom", "Want to see the garden? Go on!");
}
const PLOP_LINES = ["Oopsie! Try again.", "Plop! Up you get.", "Almost, sweetie!", "Padded bottom, no harm!"];
function plop(s) {
  const p = s.p;
  p.pose = "sit"; p.sitT = 0; p.theta = 0; s.plops++;
  sfx(s, "plop");
  burst(s, p.x, 80, p.z, 6);
  if (dist2(MOM.x, MOM.z, p.x, p.z) < 6000 * 6000) say(s, "mom", PLOP_LINES[s.plops % PLOP_LINES.length]);
  toast(s, s.stand && !s.walk ? "Plop! Crawl to furniture to stand again." : "Plop!");
}
function learnWalk(s, caught) {
  const p = s.p;
  s.walk = true; p.pose = "stand"; p.theta = 0; p.holding = null;
  emit(s, { k: "skill", id: "walk" });
  sfx(s, "fanfare");
  burst(s, MOM.x, 1000, MOM.z, 50, true);
  say(s, "mom", caught ? "Got you! You walked to me!" : "You walked! Big steps, Pip!");
  toast(s, "New skill: Walk");
  addCuriosity(s, 30);
  s.pending = { stage: 4, tick: s.tick + 78 };
}
function finish(s) {
  s.done = true; s.over = true;
  sfx(s, "fanfare");
  burst(s, 7400, 1200, 3500, 60, true);
  emit(s, { k: "finish" });
}

/* ---------- pull-up minigame ---------- */
// Where the hand is on the grip bar, 0..1000. A triangle wave, so it is exact integer maths.
export function markerPos(mg) {
  const half = mg.period / 2, ph = mg.t % mg.period;
  return ph < half ? tr(ph * 1000 / half) : tr((mg.period - ph) * 1000 / half);
}
function stepMinigame(s, inp) {
  const mg = s.mg;
  mg.t++;
  if (!(inp.grab || inp.stand)) return;
  if (Math.abs(markerPos(mg) - 500) * 2 < mg.zone) {
    mg.hits++; sfx(s, "hit");
    mg.zone = tr(mg.zone * 78 / 100); mg.period = Math.max(24, mg.period - 10); mg.t = 0;
    if (mg.hits >= MG_HITS) {
      mg.active = false;
      s.stand = true; s.p.pose = "stand"; s.p.theta = 0;
      emit(s, { k: "skill", id: "stand" });
      sfx(s, "fanfare"); toast(s, "New skill: Stand");
      burst(s, s.p.x, 800, s.p.z, 30, true);
      addCuriosity(s, 20);
      advance(s, 2);
    }
  } else {
    sfx(s, "miss"); mg.hits = Math.max(0, mg.hits - 1);
    emit(s, { k: "mgmiss" });
  }
}

/* ---------- movement and balance ---------- */
function normInput(input) {
  const n = (v) => clamp(tr(Number(v) || 0), -1000, 1000);
  let cx = n(input.cx), cz = n(input.cz);
  const L = isqrt(cx * cx + cz * cz);
  if (L < 100) { cx = 0; cz = -1000; } else { cx = tr(cx * 1000 / L); cz = tr(cz * 1000 / L); }
  return { f: n(input.f), r: n(input.r), cx, cz, slow: input.slow ? 1 : 0, grab: !!input.grab, stand: !!input.stand, babble: !!input.babble };
}
function move(s, inp) {
  const p = s.p;
  const fx = inp.cx, fz = inp.cz, rx = -fz, rz = fx;   // camera forward and right
  const wobbly = p.pose === "stand" && !s.walk && !supportAt(p.x, p.z);
  let mx = 0, mz = 0, speed = 0;
  if (p.pose === "sit") {
    p.sitT++;
    if (p.sitT > SIT_TICKS && (Math.abs(inp.f) > 200 || Math.abs(inp.r) > 200)) p.pose = "crawl";
  } else if (wobbly) {
    // Standing with nothing to hold: forward/back walks, left/right is balance.
    const ff = Math.max(inp.f, -400);
    mx = tr(fx * ff / 1000); mz = tr(fz * ff / 1000);
    speed = inp.slow ? SPEED.wobbleSlow : SPEED.wobble;
  } else {
    mx = tr((fx * inp.f + rx * inp.r) / 1000); mz = tr((fz * inp.f + rz * inp.r) / 1000);
    const L = isqrt(mx * mx + mz * mz);
    if (L > 1000) { mx = tr(mx * 1000 / L); mz = tr(mz * 1000 / L); }
    if (p.pose === "crawl") speed = SPEED.crawl;
    else if (s.walk) speed = inp.slow ? SPEED.run : SPEED.walk;
    else speed = inp.slow ? SPEED.cruiseSlow : SPEED.cruise;
  }
  const amt = isqrt(mx * mx + mz * mz);

  if (p.pose === "stand") {
    if (s.walk || !wobbly) p.theta = tr(p.theta * 85 / 100);
    else {
      if (--p.noiseT <= 0) { p.noiseTarget = randInt(s, -1000, 1000); p.noiseT = randInt(s, 10, 25); }
      p.noise += tr((p.noiseTarget - p.noise) * 2 / 15);
      const amp = 350 + tr((inp.slow ? 250 : 650) * amt / 1000);
      const d = tr(95 * p.theta / 100) + tr(p.noise * amp / 1000) + tr(3 * inp.r / 2);
      p.theta += tr(d / TICK_RATE);
      mx += tr(rx * p.theta * 45 / 100000); mz += tr(rz * p.theta * 45 / 100000);   // stagger with the lean
      if (Math.abs(p.theta) >= 1000) {
        if (s.stage === 3 && dist2(MOM.x, MOM.z, p.x, p.z) < 1100 * 1100) learnWalk(s, true);
        else plop(s);
        p.moving = 0;
        return;
      }
    }
  }

  p.moving = 0;
  if (speed > 0 && (amt > 10 || wobbly)) {
    const pos = resolve({ x: p.x + tr(mx * speed / 1000), z: p.z + tr(mz * speed / 1000) }, RADIUS, p.pose !== "stand");
    p.moving = isqrt(dist2(pos.x, pos.z, p.x, p.z));
    p.x = pos.x; p.z = pos.z;
    if (amt > 50) { p.fx = mx; p.fz = mz; }
  }
}

/* ---------- the cat ---------- */
function stepCat(s) {
  const c = s.cat, p = s.p;
  if (c.cool > 0) c.cool--;
  const dx = c.x - p.x, dz = c.z - p.z, d = isqrt(dx * dx + dz * dz);
  let tx = c.tx, tz = c.tz, sp = 0;
  if (c.flee > 0) {
    c.flee--;
    tx = c.x + (d ? tr(dx * 1000 / d) : 1000); tz = c.z + (d ? tr(dz * 1000 / d) : 0); sp = SPEED.catFlee;
  } else if (dist2(c.tx, c.tz, c.x, c.z) < 100 * 100) {
    if (--c.wait <= 0) {
      for (let i = 0; i < 20; i++) {
        const x = randInt(s, -7000, 7000), z = randInt(s, -5000, 5000);
        if (!COLLIDERS.some((k) => !k.low && distToBox2(x, z, k) < 400 * 400) && dist2(x, z, MOM.x, MOM.z) > 800 * 800) { c.tx = x; c.tz = z; break; }
      }
      c.wait = randInt(s, 60, 180);
    }
  } else sp = SPEED.cat;
  if (c.flee <= 0 && d < 700 && c.cool <= 0 && next(s) < 0.02) { say(s, "cat", "mrrow?"); c.cool = 90; }
  c.moving = 0;
  if (sp > 0) {
    const vx = tx - c.x, vz = tz - c.z, L = isqrt(vx * vx + vz * vz);
    if (L > 10) {
      const pos = { x: c.x + tr(vx * sp / L), z: c.z + tr(vz * sp / L) };
      for (const k of COLLIDERS) {
        if (k.low) continue;
        const cx = clamp(pos.x, k.minX, k.maxX), cz = clamp(pos.z, k.minZ, k.maxZ), ex = pos.x - cx, ez = pos.z - cz, e2 = ex * ex + ez * ez;
        if (e2 < 250 * 250) {
          if (e2 > 0) { const e = Math.sqrt(e2); pos.x = cx + Math.round(ex / e * 250); pos.z = cz + Math.round(ez / e * 250); }
          c.tx = pos.x; c.tz = pos.z;
        }
      }
      pos.x = clamp(pos.x, -7700, 7700); pos.z = clamp(pos.z, -5700, 5700);
      c.moving = isqrt(dist2(pos.x, pos.z, c.x, c.z));
      c.x = pos.x; c.z = pos.z; c.fx = vx; c.fz = vz;
    }
  }
}

/* ---------- one step ---------- */
// input: { f, r: -1000..1000 (forward/back, right/left), cx, cz: camera forward on the floor (length 1000),
//          slow: 0|1, grab, stand, babble: true on the one step after the button was pressed }
export function step(s, input = {}) {
  s.events = [];
  if (s.over) return s;
  const inp = normInput(input);
  if (s.mg.active) {
    stepMinigame(s, inp);
  } else {
    if (s.pending && s.tick >= s.pending.tick) { const st = s.pending.stage; s.pending = null; advance(s, st); }
    if (inp.babble) babble(s);
    if (inp.stand) toggleStand(s);
    if (inp.grab) interact(s);
    move(s, inp);

    const p = s.p, dMom2 = dist2(MOM.x, MOM.z, p.x, p.z);
    if (s.stage === 3 && !s.walk) {
      if (p.pose === "stand" && dMom2 < 850 * 850) learnWalk(s, false);
      else if (p.pose !== "stand" && dMom2 < 1000 * 1000) { if (--s.momNag <= 0) { s.momNag = 150; say(s, "mom", "Stand up by the armchair and walk to me!"); } }
      else if (--s.momNag <= -180) { s.momNag = 120; say(s, "mom", "Come to Mama, Pip!"); }
    }
    if (s.stage === 2 && p.pose === "crawl" && !underLow(p.x, p.z) && supportAt(p.x, p.z)) {
      if (--s.crawlNag <= 0) { s.crawlNag = 360; toast(s, "Stand up here: you can hold on to this"); }
    }
    if (s.stage === 4 && p.x > DOOR.x && Math.abs(p.z - DOOR.z) < DOOR.half) finish(s);
    stepCat(s);
  }
  s.tick++;
  return s;
}

// Fingerprint of the whole state (FNV-1a over its JSON). Same seed + same inputs => same hash.
export function hash(s) {
  const str = JSON.stringify(s);
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}
