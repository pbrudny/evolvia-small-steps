// Headless bot: plays the game with no browser. The gates use it to check that a change keeps the game playable
// and that milestones stay reachable. When the rules change, the bot may need to change too.
// usage: node bot.js [--games 20] [--minutes 5]
import {
  create, step, reachedMilestones, milestones, TICK_RATE, ROOM, RADIUS, COLLIDERS, MOM, DOOR,
  COUCH_POINT, ARMCHAIR_POINT, interactTarget, markerPos, supportAt, distToBox2,
} from "./game/sim.js";

// ---- path finding: a distance field on a 100 mm grid, one per (target, crawling/standing), cached ----
const CELL = 100, GX = (ROOM.maxX - ROOM.minX) / CELL, GZ = (ROOM.maxZ - ROOM.minZ) / CELL;
const cellX = (i) => ROOM.minX + i * CELL + CELL / 2, cellZ = (j) => ROOM.minZ + j * CELL + CELL / 2;
const toI = (x) => Math.max(0, Math.min(GX - 1, Math.floor((x - ROOM.minX) / CELL)));
const toJ = (z) => Math.max(0, Math.min(GZ - 1, Math.floor((z - ROOM.minZ) / CELL)));
const blockedCache = {};
function blocked(crawling) {
  const key = crawling ? "c" : "s";
  if (blockedCache[key]) return blockedCache[key];
  const b = new Uint8Array(GX * GZ), r = RADIUS + 40;
  for (let j = 0; j < GZ; j++) for (let i = 0; i < GX; i++) {
    const x = cellX(i), z = cellZ(j);
    let bad = x < ROOM.minX + r + 50 || x > ROOM.maxX - r - 50 || z < ROOM.minZ + r + 50 || z > ROOM.maxZ - r - 50;
    if (!bad) bad = COLLIDERS.some((c) => !(c.low && crawling) && distToBox2(x, z, c) < r * r);
    if (!bad) bad = (x - MOM.x) ** 2 + (z - MOM.z) ** 2 < (r + MOM.r) ** 2;
    b[j * GX + i] = bad ? 1 : 0;
  }
  return (blockedCache[key] = b);
}
const fieldCache = new Map();
function field(tx, tz, crawling) {
  const key = `${tx},${tz},${crawling}`;
  if (fieldCache.has(key)) return fieldCache.get(key);
  const b = blocked(crawling), d = new Int32Array(GX * GZ).fill(-1), q = new Int32Array(GX * GZ);
  let h = 0, t = 0;
  const start = toJ(tz) * GX + toI(tx);
  d[start] = 0; q[t++] = start;
  while (h < t) {
    const c = q[h++], i = c % GX, j = (c / GX) | 0;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= GX || nj >= GZ) continue;
      const n = nj * GX + ni;
      if (d[n] >= 0 || b[n]) continue;
      d[n] = d[c] + 1; q[t++] = n;
    }
  }
  fieldCache.set(key, d);
  return d;
}
// Direction (length 1000) to walk from (x, z) towards (tx, tz) along the distance field.
function steer(x, z, tx, tz, crawling) {
  const direct = () => { const vx = tx - x, vz = tz - z, L = Math.hypot(vx, vz) || 1; return [Math.round(vx / L * 1000), Math.round(vz / L * 1000)]; };
  if ((tx - x) ** 2 + (tz - z) ** 2 < 250 * 250) return direct();
  const d = field(tx, tz, crawling), i = toI(x), j = toJ(z);
  let best = d[j * GX + i] >= 0 ? d[j * GX + i] : 1e9, bi = -1, bj = -1;
  for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
    const ni = i + di, nj = j + dj;
    if (ni < 0 || nj < 0 || ni >= GX || nj >= GZ) continue;
    const v = d[nj * GX + ni];
    if (v >= 0 && v < best) { best = v; bi = ni; bj = nj; }
  }
  if (bi < 0) return direct();
  const vx = cellX(bi) - x, vz = cellZ(bj) - z, L = Math.hypot(vx, vz) || 1;
  return [Math.round(vx / L * 1000), Math.round(vz / L * 1000)];
}

const near = (p, x, z, r) => (p.x - x) ** 2 + (p.z - z) ** 2 < r * r;
const REMOTE_POINT = { x: -3150, z: -3380 };

