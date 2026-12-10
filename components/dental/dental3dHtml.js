// Self-contained three.js page for the 3D dental chart (rendered in a WebView).
// RN → page:  {type:'state', teeth:{fdi:{finding,color}}, selected:'36'}
// page → RN:  {type:'ready'} | {type:'select', tooth:'36', surface:'O'} | {type:'error', message}

export const DENTAL_3D_HTML = String.raw`<!DOCTYPE html>
<html lang="ar"><head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<style>
  html,body{margin:0;height:100%;overflow:hidden;background:#0f172a;font-family:system-ui,sans-serif;-webkit-user-select:none;user-select:none}
  #c{width:100%;height:100%;display:block;touch-action:none}
  .bar{position:absolute;left:6px;right:6px;display:flex;flex-wrap:wrap;gap:5px;justify-content:center;direction:rtl}
  #top{top:6px} #bottom{bottom:6px}
  button{border:0;border-radius:9px;padding:6px 9px;font-size:11.5px;font-weight:800;background:rgba(255,255,255,.14);color:#e2e8f0}
  button.on{background:#0891b2;color:#fff}
  #msg{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#94a3b8;font-size:13px;font-weight:700;text-align:center;padding:20px}
</style>
</head><body>
<canvas id="c"></canvas>
<div id="msg">جاري تحميل المجسم ثلاثي الأبعاد…</div>
<div class="bar" id="top">
  <button data-jaw="both" class="on">الفكين</button><button data-jaw="upper">العلوي</button><button data-jaw="lower">السفلي</button>
  <button id="open">فتح الفك</button><button id="labels" class="on">الأرقام</button><button id="gums">اللثة: عادية</button>
</div>
<div class="bar" id="bottom">
  <button data-view="front">أمامي</button><button data-view="top">من فوق</button><button data-view="bottom">من تحت</button>
  <button data-view="right">يمين</button><button data-view="left">شمال</button>
</div>
<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/"}}</script>
<script type="module">
const post = (m) => { try { window.parent.postMessage(m, '*'); } catch (e) {} };
window.onerror = (m) => { post({ type: 'error', message: String(m) }); };
let THREE, OrbitControls;
try {
  THREE = await import('three');
  ({ OrbitControls } = await import('three/addons/controls/OrbitControls.js'));
} catch (e) {
  document.getElementById('msg').textContent = 'تعذر تحميل المجسم. تأكد من الاتصال بالإنترنت.';
  post({ type: 'error', message: 'load failed' });
  throw e;
}
document.getElementById('msg').remove();

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
const scene = new THREE.Scene();
scene.background = new THREE.Color('#0f172a');
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 500);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.minDistance = 25; controls.maxDistance = 140; controls.target.set(0, 1, -8);
scene.add(new THREE.HemisphereLight(0xffffff, 0x334155, 1.1));
const key = new THREE.DirectionalLight(0xffffff, 1.4); key.position.set(20, 40, 60); scene.add(key);
const fill = new THREE.DirectionalLight(0xbfdbfe, 0.5); fill.position.set(-30, -20, -40); scene.add(fill);

// Tooth dimensions by position 1..8 (mesiodistal width, crown height, root length, buccolingual depth)
const DIM = { 1: [8.5, 10, 13, 7], 2: [6.6, 9, 13, 6.2], 3: [7.6, 10, 17, 7.8], 4: [7, 8, 14, 9], 5: [6.8, 7.6, 14, 8.8], 6: [10.3, 7.4, 13, 11], 7: [9.5, 7, 12.5, 10.5], 8: [8.8, 6.6, 11, 10] };
const LOWER_SCALE = { 1: 0.62, 2: 0.7, 3: 0.92, 4: 1, 5: 1, 6: 1.08, 7: 1.05, 8: 1 };

function crownGeometry(pos, w, h, d) {
  let g;
  if (pos <= 2) { g = new THREE.BoxGeometry(w, h, d * 0.55, 3, 4, 2); }
  else if (pos === 3) { g = new THREE.ConeGeometry(w / 2, h, 14, 4); g.scale(1, 1, d / w); }
  else { g = new THREE.CylinderGeometry(w / 2, w / 2.3, h, 18, 3); g.scale(1, 1, d / w); }
  const p = g.attributes.position; const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { // round off corners a little
    v.fromBufferAttribute(p, i);
    if (pos <= 2) { const t = (v.y + h / 2) / h; v.x *= 0.82 + 0.18 * t; v.z *= 0.6 + 0.4 * (1 - t); }
    if (pos >= 4 && v.y > h / 2 - 0.01) { v.y += Math.sin(v.x * 1.3) * Math.cos(v.z * 1.3) * 0.7; }
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

const jaws = { upper: new THREE.Group(), lower: new THREE.Group() };
scene.add(jaws.upper, jaws.lower);
const teeth = new Map(); // fdi -> {group, crown, root, mat, label, upper, pos}
const pickables = [];

function archPoint(t, upper) { // t in [-1,1], 0 = midline
  const W = upper ? 27 : 24; const D = upper ? 26 : 23;
  return new THREE.Vector3(t * W, 0, -D * t * t);
}

// Parameter t at which the arch (from the midline) reaches arc length len.
const ARC = { upper: [], lower: [] };
for (const u of [true, false]) {
  let L = 0, prev = archPoint(0, u); const tab = ARC[u ? 'upper' : 'lower'];
  for (let i = 1; i <= 600; i++) { const t = i / 300; const p = archPoint(t, u); L += p.distanceTo(prev); prev = p; tab.push([L, t]); }
}
function tAtLength(len, upper) {
  const tab = ARC[upper ? 'upper' : 'lower'];
  for (const [L, t] of tab) if (L >= len) return t;
  return tab[tab.length - 1][1];
}
let maxT = { upper: 0, lower: 0 };

function labelSprite(text) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 40;
  const x = c.getContext('2d'); x.font = 'bold 26px system-ui'; x.fillStyle = '#e2e8f0'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 32, 21);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
  s.scale.set(4.4, 2.75, 1); return s;
}

for (const upper of [true, false]) {
  for (const side of [-1, 1]) { // -1 = patient's right (drawn on viewer's left)
    const q = upper ? (side < 0 ? 1 : 2) : (side < 0 ? 4 : 3);
    let acc = 0.5;
    for (let pos = 1; pos <= 8; pos++) {
      const s = upper ? 1 : LOWER_SCALE[pos];
      const [w0, h, r, d] = DIM[pos]; const w = w0 * s;
      acc += w / 2;
      const t = side * tAtLength(acc * 0.92, upper);
      const jk = upper ? 'upper' : 'lower'; maxT[jk] = Math.max(maxT[jk], Math.abs(t));
      const pt = archPoint(t, upper);
      const fdi = String(q) + pos;
      const group = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({ color: '#f3f1ea', roughness: 0.35, metalness: 0.05 });
      const crown = new THREE.Mesh(crownGeometry(pos, w, h, d * s), mat);
      crown.position.y = h / 2;
      const rootMat = new THREE.MeshStandardMaterial({ color: '#e7dcc4', roughness: 0.6, transparent: true, opacity: 1 });
      const root = new THREE.Mesh(new THREE.ConeGeometry(w / 2.6, r, 10), rootMat);
      root.rotation.x = Math.PI; root.position.y = -r / 2;
      const canal = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.2, r * 0.9, 8), new THREE.MeshBasicMaterial({ color: '#9333ea' }));
      canal.position.y = -r / 2; canal.visible = false;
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(w / 4, w / 5, r, 12, 6), new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.9, roughness: 0.25 }));
      screw.position.y = -r / 2; screw.visible = false;
      group.add(crown, root, canal, screw);
      const label = labelSprite(fdi); label.position.set(0, h * 0.55, d * s * 0.5 + 2.2); group.add(label);
      group.position.copy(pt); group.position.y = upper ? h + 0.3 : -h - 0.3; // crown tip on the bite plane
      // face outward along the arch normal
      const tan = archPoint(t + 0.01, upper).sub(archPoint(t - 0.01, upper)).normalize();
      group.rotation.y = Math.atan2(-tan.z, tan.x);
      if (upper) group.scale.y = -1; // upper crowns point down
      (upper ? jaws.upper : jaws.lower).add(group);
      crown.userData = { fdi, part: 'crown' }; root.userData = { fdi, part: 'root' };
      pickables.push(crown, root);
      teeth.set(fdi, { group, crown, root, rootMat, mat, canal, screw, label, upper, pos, side, h });
      acc += w / 2 + 0.25;
    }
  }
}

// Gums: a tube along each arch
const gumMats = [];
for (const upper of [true, false]) {
  const T = maxT[upper ? 'upper' : 'lower'] + 0.06;
  const pts = []; for (let i = 0; i <= 40; i++) pts.push(archPoint((i / 20 - 1) * T, upper));
  const curve = new THREE.CatmullRomCurve3(pts);
  const m = new THREE.MeshStandardMaterial({ color: '#e58f9e', roughness: 0.55, transparent: true, opacity: 1 });
  gumMats.push(m);
  const gum = new THREE.Mesh(new THREE.TubeGeometry(curve, 80, 5.2, 14, false), m);
  gum.scale.set(1, 0.85, 1); gum.position.y = upper ? 11.6 : -11.6;
  (upper ? jaws.upper : jaws.lower).add(gum);
}

let open = false;
function layoutJaws() {
  const gap = open ? 14 : 0.6;
  jaws.upper.position.y = gap / 2; jaws.lower.position.y = -gap / 2;
  jaws.upper.rotation.x = open ? -0.35 : 0; jaws.lower.rotation.x = open ? 0.25 : 0;
}
layoutJaws();

// ── State from RN ─────────────────────────────
let selected = '';
const MISSING = 'missing';
function applyState(state) {
  selected = state.selected || '';
  for (const [fdi, t] of teeth) {
    const s = (state.teeth || {})[fdi];
    const f = s && s.finding;
    t.group.visible = true;
    t.crown.visible = f !== MISSING; t.root.visible = f !== MISSING && f !== 'implant';
    t.canal.visible = f === 'root canal'; t.screw.visible = f === 'implant';
    let color = '#f3f1ea'; let metal = 0.05; let rough = 0.35;
    if (f && f !== 'sound') color = s.color || color;
    if (f === 'crown' || f === 'bridge') { metal = 0.55; rough = 0.2; }
    if (f === 'implant') { color = '#cbd5e1'; }
    t.mat.color.set(color); t.mat.metalness = metal; t.mat.roughness = rough;
    t.mat.emissive.set(fdi === selected ? '#0ea5e9' : '#000000');
    t.mat.emissiveIntensity = fdi === selected ? 0.22 : 0;
    if (f === MISSING) { t.group.visible = fdi === selected; t.crown.visible = fdi === selected; t.mat.transparent = true; t.mat.opacity = 0.25; }
    else { t.mat.transparent = false; t.mat.opacity = 1; }
  }
}
function onMessage(e) { if (e.source !== window.parent) return; try { const m = JSON.parse(e.data); if (m.type === 'state') applyState(m); if (m.type === 'focus') focusTooth(m.tooth); } catch (err) {} }
window.addEventListener('message', onMessage); document.addEventListener('message', onMessage);

function focusTooth(fdi) {
  const t = teeth.get(fdi); if (!t) return;
  const p = new THREE.Vector3(); t.crown.getWorldPosition(p);
  controls.target.copy(p);
}

// ── Picking & surface detection ───────────────
const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2();
let down = null;
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) { down = null; return; }
  down = null;
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(pickables.filter((m) => m.visible && m.parent.parent.visible), false)[0];
  if (!hit) { post({ type: 'select', tooth: '' }); return; }
  const { fdi, part } = hit.object.userData; const t = teeth.get(fdi);
  let surface = 'R';
  if (part === 'crown') {
    const n = hit.face.normal.clone(); // crown-local normal (group already handles mirroring)
    const ln = n.clone();
    if (ln.y > 0.65) surface = t.pos <= 3 ? 'I' : 'O';
    else if (Math.abs(ln.z) >= Math.abs(ln.x)) surface = ln.z > 0 ? 'B' : 'L';
    else {
      // +x in tooth space points along the arch towards the patient's left
      const towardsMid = t.side < 0 ? ln.x > 0 : ln.x < 0;
      surface = towardsMid ? 'M' : 'D';
    }
  }
  post({ type: 'select', tooth: fdi, surface });
});

// ── Controls ──────────────────────────────────
const $ = (s) => Array.from(document.querySelectorAll(s));
$('[data-jaw]').forEach((b) => b.onclick = () => {
  $('[data-jaw]').forEach((x) => x.classList.toggle('on', x === b));
  const j = b.dataset.jaw; jaws.upper.visible = j !== 'lower'; jaws.lower.visible = j !== 'upper';
});
document.getElementById('open').onclick = (e) => { open = !open; e.target.classList.toggle('on', open); layoutJaws(); };
let labelsOn = true;
document.getElementById('labels').onclick = (e) => { labelsOn = !labelsOn; e.target.classList.toggle('on', labelsOn); teeth.forEach((t) => { t.label.visible = labelsOn; }); };
const gumModes = [['عادية', 1, true], ['شفافة (الجذور)', 0.28, true], ['مخفية', 0, false]]; let gm = 0;
document.getElementById('gums').onclick = (e) => {
  gm = (gm + 1) % 3; const [label, op, vis] = gumModes[gm];
  e.target.textContent = 'اللثة: ' + label;
  gumMats.forEach((m) => { m.opacity = op; m.visible = vis; m.depthWrite = op === 1; });
};
const VIEWS = { front: [0, 0, 95], top: [0, 125, -14], bottom: [0, -125, -14], right: [-90, 5, -8], left: [90, 5, -8] };
function setView(v) { const p = VIEWS[v]; controls.target.set(0, 1, -8); camera.position.set(p[0], p[1], p[2]); controls.update(); }
$('[data-view]').forEach((b) => b.onclick = () => setView(b.dataset.view));
setView('front');

function resize() { const w = canvas.clientWidth, h = canvas.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
window.addEventListener('resize', resize); resize();
(function loop() { requestAnimationFrame(loop); controls.update(); renderer.render(scene, camera); })();
post({ type: 'ready' });
</script>
</body></html>`;

