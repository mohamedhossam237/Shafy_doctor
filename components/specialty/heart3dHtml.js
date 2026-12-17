// Self-contained three.js page for the interactive 3D heart (rendered in a sandboxed iframe).
// parent → page: {type:'state', problems:[{region,severity,label}], selected:'lv'}
// page → parent: {type:'ready'} | {type:'select', region} | {type:'error', message}

export const HEART_3D_HTML = String.raw`<!DOCTYPE html>
<html lang="ar"><head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<style>
  html,body{margin:0;height:100%;overflow:hidden;background:radial-gradient(circle at 50% 40%,#2b0f1b,#0f0a14 70%);font-family:system-ui,sans-serif;-webkit-user-select:none;user-select:none}
  #c{width:100%;height:100%;display:block;touch-action:none}
  .bar{position:absolute;left:6px;right:6px;bottom:6px;display:flex;flex-wrap:wrap;gap:5px;justify-content:center;direction:rtl}
  button{border:0;border-radius:9px;padding:6px 9px;font-size:11.5px;font-weight:800;background:rgba(255,255,255,.14);color:#e2e8f0;cursor:pointer}
  button.on{background:#be123c;color:#fff}
  #tip{position:absolute;top:8px;right:8px;max-width:60%;direction:rtl;background:rgba(15,10,20,.82);color:#fff;border-radius:10px;padding:7px 10px;font-size:12px;font-weight:700;line-height:1.6;display:none;border:1px solid rgba(255,255,255,.15)}
  #msg{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#94a3b8;font-size:13px;font-weight:700;text-align:center;padding:20px}
</style></head><body>
<canvas id="c"></canvas>
<div id="msg">جاري تحميل مجسم القلب…</div>
<div id="tip"></div>
<div class="bar">
  <button data-view="front" class="on">أمامي</button><button data-view="back">خلفي</button><button data-view="left">يمين المريض</button><button data-view="right">يسار المريض</button>
  <button id="xray">شفاف</button><button id="spin">دوران</button>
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
const NAMES = { lv:'البطين الأيسر', rv:'البطين الأيمن', la:'الأذين الأيسر', ra:'الأذين الأيمن', septum:'الحاجز', aorta:'الأبهر', pa:'الشريان الرئوي', mitral:'الصمام الميترالي', aortic:'الصمام الأورطي', tricuspid:'الصمام ثلاثي الشرفات', pulmonic:'الصمام الرئوي', lad:'LAD', lcx:'LCx', rca:'RCA' };
const SEV = { mild: 0xf59e0b, moderate: 0xf97316, severe: 0xdc2626 };
const BASE = { lv:0xb91c3c, rv:0xe0526d, la:0xa3354d, ra:0xc9485f, septum:0x8f2a45, aorta:0xd4546a, pa:0x5b7fb5, mitral:0xf4d9a8, aortic:0xf4d9a8, tricuspid:0xf4d9a8, pulmonic:0xf4d9a8, lad:0xf59e0b, lcx:0xeab308, rca:0xfacc15 };

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
camera.position.set(0, 0.3, 6.4);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.enablePan = false; controls.minDistance = 3; controls.maxDistance = 10; controls.target.set(0, 0.2, 0);
scene.add(new THREE.AmbientLight(0xffffff, 0.75));
const key = new THREE.DirectionalLight(0xffffff, 1.1); key.position.set(3, 4, 5); scene.add(key);
const rim = new THREE.DirectionalLight(0xff9db0, 0.5); rim.position.set(-4, 1, -3); scene.add(rim);

const heart = new THREE.Group(); scene.add(heart);
const regions = {}; // name -> { meshes: [], anchor: Vector3 }
const pickables = [];
let xray = false;

function reg(name, mesh, anchor) {
  mesh.userData.region = name;
  heart.add(mesh); pickables.push(mesh);
  (regions[name] ||= { meshes: [], anchor: anchor || mesh.position.clone() }).meshes.push(mesh);
}
function mat(name, opacity = 0.9) {
  return new THREE.MeshStandardMaterial({ color: BASE[name], roughness: 0.45, metalness: 0.05, transparent: true, opacity, emissive: 0x000000 });
}
function ellipsoid(name, pos, scale, rotZ = 0, opacity = 0.9) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat(name, opacity));
  m.position.set(...pos); m.scale.set(...scale); m.rotation.z = rotZ;
  reg(name, m, new THREE.Vector3(...pos)); return m;
}
function tube(name, pts, radius, opacity = 0.92, noDepth = false) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, radius, 14, false), mat(name, opacity));
  if (noDepth) { m.material.depthTest = false; m.renderOrder = 3; }
  reg(name, m, curve.getPoint(0.5)); return m;
}
function ring(name, pos, rotX, radius = 0.24) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.06, 16, 36), mat(name, 1));
  m.position.set(...pos); m.rotation.x = rotX; m.material.depthTest = false; m.renderOrder = 2;
  reg(name, m, new THREE.Vector3(...pos)); return m;
}

// Chambers (patient's left = viewer's right)
ellipsoid('septum', [-0.02, -0.35, 0.1], [0.12, 1.15, 0.65], 0.35, 0.85);
ellipsoid('lv', [0.58, -0.32, 0], [0.9, 1.3, 0.9], 0.45);
ellipsoid('rv', [-0.6, -0.38, 0.42], [0.8, 1.15, 0.7], 0.25);
ellipsoid('ra', [-1.05, 0.38, -0.05], [0.7, 0.8, 0.7], 0);
ellipsoid('la', [0.38, 0.7, -0.68], [0.7, 0.6, 0.6], 0);
// Great vessels
tube('aorta', [[0.1,0.7,0.1],[0.1,1.4,0.1],[0.4,1.9,0],[0.9,1.8,-0.1],[1.2,1.2,-0.3],[1.25,0.3,-0.45]], 0.2);
tube('pa', [[-0.25,0.45,0.6],[-0.25,1.2,0.6],[-0.1,1.65,0.4]], 0.19);
{ const m = new THREE.Mesh(new THREE.CylinderGeometry(0.17,0.17,1,24), mat('ra', 0.9)); m.position.set(-1.05,1.3,0); heart.add(m); }
{ const m = new THREE.Mesh(new THREE.CylinderGeometry(0.17,0.17,0.9,24), mat('ra', 0.9)); m.position.set(-1.05,-0.45,0); heart.add(m); }
// Valves
ring('aortic', [0.12, 0.68, 0.12], Math.PI / 2, 0.2);
ring('pulmonic', [-0.25, 0.5, 0.6], Math.PI / 2, 0.2);
ring('mitral', [0.48, 0.18, -0.2], Math.PI / 2.4, 0.26);
ring('tricuspid', [-0.78, 0.02, 0.2], Math.PI / 2.4, 0.26);
// Coronary arteries (always drawn on top so a lesion can't be hidden)
tube('lad', [[0.2,0.7,0.65],[0.1,0.2,0.88],[0.05,-0.5,0.88],[0.1,-1.25,0.7]], 0.05, 1, true);
tube('lcx', [[0.2,0.7,0.65],[0.7,0.65,0.35],[1.15,0.3,-0.2],[1.15,-0.3,-0.55]], 0.05, 1, true);
tube('rca', [[-0.15,0.7,0.65],[-0.8,0.5,0.75],[-1.25,0.0,0.5],[-1.1,-0.7,0.42],[-0.7,-1.1,0.25]], 0.05, 1, true);

// Problem markers
const markers = new THREE.Group(); heart.add(markers);
let problems = [], selected = '', spin = false;
const tip = document.getElementById('tip');

function applyState() {
  for (const [name, r] of Object.entries(regions)) {
    const worst = problems.filter((p) => p.region === name).sort((a, b) => ['mild','moderate','severe'].indexOf(b.severity) - ['mild','moderate','severe'].indexOf(a.severity))[0];
    for (const m of r.meshes) {
      m.material.color.setHex(worst ? SEV[worst.severity] : BASE[name]);
      m.material.emissive.setHex(name === selected ? 0x444444 : worst ? SEV[worst.severity] : 0x000000);
      m.material.emissiveIntensity = name === selected ? 0.9 : worst ? 0.35 : 0;
    }
  }
  markers.clear();
  for (const p of problems) {
    const r = regions[p.region]; if (!r) continue;
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 16), new THREE.MeshBasicMaterial({ color: SEV[p.severity] || 0xdc2626, depthTest: false, transparent: true, opacity: 0.95 }));
    s.position.copy(r.anchor).add(new THREE.Vector3(0, 0.05, 0.55)); s.renderOrder = 5; s.userData.marker = true;
    markers.add(s);
  }
  const here = problems.filter((p) => p.region === selected);
  if (selected) {
    tip.style.display = 'block';
    tip.innerHTML = '<b>' + (NAMES[selected] || selected) + '</b>' + (here.length ? '<br>' + here.map((p) => '• ' + p.label).join('<br>') : '<br><span style="color:#94a3b8">لا توجد مشاكل مسجلة</span>');
  } else tip.style.display = 'none';
}

const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
let down = null;
canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
  const rc = canvas.getBoundingClientRect();
  ptr.set(((e.clientX - rc.left) / rc.width) * 2 - 1, -((e.clientY - rc.top) / rc.height) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  // Opaque-looking priority: valves/coronaries (drawn on top) first, then chambers.
  const hits = ray.intersectObjects(pickables, false);
  const prio = { valve: 0, coronary: 0 };
  const rank = (n) => (['mitral','aortic','tricuspid','pulmonic','lad','lcx','rca'].includes(n) ? 0 : 1);
  hits.sort((a, b) => rank(a.object.userData.region) - rank(b.object.userData.region) || a.distance - b.distance);
  const region = hits[0]?.object.userData.region || '';
  selected = region === selected ? '' : region;
  applyState(); post({ type: 'select', region: selected });
});

document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => {
  const v = { front: [0,0.3,6.4], back: [0,0.3,-6.4], left: [-6.4,0.3,0], right: [6.4,0.3,0] }[b.dataset.view];
  camera.position.set(...v); controls.update();
  document.querySelectorAll('[data-view]').forEach((x) => x.classList.toggle('on', x === b));
}));
document.getElementById('xray').addEventListener('click', (e) => {
  xray = !xray; e.target.classList.toggle('on', xray);
  for (const m of pickables) if (!['lad','lcx','rca','mitral','aortic','tricuspid','pulmonic'].includes(m.userData.region)) m.material.opacity = xray ? 0.28 : (m.userData.region === 'septum' ? 0.85 : m.geometry.type === 'TubeGeometry' ? 0.92 : 0.9);
});
document.getElementById('spin').addEventListener('click', (e) => { spin = !spin; e.target.classList.toggle('on', spin); });

window.addEventListener('message', (e) => {
  let m = e.data; if (typeof m === 'string') { try { m = JSON.parse(m); } catch { return; } }
  if (m?.type === 'state') { problems = m.problems || []; selected = m.selected || ''; applyState(); }
});

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== w * renderer.getPixelRatio() || canvas.height !== h * renderer.getPixelRatio()) {
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
}
const t0 = performance.now();
renderer.setAnimationLoop(() => {
  resize();
  const t = (performance.now() - t0) / 1000;
  const beat = 1 + 0.025 * Math.max(0, Math.sin(t * 6)) ** 2;
  heart.scale.setScalar(beat);
  markers.children.forEach((s, i) => s.scale.setScalar(1 + 0.25 * Math.sin(t * 4 + i)));
  if (spin) heart.rotation.y += 0.006;
  controls.update(); renderer.render(scene, camera);
});
document.getElementById('msg').remove();
applyState();
post({ type: 'ready' });
</script></body></html>`;
