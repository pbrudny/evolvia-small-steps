// Rule tests for Small Steps. Plain node script: prints PASS/FAIL per check, exits 1 on any failure.
// When an AI change adds or changes a rule, it adds a check here.
import {
  create, step, hash, next, reachedMilestones, interactTarget, markerPos, supportAt, underLow,
  SPEED, MOM, ARMCHAIR_POINT, COUCH_POINT, TOYS_NEEDED, SIT_TICKS, DOOR,
} from "../game/sim.js";

let ok = true;
const check = (name, cond) => { console.log((cond ? "PASS " : "FAIL ") + name); ok &&= !!cond; };
const clone = (s) => JSON.parse(JSON.stringify(s));
const FWD = { cx: 0, cz: -1000 };            // camera looking at the back wall (-z)
const run = (s, inp, n) => { for (let i = 0; i < n; i++) step(s, inp); return s; };
const quietCat = (s) => { s.cat.x = 7000; s.cat.z = 5000; s.cat.tx = 7000; s.cat.tz = 5000; s.cat.wait = 1e9; };

{
  const a = create(42), b = create(42), c = create(43);
  check("same seed gives the same start", hash(a) === hash(b));
  check("a different seed gives a different start", hash(a) !== hash(c));
  check("Pip starts crawling on the playmat, with no skills", a.p.pose === "crawl" && !a.stand && !a.walk && a.stage === 0);
}
{
  const s = create(1); quietCat(s);
  const x0 = s.p.x, z0 = s.p.z;
  step(s, { ...FWD, f: 1000 });
  check("crawling forward moves Pip at crawl speed", s.p.z === z0 - SPEED.crawl && s.p.x === x0);
  step(s, { ...FWD, r: 1000 });
  check("right is relative to the camera", s.p.x === x0 + SPEED.crawl);
  for (let i = 0; i < 2000; i++) step(s, { ...FWD, r: -1000 });
  check("walls stop Pip", s.p.x > -8000 && s.p.x < -7500);
}
{
  const s = create(1);
  step(s, { stand: true });
  check("Pip cannot stand before learning to", s.p.pose === "crawl" && s.events.some((e) => e.k === "toast"));
}
{
  const s = create(1); quietCat(s);
  s.p.x = -3500; s.p.z = -2000;
  run(s, { ...FWD, f: 1000 }, 40);
  check("crawling Pip fits under the coffee table", underLow(s.p.x, s.p.z) || s.p.z < -3150);
  const t = create(1); quietCat(t);
  t.stand = true; t.p.pose = "stand"; t.p.x = -3500; t.p.z = -2200;
  run(t, { ...FWD, f: 1000 }, 60);
  check("standing Pip cannot walk through the coffee table", t.p.z >= -2450 + 200 - 1);
}
{
  const s = create(1); quietCat(s);
  const toys = s.items.filter((i) => i.kind === "toy").slice(0, TOYS_NEEDED);
  for (const it of toys) { s.p.x = it.x - 100; s.p.z = it.z; step(s, { grab: true }); }
  check("grabbing a toy counts it", s.toys === TOYS_NEEDED && toys.every((i) => i.taken));
  check("explorer milestone after 4 toys", reachedMilestones(s).includes("explorer"));
  run(s, {}, 30);
  check("4 toys lead to the pull-up goal", s.stage === 1);
}
{
  const s = create(1); quietCat(s);
  const remote = s.items.find((i) => i.id === "remote");
  s.items.find((i) => i.id === "ball").taken = true;
  s.p.x = remote.x; s.p.z = remote.z - 680;
  check("the remote is too high while crawling", interactTarget(s).type === "high");
}
{
  const s = create(1); quietCat(s);
  s.stage = 1; s.p.x = COUCH_POINT.x; s.p.z = COUCH_POINT.z;
  check("next to the couch the button pulls up", interactTarget(s).type === "pullup");
  step(s, { grab: true });
  check("pulling up starts the grip game", s.mg.active);
  let guard = 0;
  while (s.mg.active && guard++ < 2000) step(s, { grab: Math.abs(markerPos(s.mg) - 500) * 2 < s.mg.zone / 2 });
  check("3 good grips teach Stand", s.stand && s.p.pose === "stand" && s.stage === 2 && reachedMilestones(s).includes("stand"));
  const m = create(1); m.stage = 1; m.p.x = COUCH_POINT.x; m.p.z = COUCH_POINT.z; step(m, { grab: true });
  while (Math.abs(markerPos(m.mg) - 500) * 2 < m.mg.zone) step(m, {});
  step(m, { grab: true });
  check("gripping outside the green is a miss", m.mg.hits === 0 && m.events.some((e) => e.k === "mgmiss"));
}
{
  const s = create(3); quietCat(s);
  s.stand = true; s.stage = 3; s.p.pose = "crawl"; s.p.x = MOM.x + 3000; s.p.z = MOM.z;
  step(s, { stand: true });
  check("Pip can only stand next to something to hold", s.p.pose === "crawl");
  s.p.x = ARMCHAIR_POINT.x; s.p.z = ARMCHAIR_POINT.z;
  step(s, { stand: true });
  check("standing next to the armchair works", s.p.pose === "stand" && supportAt(s.p.x, s.p.z) === "armchair");
  run(s, { ...{ cx: 0, cz: 1000 }, f: 1000 }, 400);
  check("walking away without balancing ends in a plop", s.plops >= 1 && !s.walk);
  run(s, {}, SIT_TICKS + 2);
  step(s, { f: 1000 });
  check("after a plop, moving makes Pip crawl again", s.p.pose === "crawl");
}
{
  const s = create(5); quietCat(s);
  s.stand = true; s.stage = 3; s.p.pose = "stand"; s.p.x = MOM.x; s.p.z = MOM.z - 860; s.p.theta = 0;
  step(s, { cx: 0, cz: 1000, f: 1000 });
  check("standing Pip reaching Mama learns Walk", s.walk && reachedMilestones(s).includes("first-steps"));
  run(s, {}, 90);
  check("then the garden goal opens", s.stage === 4);
  s.p.x = DOOR.x - 100; s.p.z = DOOR.z;
  run(s, { cx: 1000, cz: 0, f: 1000 }, 20);
  check("reaching the garden door ends the game", s.over && s.done && reachedMilestones(s).includes("garden"));
  const t = s.tick; step(s, { f: 1000 });
  check("nothing moves after the end", s.tick === t);
}
{
  const s = create(9), copy = clone(s);
  const a = [next(s), next(s)], b = [next(copy), next(copy)];
  check("the random generator lives in the state (a copy continues identically)", a.join() === b.join());
  const x = create(9), y = create(9);
  for (let i = 0; i < 600; i++) { const inp = { cx: 600, cz: -800, f: (i % 90) < 60 ? 1000 : 0, r: i % 7 ? 0 : 1000, grab: i % 50 === 0 }; step(x, inp); step(y, inp); }
  check("same inputs give the same game", hash(x) === hash(y));
}
process.exit(ok ? 0 : 1);
