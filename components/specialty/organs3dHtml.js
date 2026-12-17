// Self-contained three.js page for the interactive 3D body (internal-medicine workspace).
// parent → page: {type:'state', problems:[{organ,severity,label}], selected:'liver'}
// page → parent: {type:'ready'} | {type:'select', organ} | {type:'error', message}

export const ORGANS_3D_HTML = String.raw`<!DOCTYPE html>
<html lang="ar"><head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<style>
  html,body{margin:0;height:100%;overflow:hidden;background:radial-gradient(circle at 50% 40%,#1c1a45,#0b0a1c 72%);font-family:system-ui,sans-serif;-webkit-user-select:none;user-select:none}
  #c{width:100%;height:100%;display:block;touch-action:none}
  .bar{position:absolute;left:6px;right:6px;bottom:6px;display:flex;flex-wrap:wrap;gap:5px;justify-content:center;direction:rtl}
  button{border:0;border-radius:9px;padding:6px 9px;font-size:11.5px;font-weight:800;background:rgba(255,255,255,.14);color:#e2e8f0;cursor:pointer}
  button.on{background:#4338ca;color:#fff}
  #tip{position:absolute;top:8px;right:8px;max-width:60%;direction:rtl;background:rgba(11,10,28,.85);color:#fff;border-radius:10px;padding:7px 10px;font-size:12px;font-weight:700;line-height:1.6;display:none;border:1px solid rgba(255,255,255,.15)}
  #msg{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#94a3b8;font-size:13px;font-weight:700;text-align:center;padding:20px}
</style></head><body>
<canvas id="c"></canvas>
<div id="msg">جاري تحميل المجسم…</div>
<div id="tip"></div>
<div class="bar">
  <button data-view="front" class="on">أمامي</button><button data-view="back">خلفي</button><button data-view="left">يمين المريض</button><button data-view="right">يسار المريض</button>
  <button id="shell" class="on">الجسم</button><button id="spin">دوران</button>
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
const NAMES = { thyroid:'الغدة الدرقية', rlung:'الرئة اليمنى', llung:'الرئة اليسرى', heart:'القلب', liver:'الكبد', gallbladder:'المرارة', stomach:'المعدة', spleen:'الطحال', pancreas:'البنكرياس', rkidney:'الكلية اليمنى', lkidney:'الكلية اليسرى', intestine:'الأمعاء الدقيقة', colon:'القولون', bladder:'المثانة' };
const SEV = { mild: 0xf59e0b, moderate: 0xf97316, severe: 0xdc2626 };
const BASE = { thyroid:0xd98a3d, rlung:0x7ab7d9, llung:0x7ab7d9, heart:0xc93a56, liver:0x8b3a2a, gallbladder:0x5aa05a, stomach:0xe49aa0, spleen:0x7a3b8c, pancreas:0xe3b45a, rkidney:0xa8453a, lkidney:0xa8453a, intestine:0xe8a2a8, colon:0xb97a57, bladder:0xe3d078 };

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
camera.position.set(0, 0.3, 8.2);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.enablePan = false; controls.minDistance = 3.5; controls.maxDistance = 12; controls.target.set(0, 0.3, 0);
scene.add(new THREE.AmbientLight(0xffffff, 0.8));
const key = new THREE.DirectionalLight(0xffffff, 1.0); key.position.set(3, 4, 5); scene.add(key);
const rim = new THREE.DirectionalLight(0xa5b4fc, 0.5); rim.position.set(-4, 1, -3); scene.add(rim);

const body = new THREE.Group(); scene.add(body);
const regions = {}; const pickables = [];
function reg(name, mesh, anchor) {
  mesh.userData.organ = name; body.add(mesh); pickables.push(mesh);
  (regions[name] ||= { meshes: [], anchor: anchor || mesh.position.clone() }).meshes.push(mesh);
}
const mat = (name) => new THREE.MeshStandardMaterial({ color: BASE[name], roughness: 0.5, metalness: 0.03, emissive: 0x000000, transparent: true, opacity: 0.95 });
function blob(name, pos, scale, rot = [0,0,0]) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), mat(name));
  m.position.set(...pos); m.scale.set(...scale); m.rotation.set(...rot);
  reg(name, m, new THREE.Vector3(...pos)); return m;
}
function tube(name, pts, radius, closed = false) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed);
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 96, radius, 12, closed), mat(name));
  reg(name, m, curve.getPoint(0.5)); return m;
}

// Torso shell + neck (decorative, not clickable)
const shellMat = new THREE.MeshStandardMaterial({ color: 0x9aa7ff, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false });
const shell = new THREE.Group();
const torso = new THREE.Mesh(new THREE.CapsuleGeometry(1.3, 2.3, 8, 40), shellMat); torso.scale.z = 0.55; torso.position.y = 0.2; shell.add(torso);
const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.9, 24), shellMat); neck.position.y = 2.65; shell.add(neck);
body.add(shell);

// Organs (patient's right = viewer's left)
blob('thyroid', [-0.14, 2.4, 0.16], [0.14, 0.12, 0.1]); blob('thyroid', [0.14, 2.4, 0.16], [0.14, 0.12, 0.1]);
blob('rlung', [-0.72, 1.25, 0.0], [0.56, 0.95, 0.5], [0, 0, 0.08]);
blob('llung', [0.78, 1.25, 0.0], [0.5, 0.95, 0.5], [0, 0, -0.08]);
blob('heart', [0.2, 0.95, 0.3], [0.34, 0.42, 0.3], [0, 0, -0.4]);
blob('liver', [-0.62, 0.2, 0.2], [0.85, 0.42, 0.42], [0, 0, 0.12]);
blob('gallbladder', [-0.38, -0.08, 0.5], [0.1, 0.16, 0.1]);
blob('stomach', [0.5, 0.25, 0.28], [0.42, 0.36, 0.3], [0, 0, 0.5]);
blob('spleen', [1.0, 0.35, -0.12], [0.14, 0.32, 0.16]);
blob('pancreas', [0.05, -0.02, 0.0], [0.7, 0.1, 0.12], [0, 0, 0.1]);
blob('rkidney', [-0.5, -0.1, -0.38], [0.17, 0.28, 0.14]);
blob('lkidney', [0.5, -0.1, -0.38], [0.17, 0.28, 0.14]);
blob('intestine', [0, -0.78, 0.18], [0.62, 0.5, 0.3]);
tube('colon', [[-0.88,-1.25,0.2],[-0.9,-0.35,0.25],[-0.85,0.05,0.2],[-0.1,0.12,0.32],[0.8,0.05,0.2],[0.9,-0.4,0.25],[0.88,-1.25,0.2],[0.4,-1.38,0.25],[-0.4,-1.38,0.25]], 0.1, true);
blob('bladder', [0, -1.62, 0.12], [0.24, 0.22, 0.2]);

const markers = new THREE.Group(); body.add(markers);
let problems = [], selected = '', spin = false, shellOn = true;
const tip = document.getElementById('tip');
const order = ['mild', 'moderate', 'severe'];

function applyState() {
  for (const [name, r] of Object.entries(regions)) {
    const worst = problems.filter((p) => p.organ === name).sort((a, b) => order.indexOf(b.severity) - order.indexOf(a.severity))[0];
    for (const m of r.meshes) {
      m.material.color.setHex(worst ? SEV[worst.severity] : BASE[name]);
      m.material.emissive.setHex(name === selected ? 0x555555 : worst ? SEV[worst.severity] : 0x000000);
      m.material.emissiveIntensity = name === selected ? 0.9 : worst ? 0.35 : 0;
    }
  }
  markers.clear();
  for (const p of problems) {
    const r = regions[p.organ]; if (!r) continue;
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 16), new THREE.MeshBasicMaterial({ color: SEV[p.severity] || 0xdc2626, depthTest: false, transparent: true, opacity: 0.95 }));
    s.position.copy(r.anchor).add(new THREE.Vector3(0, 0.05, 0.6)); s.renderOrder = 5; markers.add(s);
  }
  const here = problems.filter((p) => p.organ === selected);
  if (selected) {
    tip.style.display = 'block';
    tip.innerHTML = '<b>' + (NAMES[selected] || selected) + '</b>' + (here.length ? '<br>' + here.map((p) => '• ' + p.label).join('<br>') : '<br><span style="color:#94a3b8">لا توجد مشاكل مسجلة</span>');
  } else tip.style.display = 'none';
}

const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(); let down = null;
canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
  const rc = canvas.getBoundingClientRect();
  ptr.set(((e.clientX - rc.left) / rc.width) * 2 - 1, -((e.clientY - rc.top) / rc.height) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  const hit = ray.intersectObjects(pickables, false)[0];
  const organ = hit?.object.userData.organ || '';
  selected = organ === selected ? '' : organ;
  applyState(); post({ type: 'select', organ: selected });
});

document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => {
  const v = { front: [0,0.3,8.2], back: [0,0.3,-8.2], left: [-8.2,0.3,0], right: [8.2,0.3,0] }[b.dataset.view];
  camera.position.set(...v); controls.update();
  document.querySelectorAll('[data-view]').forEach((x) => x.classList.toggle('on', x === b));
}));
document.getElementById('shell').addEventListener('click', (e) => { shellOn = !shellOn; shell.visible = shellOn; e.target.classList.toggle('on', shellOn); });
document.getElementById('spin').addEventListener('click', (e) => { spin = !spin; e.target.classList.toggle('on', spin); });
window.addEventListener('message', (e) => {
  let m = e.data; if (typeof m === 'string') { try { m = JSON.parse(m); } catch { return; } }
  if (m?.type === 'state') { problems = m.problems || []; selected = m.selected || ''; applyState(); }
});

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight, pr = renderer.getPixelRatio();
  if (canvas.width !== Math.round(w * pr) || canvas.height !== Math.round(h * pr)) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
}
const t0 = performance.now();
renderer.setAnimationLoop(() => {
  resize();
  const t = (performance.now() - t0) / 1000;
  markers.children.forEach((s, i) => s.scale.setScalar(1 + 0.25 * Math.sin(t * 4 + i)));
  if (spin) body.rotation.y += 0.006;
  controls.update(); renderer.render(scene, camera);
});
document.getElementById('msg').remove();
applyState();
post({ type: 'ready' });
</script></body></html>`;
