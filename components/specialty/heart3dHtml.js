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
const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
const NAMES = { lv:'البطين الأيسر', rv:'البطين الأيمن', la:'الأذين الأيسر', ra:'الأذين الأيمن', septum:'الحاجز بين البطينين (تقريبي)', aorta:'الأبهر', pa:'الشريان الرئوي', mitral:'الصمام الميترالي', aortic:'الصمام الأورطي', tricuspid:'الصمام ثلاثي الشرفات', pulmonic:'الصمام الرئوي', lad:'LAD', lcx:'LCx', rca:'RCA' };
const SEV = { resolved: 0x16a34a, mild: 0xf59e0b, moderate: 0xf97316, severe: 0xdc2626 };
const BASE = { lv:0xb5384f, rv:0xd8667c, la:0xa04257, ra:0xc4586c, septum:0x8f2a45, aorta:0xd4546a, pa:0x6f93c9, mitral:0xf1d49a, aortic:0xf1d49a, tricuspid:0xf1d49a, pulmonic:0xf1d49a, lad:0xf5b83d, lcx:0xe8c547, rca:0xf7d154 };
const CHAMBER = ['lv','rv','la','ra','aorta','pa'];
const SMALL = ['mitral','aortic','tricuspid','pulmonic','lad','lcx','rca'];

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
camera.position.set(0, 0.2, 7);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.enablePan = false; controls.minDistance = 3; controls.maxDistance = 12; controls.target.set(0, 0.1, 0);
scene.add(new THREE.AmbientLight(0xffffff, 0.8));
const key = new THREE.DirectionalLight(0xffffff, 1.1); key.position.set(3, 4, 5); scene.add(key);
const rim = new THREE.DirectionalLight(0xff9db0, 0.5); rim.position.set(-4, 1, -3); scene.add(rim);

const heart = new THREE.Group(); scene.add(heart);
const regions = {}; const pickables = [];
let xray = false;
const markers = new THREE.Group(); heart.add(markers);
let problems = [], selected = '', spin = false;
const tip = document.getElementById('tip');
const order = ['resolved', 'mild', 'moderate', 'severe'];

function register(name, mesh) {
  mesh.userData.region = name; pickables.push(mesh);
  const box = new THREE.Box3().setFromObject(mesh);
  const r = (regions[name] ||= { meshes: [], box: new THREE.Box3() });
  r.meshes.push(mesh); r.box.union(box);
}
function setupModel(buffer) {
  new GLTFLoader().parse(buffer, '', (gltf) => {
    const root = gltf.scene; heart.add(root);
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.computeVertexNormals();
      const name = o.name;
      if (name.startsWith('_ctx_')) {
        o.material = new THREE.MeshStandardMaterial({ color: 0xb98a95, roughness: 0.6, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
        o.raycast = () => {}; return;
      }
      if (!BASE[name]) return;
      const chamber = CHAMBER.includes(name);
      o.material = new THREE.MeshStandardMaterial({ color: BASE[name], roughness: 0.45, metalness: 0.05, side: THREE.DoubleSide, transparent: chamber, opacity: chamber ? 0.64 : 1, depthWrite: !chamber, emissive: 0x000000 });
      o.renderOrder = chamber ? 1 : 2;
      register(name, o);
    });
    // Septum: no mesh in the source data — a thin approximate wall between the ventricles.
    if (regions.lv && regions.rv) {
      const c = new THREE.Vector3().addVectors(regions.lv.box.getCenter(new THREE.Vector3()), regions.rv.box.getCenter(new THREE.Vector3())).multiplyScalar(0.5);
      const sz = regions.lv.box.getSize(new THREE.Vector3());
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.MeshStandardMaterial({ color: BASE.septum, transparent: true, opacity: 0.5, depthWrite: false, roughness: 0.5 }));
      m.position.copy(c); m.scale.set(0.06, sz.y * 0.42, sz.z * 0.34); m.rotation.z = -0.35; m.renderOrder = 1; m.updateMatrixWorld(true);
      heart.add(m); register('septum', m);
    }
    document.getElementById('msg')?.remove();
    applyState();
  }, () => { document.getElementById('msg').textContent = 'تعذر قراءة نموذج القلب.'; post({ type: 'error', message: 'parse failed' }); });
}

function applyState() {
  for (const [name, r] of Object.entries(regions)) {
    const worst = problems.filter((p) => p.region === name).sort((a, b) => order.indexOf(b.severity) - order.indexOf(a.severity))[0];
    for (const m of r.meshes) {
      m.material.color.setHex(worst ? SEV[worst.severity] : BASE[name]);
      m.material.emissive.setHex(name === selected ? 0x555555 : worst ? SEV[worst.severity] : 0x000000);
      m.material.emissiveIntensity = name === selected ? 0.9 : worst ? 0.35 : 0;
    }
  }
  markers.clear();
  for (const p of problems) {
    const r = regions[p.region]; if (!r) continue;
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 16), new THREE.MeshBasicMaterial({ color: SEV[p.severity] || 0xdc2626, depthTest: false, transparent: true, opacity: 0.95 }));
    const c = r.box.getCenter(new THREE.Vector3()); s.position.set(c.x, c.y + 0.05, r.box.max.z + 0.15); s.renderOrder = 5; markers.add(s);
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
  const hits = ray.intersectObjects(pickables.filter((m) => !(xray && CHAMBER.includes(m.userData.region))), false);
  let hit = hits[0];
  const small = hits.find((h) => SMALL.includes(h.object.userData.region) && hits[0] && h.distance <= hits[0].distance + 0.35);
  if (small) hit = small;
  const region = hit?.object.userData.region || '';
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
  for (const m of pickables) if (CHAMBER.includes(m.userData.region)) m.material.opacity = xray ? 0.2 : 0.64;
});
document.getElementById('spin').addEventListener('click', (e) => { spin = !spin; e.target.classList.toggle('on', spin); });

window.addEventListener('message', (e) => {
  let m = e.data; if (typeof m === 'string') { try { m = JSON.parse(m); } catch { return; } }
  if (m?.type === 'model' && m.buffer) { setupModel(m.buffer); }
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
    markers.children.forEach((s, i) => s.scale.setScalar(1 + 0.25 * Math.sin(t * 4 + i)));
  if (spin) heart.rotation.y += 0.006;
  controls.update(); renderer.render(scene, camera);
});
post({ type: 'ready' });
</script></body></html>`;