// One input for the current state. The bot "looks" in the direction it wants to go (cx, cz) and pushes forward.
export function botInput(s) {
  const p = s.p, inp = { f: 0, r: 0, cx: 0, cz: -1000, slow: 0, grab: false, stand: false, babble: false };
  const go = (x, z, crawling) => { const [vx, vz] = steer(p.x, p.z, x, z, crawling); inp.cx = vx; inp.cz = vz; inp.f = 1000; };

  if (s.mg.active) {
    if (Math.abs(markerPos(s.mg) - 500) * 2 < s.mg.zone * 0.7) inp.grab = true;
    return inp;
  }
  if (p.pose === "sit") { inp.f = 1000; return inp; }   // pushing gets Pip crawling again
  const t = interactTarget(s);

  if (s.stage === 0) {
    let best = null, bd = Infinity;
    for (const it of s.items) if (it.kind === "toy" && !it.taken) { const d = (it.x - p.x) ** 2 + (it.z - p.z) ** 2; if (d < bd) { bd = d; best = it; } }
    if (best && s.toys < 4) {
      if (t && t.type === "grab" && t.id === best.id && bd < 450 * 450) inp.grab = true;
      else go(best.x, best.z, true);
    }
    return inp;
  }
  if (s.stage === 1) {
    if (t && t.type === "pullup") inp.grab = true;
    else go(COUCH_POINT.x, COUCH_POINT.z, true);
    return inp;
  }
  if (s.stage === 2) {
    if (p.pose === "stand" && t && t.type === "grab" && t.id === "remote") { inp.grab = true; return inp; }
    if (p.pose !== "stand") {
      if (supportAt(p.x, p.z) && near(p, REMOTE_POINT.x, REMOTE_POINT.z, 900)) { inp.stand = true; return inp; }
      go(REMOTE_POINT.x, REMOTE_POINT.z, true);
      return inp;
    }
    go(REMOTE_POINT.x, REMOTE_POINT.z, false);
    balance(s, inp);
    return inp;
  }
  if (s.stage === 3 && !s.walk) {
    const inLane = Math.abs(p.x - MOM.x) < 300 && p.z > ARMCHAIR_POINT.z - 200 && p.z < MOM.z;
    if (p.pose === "stand") {
      if (!inLane) { inp.stand = true; return inp; }   // get down and crawl to the armchair
      go(MOM.x, MOM.z, false);
      inp.slow = 1;
      balance(s, inp);
      return inp;
    }
    if (near(p, ARMCHAIR_POINT.x, ARMCHAIR_POINT.z, 150) && supportAt(p.x, p.z)) { inp.stand = true; return inp; }
    go(ARMCHAIR_POINT.x, ARMCHAIR_POINT.z, true);
    return inp;
  }
  if (s.stage >= 3) {   // stage 4, or waiting for it after learning to walk
    if (p.pose !== "stand") { inp.stand = true; return inp; }
    if (s.stage === 4) { go(DOOR.x + 300, DOOR.z, false); inp.slow = 1; }
  }
  return inp;
}
// Left/right input that cancels the wobble (the same formula the rules use, solved for r).
function balance(s, inp) {
  const p = s.p;
  if (s.walk || supportAt(p.x, p.z)) return;
  const amp = 350 + (inp.slow ? 250 : 650);
  const want = -(0.95 * p.theta + p.noise * amp / 1000) / 1.5 - p.theta * 0.6;
  inp.r = Math.max(-1000, Math.min(1000, Math.round(want)));
}

// Plays one game; records the inputs so the game can be replayed exactly.
export function playGame(seed, maxTicks) {
  const s = create(seed), inputs = [], firstReached = {};
  let maxStepMs = 0;
  const t0 = performance.now();
  while (!s.over && s.tick < maxTicks) {
    const inp = botInput(s);
    inputs.push(inp);
    const a = performance.now();
    step(s, inp);
    maxStepMs = Math.max(maxStepMs, performance.now() - a);
    for (const id of reachedMilestones(s)) if (!(id in firstReached)) firstReached[id] = s.tick;
  }
  return { seed, state: s, inputs, firstReached, avgStepMs: (performance.now() - t0) / Math.max(1, s.tick), maxStepMs };
}

// Command line: report how far the bot gets.
if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i < 0 ? d : Number(process.argv[i + 1]); };
  const games = arg("games", 20), maxTicks = arg("minutes", 5) * 60 * TICK_RATE;
  const results = Array.from({ length: games }, (_, i) => playGame(1000 + i * 7919, maxTicks));
  for (const m of milestones) {
    const hit = results.filter((r) => m.id in r.firstReached);
    const secs = hit.map((r) => r.firstReached[m.id] / TICK_RATE).sort((a, b) => a - b);
    console.log(`${m.id.padEnd(12)} reached in ${hit.length}/${games} games${secs.length ? `, fastest ${secs[0].toFixed(1)} s, median ${secs[secs.length >> 1].toFixed(0)} s` : ""}`);
  }
  const plops = results.map((r) => r.state.plops);
  console.log(`plops: ${plops.join(" ")}; stages: ${results.map((r) => r.state.stage).join(" ")}; avg step ${(results.reduce((a, r) => a + r.avgStepMs, 0) / games).toFixed(4)} ms`);
}
