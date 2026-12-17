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
const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
const { ConvexGeometry } = await import('three/addons/geometries/ConvexGeometry.js');
const NAMES = { thyroid:'الغدة الدرقية (شكل تقريبي)', rlung:'الرئة اليمنى (الشعب الهوائية والأوعية)', llung:'الرئة اليسرى (الشعب الهوائية والأوعية)', heart:'القلب', liver:'الكبد', gallbladder:'المرارة', stomach:'المعدة', spleen:'الطحال (شكل تقريبي)', pancreas:'البنكرياس', rkidney:'الكلية اليمنى', lkidney:'الكلية اليسرى', intestine:'الأمعاء الدقيقة', colon:'القولون', bladder:'المثانة' };
const SEV = { resolved: 0x16a34a, mild: 0xf59e0b, moderate: 0xf97316, severe: 0xdc2626 };
const BASE = { thyroid:0xd98a3d, rlung:0x8fc1dd, llung:0x8fc1dd, heart:0xc93a56, liver:0x9a4531, gallbladder:0x5aa05a, stomach:0xe49aa0, spleen:0x7a3b8c, pancreas:0xe3b45a, rkidney:0xb2503f, lkidney:0xb2503f, intestine:0xe8a2a8, colon:0xc08a63, bladder:0xe3d078 };
const BIG = ['rlung','llung','liver','intestine','colon'];
const SMALL = ['thyroid','gallbladder','pancreas','spleen','rkidney','lkidney','bladder','heart','stomach'];

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
camera.position.set(0, 0.3, 8.6);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.enablePan = false; controls.minDistance = 3.5; controls.maxDistance = 13; controls.target.set(0, 0.3, 0);
scene.add(new THREE.AmbientLight(0xffffff, 0.8));
const key = new THREE.DirectionalLight(0xffffff, 1.0); key.position.set(3, 4, 5); scene.add(key);
const rim = new THREE.DirectionalLight(0xa5b4fc, 0.5); rim.position.set(-4, 1, -3); scene.add(rim);

const body = new THREE.Group(); scene.add(body);
const regions = {}; const pickables = [];
const markers = new THREE.Group(); body.add(markers);
let problems = [], selected = '', spin = false, shellOn = true, xray = false, shell = null;
const tip = document.getElementById('tip');
const order = ['resolved', 'mild', 'moderate', 'severe'];

function register(name, mesh) {
  mesh.userData.organ = name; pickables.push(mesh);
  const r = (regions[name] ||= { meshes: [], box: new THREE.Box3() });
  r.meshes.push(mesh); r.box.union(new THREE.Box3().setFromObject(mesh));
}
function setupModel(buffer) {
  new GLTFLoader().parse(buffer, '', (gltf) => {
    const root = gltf.scene; body.add(root);
    const all = new THREE.Box3();
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.computeVertexNormals();
      const name = o.name;
      if (name.startsWith('_ctx_')) {
        o.material = new THREE.MeshStandardMaterial({ color: 0xc77d86, roughness: 0.6, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide });
        o.raycast = () => {}; return;
      }
      if (!BASE[name]) return;
      const big = BIG.includes(name);
      const lung = name.endsWith('lung');
      o.material = new THREE.MeshStandardMaterial({ color: BASE[name], roughness: 0.5, metalness: 0.03, side: THREE.DoubleSide, transparent: !lung, opacity: lung ? 1 : 0.92, emissive: 0x000000 });
      o.renderOrder = 2;
      register(name, o);
      if (lung) {
        // The source data only has the bronchial/vascular tree of each lung: add a translucent envelope (convex hull) so the lung volume is visible and clickable.
        const p = o.geometry.attributes.position, step = Math.max(1, Math.floor(p.count / 4000)), pts = [];
        for (let i = 0; i < p.count; i += step) pts.push(new THREE.Vector3().fromBufferAttribute(p, i));
        const hull = new THREE.Mesh(new ConvexGeometry(pts), new THREE.MeshStandardMaterial({ color: BASE[name], roughness: 0.6, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, emissive: 0x000000 }));
        hull.renderOrder = 1; root.add(hull); register(name, hull);
      }
      all.union(new THREE.Box3().setFromObject(o));
    });
    // Decorative torso shell sized from the organs (the source data has no skin surface).
    const sz = all.getSize(new THREE.Vector3()), c = all.getCenter(new THREE.Vector3());
    const radius = sz.x / 2 + 0.25;
    shell = new THREE.Mesh(new THREE.CapsuleGeometry(radius, Math.max(0.1, sz.y - radius * 0.6), 8, 40),
      new THREE.MeshStandardMaterial({ color: 0x9aa7ff, transparent: true, opacity: 0.09, side: THREE.DoubleSide, depthWrite: false }));
    shell.scale.z = (sz.z / 2 + 0.3) / radius; shell.position.set(c.x, c.y + 0.1, c.z); shell.raycast = () => {}; shell.visible = shellOn;
    body.add(shell);
    document.getElementById('msg')?.remove();
    applyState();
  }, () => { document.getElementById('msg').textContent = 'تعذر قراءة نموذج الجسم.'; post({ type: 'error', message: 'parse failed' }); });
}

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
    const c = r.box.getCenter(new THREE.Vector3()); s.position.set(c.x, c.y, r.box.max.z + 0.2); s.renderOrder = 5; markers.add(s);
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
  const hits = ray.intersectObjects(pickables, false);
  let hit = hits[0];
  // Small organs hiding behind a big one (kidneys behind the intestine, heart behind a lung…) win when they are close behind.
  const small = hits.find((h) => SMALL.includes(h.object.userData.organ) && hits[0] && h.distance <= hits[0].distance + 2);
  if (small && BIG.includes(hits[0].object.userData.organ)) hit = small;
  const organ = hit?.object.userData.organ || '';
  selected = organ === selected ? '' : organ;
  applyState(); post({ type: 'select', organ: selected });
});

document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => {
  const v = { front: [0,0.3,8.6], back: [0,0.3,-8.6], left: [-8.6,0.3,0], right: [8.6,0.3,0] }[b.dataset.view];
  camera.position.set(...v); controls.update();
  document.querySelectorAll('[data-view]').forEach((x) => x.classList.toggle('on', x === b));
}));
document.getElementById('shell').addEventListener('click', (e) => { shellOn = !shellOn; if (shell) shell.visible = shellOn; e.target.classList.toggle('on', shellOn); });
document.getElementById('spin').addEventListener('click', (e) => { spin = !spin; e.target.classList.toggle('on', spin); });
window.addEventListener('message', (e) => {
  let m = e.data; if (typeof m === 'string') { try { m = JSON.parse(m); } catch { return; } }
  if (m?.type === 'model' && m.buffer) { setupModel(m.buffer); }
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
post({ type: 'ready' });
</script></body></html>`;
