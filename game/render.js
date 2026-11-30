// Draws the state in 3D with Three.js (vendored in game/vendor, no network). Reads the state, never changes it.
// Units: the rules use millimetres; the scene uses metres.
import * as THREE from "./vendor/three.module.js";
import { ROOM, MOM, ITEMS } from "./sim.js";

const MM = 0.001;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));

export function createView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf3e3cf);
  scene.fog = new THREE.Fog(0xf3e3cf, 9, 22);
  const camera = new THREE.PerspectiveCamera(64, 1, 0.04, 60);

  function resize() {
    const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < h ? 78 : 64;
    camera.updateProjectionMatrix();
  }

  scene.add(new THREE.HemisphereLight(0xfff4e2, 0xc59e78, 0.78));
  const sun = new THREE.DirectionalLight(0xffe4bd, 0.85);
  sun.position.set(-3, 8, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 9, bottom: -9, near: 1, far: 25 });
  sun.shadow.bias = -0.0006;
  scene.add(sun);
  const doorLight = new THREE.PointLight(0xd9ffcf, 0.6, 6);
  doorLight.position.set(7.2, 1.6, 3.5);
  scene.add(doorLight);

  const M = (color, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.85, metalness: 0 }, o));
  function mesh(geo, mat, x = 0, y = 0, z = 0, parent = scene) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
    parent.add(m); return m;
  }
  const box = (w, h, d, mat, x, y, z, parent) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z, parent);
  function canvasTex(w, h, draw, repeat) {
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    draw(c.getContext("2d"), w, h);
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
    return t;
  }
  // Decoration only: a fixed pattern generator so the room looks the same every time.
  let decoSeed = 7;
  const rnd = () => { decoSeed = (decoSeed * 16807) % 2147483647; return decoSeed / 2147483647; };

  /* ---------- room ---------- */
  const W = (ROOM.maxX - ROOM.minX) * MM, D = (ROOM.maxZ - ROOM.minZ) * MM, H = ROOM.height * MM;
  const floorTex = canvasTex(512, 512, (g, w, h) => {
    const rows = 8, rh = h / rows;
    for (let r = 0; r < rows; r++) {
      let x = -((r * 97) % 180);
      while (x < w) {
        const pw = 180 + rnd() * 150, l = 60 + rnd() * 9;
        g.fillStyle = `hsl(${28 + rnd() * 6},${42 + rnd() * 8}%,${l}%)`;
        g.fillRect(x, r * rh, pw, rh);
        g.strokeStyle = "rgba(90,55,30,.08)"; g.lineWidth = 1;
        for (let k = 0; k < 5; k++) { g.beginPath(); const yy = r * rh + 6 + rnd() * (rh - 12); g.moveTo(x, yy); g.bezierCurveTo(x + pw * .3, yy + 3, x + pw * .6, yy - 3, x + pw, yy); g.stroke(); }
        g.strokeStyle = "rgba(80,45,20,.35)"; g.lineWidth = 2; g.strokeRect(x, r * rh, pw, rh);
        x += pw;
      }
    }
  }, [5, 4]);
  const floor = mesh(new THREE.PlaneGeometry(W, D), M(0xffffff, { map: floorTex, roughness: 0.7 }));
  floor.rotation.x = -Math.PI / 2; floor.castShadow = false;
  const ceil = mesh(new THREE.PlaneGeometry(W, D), M(0xfff6ea));
  ceil.rotation.x = Math.PI / 2; ceil.position.y = H; ceil.castShadow = false;
  function wall(w, x, z, ry, color) {
    const m = mesh(new THREE.PlaneGeometry(w, H), M(color), x, H / 2, z);
    m.rotation.y = ry; m.castShadow = false;
    const bb = box(w, 0.12, 0.03, M(0xfbf7f0), x, 0.06, z);
    bb.rotation.y = ry; bb.translateZ(0.015);
  }
  wall(W, 0, -D / 2, 0, 0xf8d9c2);
  wall(W, 0, D / 2, Math.PI, 0xf8d9c2);
  wall(D, -W / 2, 0, Math.PI / 2, 0xf3cfb6);
  wall(D, W / 2, 0, -Math.PI / 2, 0xd8ece2);

  function windowOn(x, y, z, ry, w, h) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; scene.add(g);
    const sky = canvasTex(256, 256, (c, CW, CH) => {
      const gr = c.createLinearGradient(0, 0, 0, CH); gr.addColorStop(0, "#9ccaf5"); gr.addColorStop(.7, "#d8ecfb"); gr.addColorStop(.71, "#a7d38f"); gr.addColorStop(1, "#7fb86a");
      c.fillStyle = gr; c.fillRect(0, 0, CW, CH);
      c.fillStyle = "rgba(255,255,255,.85)";
      [[60, 60], [170, 90]].forEach(([cx, cy]) => { c.beginPath(); c.arc(cx, cy, 20, 0, 7); c.arc(cx + 22, cy - 6, 24, 0, 7); c.arc(cx + 46, cy, 18, 0, 7); c.fill(); });
    });
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: sky }));
    glass.position.z = 0.01; g.add(glass);
    const fm = M(0xffffff);
    box(w + 0.12, 0.08, 0.08, fm, 0, h / 2, 0.03, g); box(w + 0.12, 0.08, 0.14, fm, 0, -h / 2, 0.05, g);
    box(0.08, h, 0.08, fm, -w / 2, 0, 0.03, g); box(0.08, h, 0.08, fm, w / 2, 0, 0.03, g); box(0.05, h, 0.05, fm, 0, 0, 0.03, g);
  }
  windowOn(-3.5, 1.65, -5.99, 0, 2.2, 1.2);
  windowOn(3.2, 1.65, -5.99, 0, 1.6, 1.2);
  windowOn(-7.99, 1.65, 1.5, Math.PI / 2, 1.8, 1.2);

  const door = new THREE.Group(); door.position.set(7.99, 0, 3.5); door.rotation.y = -Math.PI / 2; scene.add(door);
  {
    const garden = canvasTex(256, 512, (c, CW, CH) => {
      const gr = c.createLinearGradient(0, 0, 0, CH); gr.addColorStop(0, "#a6d4fb"); gr.addColorStop(.45, "#e3f3ff"); gr.addColorStop(.46, "#9fd48a"); gr.addColorStop(1, "#5fa451");
      c.fillStyle = gr; c.fillRect(0, 0, CW, CH);
      for (let i = 0; i < 40; i++) { c.fillStyle = ["#ff8fa3", "#ffd166", "#ffffff", "#c38cff"][i % 4]; c.beginPath(); c.arc(rnd() * CW, CH * .55 + rnd() * CH * .45, 4 + rnd() * 4, 0, 7); c.fill(); }
      c.fillStyle = "#e8a33d"; c.beginPath(); c.arc(CW * .75, CH * .12, 26, 0, 7); c.fill();
    });
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.15), new THREE.MeshBasicMaterial({ map: garden }));
    gl.position.set(0, 1.1, 0.01); door.add(gl);
    const fm = M(0xffffff);
    box(0.1, 2.3, 0.1, fm, -0.8, 1.15, 0.04, door); box(0.1, 2.3, 0.1, fm, 0.8, 1.15, 0.04, door);
    box(1.7, 0.1, 0.1, fm, 0, 2.25, 0.04, door); box(1.7, 0.06, 0.2, fm, 0, 0.03, 0.08, door);
    box(0.04, 0.16, 0.05, M(0xc9a347, { metalness: .6, roughness: .3 }), 0.6, 1.05, 0.1, door);
  }

  const playTex = canvasTex(512, 512, (g, w) => {
    const cols = ["#ffd166", "#7fd1b9", "#ff9fb2", "#8ec5ff"], n = 4, s = w / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = cols[(i + j) % 4]; g.fillRect(i * s, j * s, s, s); g.strokeStyle = "rgba(255,255,255,.7)"; g.lineWidth = 6; g.strokeRect(i * s + 3, j * s + 3, s - 6, s - 6); }
  });
  const mat = mesh(new THREE.PlaneGeometry(3, 3), M(0xffffff, { map: playTex }), -5, 0.006, 2.9);
  mat.rotation.x = -Math.PI / 2; mat.castShadow = false;
  const rugTex = canvasTex(512, 512, (g, w, h) => {
    const cols = ["#e9b7a1", "#f4dccd", "#c98f7c", "#f4dccd", "#e9b7a1", "#fff1e6"];
    for (let i = 0; i < cols.length; i++) { g.fillStyle = cols[i]; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - i * 40, 0, 7); g.fill(); }
  });
  const rug = mesh(new THREE.CircleGeometry(2.4, 48), M(0xffffff, { map: rugTex }), 0.8, 0.004, -0.6);
  rug.rotation.x = -Math.PI / 2; rug.castShadow = false;

  /* ---------- furniture (matches COLLIDERS in sim.js) ---------- */
  function sofa(cx, cz, w, d, color, cushionColor) {
    const g = new THREE.Group(); g.position.set(cx, 0, cz); scene.add(g);
    const base = M(color), cush = M(cushionColor, { emissive: 0x000000 });
    box(w, 0.24, d, base, 0, 0.18, 0, g);
    const n = w > 2 ? 2 : 1, cw = (w - 0.44) / n;
    for (let i = 0; i < n; i++) box(cw - 0.03, 0.15, d - 0.28, cush, -w / 2 + 0.22 + cw * (i + .5), 0.375, 0.12, g);
    box(w, 0.55, 0.26, base, 0, 0.575, -d / 2 + 0.13, g);
    box(0.22, 0.6, d, base, -w / 2 + 0.11, 0.36, 0, g);
    box(0.22, 0.6, d, base, w / 2 - 0.11, 0.36, 0, g);
    const legM = M(0x6b4a33);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => box(0.06, 0.06, 0.06, legM, sx * (w / 2 - 0.08), 0.03, sz * (d / 2 - 0.08), g));
    return cush;
  }
  const couchCushion = sofa(-3.5, -5.4, 3.2, 1.0, 0x6d8fbd, 0x86a7d2);
  sofa(1.5, -4.9, 1.15, 1.0, 0xd59f3c, 0xe8b65a);
  box(0.4, 0.34, 0.12, M(0xef5d7f), -4.6, 0.62, -5.55).rotation.z = 0.2;
  box(0.4, 0.34, 0.12, M(0xffd166), -2.4, 0.62, -5.55).rotation.z = -0.15;
  {
    const wood = M(0xc28d5c, { roughness: 0.6 });
    box(1.4, 0.05, 0.7, wood, -3.5, 0.425, -2.8);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => box(0.05, 0.4, 0.05, wood, -3.5 + sx * 0.64, 0.2, -2.8 + sz * 0.3));
  }
  {
    const wood = M(0xb07b52);
    box(0.5, 0.05, 0.5, wood, -5.65, 0.55, -5.5); box(0.06, 0.52, 0.06, wood, -5.65, 0.26, -5.5); box(0.36, 0.03, 0.36, wood, -5.65, 0.015, -5.5);
    mesh(new THREE.CylinderGeometry(0.03, 0.06, 0.4, 12), M(0xffffff), -5.65, 0.77, -5.5);
    const shade = mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.25, 20, 1, true), M(0xfff0c9, { emissive: 0x8a6a2a, side: THREE.DoubleSide }), -5.65, 1.05, -5.5);
    shade.castShadow = false;
  }
  {
    const g = new THREE.Group(); g.position.set(7.75, 0, -1.5); scene.add(g);
    const wm = M(0xf4efe8);
    box(0.5, 0.04, 2.0, wm, 0, 0.78, 0, g); box(0.5, 0.04, 2.0, wm, 0, 0.4, 0, g); box(0.5, 0.04, 2.0, wm, 0, 0.03, 0, g);
    box(0.5, 0.8, 0.04, wm, 0, 0.4, -0.98, g); box(0.5, 0.8, 0.04, wm, 0, 0.4, 0.98, g); box(0.04, 0.8, 2.0, wm, 0.23, 0.4, 0, g);
    const bc = [0xef5d7f, 0x33b394, 0xffbe3d, 0x6aa8ff, 0x9a7bd1, 0xff8c5a];
    for (const sy of [0.05, 0.42]) { let z = -0.92, i = 0; while (z < 0.85) { const t = 0.05 + rnd() * 0.05, hh = 0.22 + rnd() * 0.1; box(0.3, hh, t, M(bc[(i++ + (sy > .1 ? 3 : 0)) % bc.length]), -0.02, sy + hh / 2, z + t / 2, g); z += t + 0.006; } }
  }
  {
    box(1.8, 0.45, 0.45, M(0x8c6a52), -3.5, 0.225, 5.75);
    box(1.3, 0.75, 0.06, M(0x1e1b26, { roughness: 0.3 }), -3.5, 0.85, 5.82);
    box(0.3, 0.04, 0.18, M(0x1e1b26), -3.5, 0.47, 5.78);
  }
  {
    mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.4, 20), M(0xd9825b), 7.35, 0.2, 5.35);
    const lm = M(0x4f9a5e);
    for (let i = 0; i < 7; i++) { const s = mesh(new THREE.SphereGeometry(0.2 + rnd() * 0.08, 14, 10), lm, 7.35 + (rnd() - .5) * .35, 0.6 + rnd() * 0.5, 5.35 + (rnd() - .5) * .35); s.scale.y = 1.3; }
  }

  /* ---------- items ---------- */
  const g = (...meshes) => { const gr = new THREE.Group(); meshes.forEach((m) => gr.add(m)); return gr; };
  const m = (geo, mt, x = 0, y = 0, z = 0) => { const me = new THREE.Mesh(geo, mt); me.position.set(x, y, z); return me; };
  const letterTex = (ch, bg) => canvasTex(128, 128, (c, w, h) => {
    c.fillStyle = bg; c.fillRect(0, 0, w, h); c.fillStyle = "#fff"; c.font = "700 84px ui-rounded, 'Arial Rounded MT Bold', system-ui, sans-serif";
    c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(ch, w / 2, h / 2 + 6);
    c.strokeStyle = "rgba(255,255,255,.6)"; c.lineWidth = 8; c.strokeRect(6, 6, w - 12, h - 12);
  });
  const dark = M(0x2a2233, { roughness: .3 });
  const MAKERS = {
    duck() { const y = M(0xffd23f); const gr = g(m(new THREE.SphereGeometry(0.07, 16, 12), y, 0, 0.06, 0), m(new THREE.SphereGeometry(0.048, 16, 12), y, 0, 0.13, 0.04), m(new THREE.ConeGeometry(0.02, 0.05, 10), M(0xff8c2a), 0, 0.125, 0.095), m(new THREE.SphereGeometry(0.008, 8, 6), dark, 0.022, 0.145, 0.078), m(new THREE.SphereGeometry(0.008, 8, 6), dark, -0.022, 0.145, 0.078)); gr.children[0].scale.set(1, .8, 1.25); gr.children[2].rotation.x = Math.PI / 2; return gr; },
    ball() { return g(m(new THREE.SphereGeometry(0.09, 24, 16), M(0xef5d7f, { roughness: .4 }), 0, 0.09, 0), m(new THREE.TorusGeometry(0.09, 0.012, 8, 32), M(0xffffff), 0, 0.09, 0)); },
    blockA() { const gr = g(m(new THREE.BoxGeometry(0.13, 0.13, 0.13), M(0xffffff, { map: letterTex("A", "#6aa8ff") }), 0, 0.065, 0)); gr.rotation.y = 0.4; return gr; },
    blockB() { const gr = g(m(new THREE.BoxGeometry(0.13, 0.13, 0.13), M(0xffffff, { map: letterTex("B", "#33b394") }), 0, 0.065, 0)); gr.rotation.y = -0.3; return gr; },
    rings() { const gr = g(m(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 20), M(0x6aa8ff), 0, 0.015, 0), m(new THREE.CylinderGeometry(0.015, 0.015, 0.22, 10), M(0xffffff), 0, 0.13, 0)); [0xef5d7f, 0xffbe3d, 0x33b394, 0x9a7bd1].forEach((c, i) => { const r = m(new THREE.TorusGeometry(0.075 - i * 0.012, 0.022, 10, 24), M(c, { roughness: .4 }), 0, 0.05 + i * 0.045, 0); r.rotation.x = Math.PI / 2; gr.add(r); }); return gr; },
    teddy() { const b = M(0xa8714a); const gr = g(m(new THREE.SphereGeometry(0.09, 16, 12), b, 0, 0.09, 0), m(new THREE.SphereGeometry(0.07, 16, 12), b, 0, 0.21, 0), m(new THREE.SphereGeometry(0.027, 10, 8), b, 0.05, 0.27, 0), m(new THREE.SphereGeometry(0.027, 10, 8), b, -0.05, 0.27, 0), m(new THREE.SphereGeometry(0.028, 10, 8), M(0xe8c8a8), 0, 0.2, 0.06), m(new THREE.SphereGeometry(0.01, 8, 6), dark, 0.025, 0.23, 0.06), m(new THREE.SphereGeometry(0.01, 8, 6), dark, -0.025, 0.23, 0.06)); gr.rotation.y = -0.6; return gr; },
    remote() { const gr = g(m(new THREE.BoxGeometry(0.05, 0.025, 0.19), M(0x2b2a33, { roughness: .4 }), 0, 0.012, 0), m(new THREE.BoxGeometry(0.02, 0.01, 0.02), M(0xef5d7f), 0, 0.028, 0.06), m(new THREE.BoxGeometry(0.03, 0.01, 0.06), M(0x9aa0b0), 0, 0.028, -0.02)); gr.rotation.y = 0.5; return gr; },
    cookie() { return g(m(new THREE.CylinderGeometry(0.045, 0.045, 0.016, 20), M(0xd6a15e), 0, 0.008, 0), m(new THREE.SphereGeometry(0.008, 6, 6), M(0x4a2a17), 0.015, 0.017, 0.01), m(new THREE.SphereGeometry(0.008, 6, 6), M(0x4a2a17), -0.02, 0.017, -0.012)); },
    book(i) { const c = [0xef5d7f, 0x33b394, 0x6aa8ff][i % 3]; const gr = g(m(new THREE.BoxGeometry(0.2, 0.035, 0.15), M(c), 0, 0.018, 0), m(new THREE.BoxGeometry(0.19, 0.028, 0.14), M(0xfff8ea), 0.006, 0.018, 0)); gr.rotation.y = (i - 1) * 0.25; return gr; },
  };
  const itemViews = {};
  ITEMS.forEach((it, i) => {
    const maker = MAKERS[it.id] || MAKERS[it.kind];
    const grp = maker(i);
    grp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    grp.userData.home = new THREE.Vector3(it.x * MM, it.y * MM, it.z * MM);
    grp.userData.rotY = grp.rotation.y;
    grp.position.copy(grp.userData.home);
    scene.add(grp);
    itemViews[it.id] = { grp, anim: -1 };
  });

  /* ---------- Pip ---------- */
  const skin = M(0xf6cfae), shirt = M(0xffc23d);
  const pip = new THREE.Group(); scene.add(pip);
  const rig = new THREE.Group(); pip.add(rig);
  mesh(new THREE.CapsuleGeometry(0.115, 0.1, 8, 16), shirt, 0, 0.15, 0, rig);
  mesh(new THREE.SphereGeometry(0.13, 18, 14), M(0xffffff, { roughness: .95 }), 0, 0.03, 0, rig).scale.set(1, 0.72, 0.95);
  const headPivot = new THREE.Group(); headPivot.position.y = 0.3; rig.add(headPivot);
  mesh(new THREE.SphereGeometry(0.135, 24, 18), skin, 0, 0.12, 0, headPivot);
  mesh(new THREE.SphereGeometry(0.019, 10, 8), dark, 0.047, 0.14, 0.122, headPivot);
  mesh(new THREE.SphereGeometry(0.019, 10, 8), dark, -0.047, 0.14, 0.122, headPivot);
  mesh(new THREE.SphereGeometry(0.026, 10, 8), M(0xf59a9a), 0.08, 0.09, 0.105, headPivot);
  mesh(new THREE.SphereGeometry(0.026, 10, 8), M(0xf59a9a), -0.08, 0.09, 0.105, headPivot);
  mesh(new THREE.TorusGeometry(0.018, 0.006, 6, 12, Math.PI), M(0xb0475a), 0, 0.085, 0.128, headPivot).rotation.z = Math.PI;
  mesh(new THREE.TorusGeometry(0.03, 0.012, 8, 16, Math.PI * 1.5), M(0xc98b4c), 0, 0.27, 0.01, headPivot).rotation.y = Math.PI / 2;
  mesh(new THREE.SphereGeometry(0.03, 10, 8), skin, 0.135, 0.12, 0, headPivot);
  mesh(new THREE.SphereGeometry(0.03, 10, 8), skin, -0.135, 0.12, 0, headPivot);
  function limb(x, y, r, len) {
    const p = new THREE.Group(); p.position.set(x, y, 0); rig.add(p);
    mesh(new THREE.CapsuleGeometry(r, len, 6, 10), skin, 0, -(len / 2 + r), 0, p);
    return p;
  }
  const armL = limb(0.13, 0.23, 0.036, 0.11), armR = limb(-0.13, 0.23, 0.036, 0.11);
  mesh(new THREE.SphereGeometry(0.042, 10, 8), skin, 0, -0.19, 0, armL);
  const handR = new THREE.Group(); handR.position.y = -0.19; armR.add(handR);
  mesh(new THREE.SphereGeometry(0.042, 10, 8), skin, 0, 0, 0, handR);
  const legL = limb(0.062, 0.0, 0.046, 0.1), legR = limb(-0.062, 0.0, 0.046, 0.1);
  [legL, legR].forEach((l) => mesh(new THREE.SphereGeometry(0.05, 10, 8), skin, 0, -0.2, 0.025, l).scale.set(.9, .6, 1.3));
  const POSES = {
    crawl: { rx: Math.PI / 2 * 0.9, y: 0.215, head: -1.25, armX: -Math.PI / 2 * 0.95, legX: -Math.PI / 2 * 0.8, armZ: 0.05 },
    stand: { rx: 0.04, y: 0.245, head: 0.0, armX: 0.0, legX: 0.0, armZ: 0.25 },
    wobbly: { rx: 0.1, y: 0.245, head: -0.05, armX: -0.3, legX: 0.0, armZ: 2.1 },
    sit: { rx: -0.22, y: 0.1, head: 0.15, armX: -0.4, legX: -Math.PI / 2, armZ: 0.6 },
  };
  const cur = { ...POSES.crawl };

  /* ---------- Mama ---------- */
  const mom = new THREE.Group(); mom.position.set(MOM.x * MM, 0, MOM.z * MM); mom.rotation.y = Math.PI; scene.add(mom);
  const jeans = M(0x3e5b85), top = M(0x3fa58f), momSkin = M(0xeab894), hair = M(0x4a2c23);
  box(0.42, 0.14, 0.62, jeans, 0, 0.07, -0.12, mom);
  box(0.42, 0.34, 0.2, jeans, 0, 0.27, 0.0, mom);
  mesh(new THREE.CapsuleGeometry(0.18, 0.34, 8, 16), top, 0, 0.72, 0.02, mom);
  const momHead = new THREE.Group(); momHead.position.set(0, 1.08, 0.03); mom.add(momHead);
  mesh(new THREE.SphereGeometry(0.115, 20, 16), momSkin, 0, 0.06, 0, momHead);
  mesh(new THREE.SphereGeometry(0.125, 20, 16), hair, 0, 0.085, -0.025, momHead);
  mesh(new THREE.SphereGeometry(0.06, 12, 10), hair, 0, 0.17, -0.1, momHead);
  mesh(new THREE.SphereGeometry(0.013, 8, 6), dark, 0.04, 0.075, 0.105, momHead);
  mesh(new THREE.SphereGeometry(0.013, 8, 6), dark, -0.04, 0.075, 0.105, momHead);
  mesh(new THREE.TorusGeometry(0.03, 0.007, 6, 12, Math.PI), M(0xa8404f), 0, 0.03, 0.108, momHead).rotation.z = Math.PI;
  function momArm(x) { const p = new THREE.Group(); p.position.set(x, 0.92, 0.02); mom.add(p); mesh(new THREE.CapsuleGeometry(0.05, 0.42, 6, 10), top, 0, -0.26, 0, p); mesh(new THREE.SphereGeometry(0.055, 10, 8), momSkin, 0, -0.52, 0, p); return p; }
  const momArmL = momArm(0.23), momArmR = momArm(-0.23);
  let momOpen = 0;

  /* ---------- cat ---------- */
  const cat = new THREE.Group(); scene.add(cat);
  const fur = M(0xe8964a);
  mesh(new THREE.CapsuleGeometry(0.1, 0.26, 8, 14), fur, 0, 0.2, 0, cat).rotation.x = Math.PI / 2;
  mesh(new THREE.SphereGeometry(0.095, 16, 12), fur, 0, 0.3, 0.24, cat);
  mesh(new THREE.SphereGeometry(0.05, 10, 8), M(0xfff4e6), 0, 0.27, 0.31, cat);
  [0.05, -0.05].forEach((x) => { mesh(new THREE.ConeGeometry(0.035, 0.07, 4), fur, x, 0.39, 0.23, cat).rotation.z = -x * 4; });
  [0.035, -0.035].forEach((x) => mesh(new THREE.SphereGeometry(0.012, 8, 6), M(0x2d5a2d), x, 0.32, 0.325, cat));
  [[0.06, 0.13], [-0.06, 0.13], [0.06, -0.13], [-0.06, -0.13]].forEach(([x, z]) => mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.14, 8), fur, x, 0.07, z, cat));
  const tail = mesh(new THREE.CapsuleGeometry(0.022, 0.22, 6, 8), fur, 0, 0.34, -0.25, cat); tail.rotation.x = -0.5;

  /* ---------- goal marker + confetti ---------- */
  const marker = mesh(new THREE.OctahedronGeometry(0.09, 0), new THREE.MeshStandardMaterial({ color: 0xffbe3d, emissive: 0xff9d00, emissiveIntensity: 0.7, roughness: .3 }));
  marker.castShadow = false;
  const fx = [], fxGeo = new THREE.BoxGeometry(0.03, 0.03, 0.03);
  const FX_COLORS = [0xffbe3d, 0xef5d7f, 0x33b394, 0x6aa8ff];
  function burst(e) {
    const power = e.big ? 2 : 1.2;
    for (let i = 0; i < e.n; i++) {
      const p = new THREE.Mesh(fxGeo, new THREE.MeshBasicMaterial({ color: FX_COLORS[i % 4] }));
      p.position.set(e.x * MM, e.y * MM, e.z * MM); scene.add(p);
      const a = Math.random() * Math.PI * 2, u = Math.random();
      fx.push({ p, v: new THREE.Vector3(Math.cos(a) * u * power, 1 + Math.random() * 1.6 * power, Math.sin(a) * u * power), life: 1 + Math.random() * 0.6, spin: Math.random() * 10 });
    }
  }

  /* ---------- per-frame drawing ---------- */
  const disp = { x: 0, z: 0, face: Math.PI, phase: 0, cx: 4.5, cz: 3.5, cface: 0, cphase: 0, init: false };
  const camTarget = new THREE.Vector3();
  let time = 0;

  function draw(s, dt, view) {
    time += dt;
    const p = s.p;
    if (!disp.init) { disp.x = p.x * MM; disp.z = p.z * MM; disp.cx = s.cat.x * MM; disp.cz = s.cat.z * MM; camTarget.set(disp.x, 0.3, disp.z); disp.init = true; }
    const px = p.x * MM, pz = p.z * MM;
    const jump = Math.hypot(px - disp.x, pz - disp.z) > 1;
    disp.x = jump ? px : damp(disp.x, px, 18, dt); disp.z = jump ? pz : damp(disp.z, pz, 18, dt);
    const moveSpeed = view.running ? p.moving * MM * 30 : 0;   // metres per second
    const moving = clamp(moveSpeed / 0.5, 0, 1);
    const wantFace = Math.atan2(p.fx, p.fz);
    let df = wantFace - disp.face; df = Math.atan2(Math.sin(df), Math.cos(df));
    disp.face += df * (1 - Math.exp(-10 * dt));
    disp.phase += moveSpeed * dt * (p.pose === "crawl" ? 14 : 11);

    // Pip
    pip.position.set(disp.x, 0, disp.z);
    pip.rotation.y = disp.face;
    const wobbly = view.wobbly;
    const tgt = p.pose === "stand" ? (wobbly ? POSES.wobbly : POSES.stand) : POSES[p.pose];
    for (const k in tgt) cur[k] = damp(cur[k], tgt[k], p.pose === "sit" ? 14 : 8, dt);
    const sn = Math.sin(disp.phase), theta = p.theta / 1000;
    const sway = s.walk && p.pose === "stand" ? Math.sin(time * 7) * 0.08 * moving : 0;
    rig.position.y = cur.y + (p.pose === "stand" ? Math.abs(Math.cos(disp.phase)) * 0.015 : Math.sin(disp.phase * 2) * 0.008) * moving;
    rig.rotation.x = cur.rx;
    rig.rotation.z = p.pose === "stand" ? theta * 0.4 + sway + Math.sin(disp.phase) * 0.06 * moving : Math.sin(disp.phase) * 0.04 * moving;
    headPivot.rotation.x = cur.head + (p.pose === "stand" ? 0 : Math.sin(disp.phase * 2) * 0.05);
    const swing = p.pose === "crawl" ? 0.38 : (p.pose === "stand" ? 0.42 : 0), armK = p.pose === "crawl" ? 1 : 0.5;
    armL.rotation.x = cur.armX + sn * swing * moving * armK;
    armR.rotation.x = cur.armX - sn * swing * moving * armK;
    armL.rotation.z = cur.armZ; armR.rotation.z = -cur.armZ;
    legL.rotation.x = cur.legX - sn * swing * moving;
    legR.rotation.x = cur.legX + sn * swing * moving;
    legL.rotation.z = p.pose === "stand" ? 0.08 : 0; legR.rotation.z = -legL.rotation.z;
    const sq = p.pose === "sit" && p.sitT < 8 ? 1 - Math.sin(p.sitT / 8 * Math.PI) * 0.18 : 1;
    rig.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));

    // items
    for (const it of s.items) {
      const v = itemViews[it.id], grp = v.grp;
      if (!it.taken) {
        if (grp.parent !== scene || !grp.visible || v.anim >= 0) { scene.add(grp); grp.visible = true; grp.scale.setScalar(1); grp.position.copy(grp.userData.home); grp.rotation.set(0, grp.userData.rotY, 0); v.anim = -1; }
        continue;
      }
      if (it.id === "remote" && p.holding === "remote") {
        if (grp.parent !== handR) { handR.add(grp); grp.position.set(0, -0.03, 0.04); grp.rotation.set(Math.PI / 2, 0, 0); grp.scale.setScalar(1); grp.visible = true; }
        continue;
      }
      if (grp.parent === handR) { scene.add(grp); grp.visible = false; continue; }
      if (!grp.visible) continue;
      if (v.anim < 0) v.anim = 0;
      v.anim += dt * 3;
      const k = Math.min(1, v.anim), h = grp.userData.home;
      grp.position.set(lerp(h.x, disp.x, k), h.y + Math.sin(k * Math.PI) * 0.3 + k * 0.2, lerp(h.z, disp.z, k));
      grp.scale.setScalar(Math.max(0.001, 1 - k));
      if (k >= 1) grp.visible = false;
    }

    // couch glow when it is the goal
    const glow = s.stage === 1 && !s.stand ? (Math.sin(time * 4) * 0.5 + 0.5) * 0.35 : 0;
    couchCushion.emissive.setRGB(glow, glow * 0.8, glow * 0.3);

    // goal marker
    let mt = null;
    if (s.stage === 0) {
      let bd = Infinity;
      for (const it of s.items) if (it.kind === "toy" && !it.taken) { const d = (it.x - p.x) ** 2 + (it.z - p.z) ** 2; if (d < bd) { bd = d; mt = [it.x * MM, it.y * MM + 0.45, it.z * MM]; } }
    } else if (s.stage === 1) mt = [-3.5, 0.95, -4.75];
    else if (s.stage === 2) mt = [-3.15, 0.85, -2.7];
    else if (s.stage === 3 && !s.walk) mt = [MOM.x * MM, 1.62, MOM.z * MM];
    else if (s.stage === 4) mt = [7.6, 1.2, 3.5];
    marker.visible = !!mt && !s.over;
    if (mt) { marker.position.set(mt[0], mt[1] + Math.sin(time * 3) * 0.05, mt[2]); marker.rotation.y = time * 2; }

    // Mama
    momOpen = damp(momOpen, s.stage === 3 && !s.walk ? 1 : 0, 3, dt);
    momArmL.rotation.x = lerp(-0.15, -1.25, momOpen); momArmR.rotation.x = momArmL.rotation.x;
    momArmL.rotation.z = lerp(0.15, 0.45, momOpen); momArmR.rotation.z = -momArmL.rotation.z;
    const toPip = Math.atan2(disp.x - mom.position.x, disp.z - mom.position.z) - mom.rotation.y;
    momHead.rotation.y = damp(momHead.rotation.y, clamp(Math.atan2(Math.sin(toPip), Math.cos(toPip)), -1.1, 1.1), 4, dt);

    // cat
    const c = s.cat;
    disp.cx = damp(disp.cx, c.x * MM, 18, dt); disp.cz = damp(disp.cz, c.z * MM, 18, dt);
    if (c.moving > 0) { let a = Math.atan2(c.fx, c.fz) - disp.cface; a = Math.atan2(Math.sin(a), Math.cos(a)); disp.cface += a * (1 - Math.exp(-8 * dt)); disp.cphase += dt * c.moving * 0.8; }
    cat.position.set(disp.cx, c.moving > 0 ? Math.abs(Math.sin(disp.cphase)) * 0.02 : 0, disp.cz);
    cat.rotation.y = disp.cface;
    tail.rotation.z = Math.sin(time * 3) * 0.4;

    // confetti
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i];
      f.life -= dt; f.v.y -= 4.5 * dt; f.p.position.addScaledVector(f.v, dt); f.p.rotation.x += f.spin * dt; f.p.rotation.y += f.spin * dt;
      if (f.p.position.y < 0.015) { f.p.position.y = 0.015; f.v.set(0, 0, 0); }
      if (f.life <= 0) { scene.remove(f.p); f.p.material.dispose(); fx.splice(i, 1); }
    }

    // camera: behind Pip at toddler height
    const standing = p.pose === "stand";
    const th = standing ? 0.58 : 0.3, dist = standing ? 2.3 : 1.85;
    camTarget.set(damp(camTarget.x, disp.x, 10, dt), damp(camTarget.y, th, 4, dt), damp(camTarget.z, disp.z, 10, dt));
    const cp = Math.cos(view.pitch);
    let x = camTarget.x + Math.sin(view.yaw) * cp * dist, y = camTarget.y + Math.sin(view.pitch) * dist, z = camTarget.z + Math.cos(view.yaw) * cp * dist;
    const hw = W / 2 - 0.15, hd = D / 2 - 0.15;
    x = clamp(x, -hw, hw); z = clamp(z, -hd, hd); y = clamp(y, 0.12, H - 0.2);
    camera.position.set(x, y, z);
    camera.lookAt(camTarget);

    renderer.render(scene, camera);
  }

  // Screen position of a point above Pip, Mama or the cat (for speech bubbles). null when behind the camera.
  const tmp = new THREE.Vector3();
  function screenPos(who, s) {
    if (who === "mom") tmp.set(MOM.x * MM, 1.45, MOM.z * MM);
    else if (who === "cat") tmp.set(disp.cx, 0.6, disp.cz);
    else tmp.set(disp.x, s.p.pose === "stand" ? 0.85 : 0.6, disp.z);
    tmp.project(camera);
    if (tmp.z >= 1) return null;
    return { x: (tmp.x * 0.5 + 0.5), y: (-tmp.y * 0.5 + 0.5) };
  }
  function reset() { disp.init = false; }

  resize();
  return { draw, burst, resize, screenPos, reset };
}
