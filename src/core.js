// 物理（Rapier）と描画（three.js）を結ぶ土台
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
export { THREE, RAPIER };

export const G = {
  world: null, scene: null, renderer: null, camera: null, events: null,
  links: [], owned: [], // owned: 任務・機械が作ったものを片付けるための記録
  colliderInfo: new Map(), // collider.handle -> 情報（種類・持ち主）
  time: 0,
};

export const V = (x = 0, y = 0, z = 0) => ({ x, y, z });
export const Q = (q) => ({ x: q.x, y: q.y, z: q.z, w: q.w });
export const quatY = (a) => { const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a); return Q(q); };
export const quatAxis = (ax, a) => Q(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...ax).normalize(), a));

export function body(o = {}) {
  const T = RAPIER.RigidBodyDesc;
  let d = o.type === 'fixed' ? T.fixed() : o.type === 'kinematic' ? T.kinematicPositionBased() : T.dynamic();
  if (o.pos) d.setTranslation(o.pos.x, o.pos.y, o.pos.z);
  if (o.rot) d.setRotation(o.rot);
  if (o.linDamp != null) d.setLinearDamping(o.linDamp);
  if (o.angDamp != null) d.setAngularDamping(o.angDamp);
  if (o.ccd) d.setCcdEnabled(true);
  if (o.sleep === false) d.setCanSleep(false);
  const rb = G.world.createRigidBody(d);
  G.owned.push({ rb });
  return rb;
}

export function shapeDesc(s) {
  const C = RAPIER.ColliderDesc;
  if (s.box) return C.cuboid(...s.box);
  if (s.ball) return C.ball(s.ball);
  if (s.cyl) return C.cylinder(s.cyl[0], s.cyl[1]);
  if (s.capsule) return C.capsule(s.capsule[0], s.capsule[1]);
  if (s.hull) return C.convexHull(new Float32Array(s.hull));
  if (s.trimesh) return C.trimesh(new Float32Array(s.trimesh[0]), new Uint32Array(s.trimesh[1]));
  if (s.heightfield) return C.heightfield(...s.heightfield);
  throw new Error('shape?');
}

export function collider(rb, s, o = {}) {
  const d = shapeDesc(s);
  if (o.offset) d.setTranslation(o.offset.x, o.offset.y, o.offset.z);
  if (o.rot) d.setRotation(o.rot);
  if (o.mass != null) d.setMass(o.mass); else d.setDensity(o.density ?? 1000);
  d.setFriction(o.friction ?? 0.7);
  d.setRestitution(o.restitution ?? 0.05);
  if (o.frictionMin) d.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min);
  if (o.sensor) d.setSensor(true);
  if (o.events) d.setActiveEvents(o.events);
  if (o.forceThreshold != null) d.setContactForceEventThreshold(o.forceThreshold);
  if (o.groups != null) d.setCollisionGroups(o.groups);
  const c = G.world.createCollider(d, rb);
  if (o.info) G.colliderInfo.set(c.handle, o.info);
  return c;
}

// rigid body を mesh に結ぶ
export function link(rb, obj) { G.scene.add(obj); const l = { rb, obj }; G.links.push(l); G.owned.push({ obj }); return l; }
export function sync() {
  for (const l of G.links) {
    if (l.dead) continue;
    try { const t = l.rb.translation(), r = l.rb.rotation(); l.obj.position.set(t.x, t.y, t.z); l.obj.quaternion.set(r.x, r.y, r.z, r.w); } catch { l.dead = true; }
  }
}
export function addStatic(obj) { G.scene.add(obj); G.owned.push({ obj }); return obj; }

// 片付け（任務の入れ替え時）
export function clearAll() {
  for (const o of G.owned) {
    if (o.joint) { try { G.world.removeImpulseJoint(o.joint, true) } catch { } }
  }
  for (const o of G.owned) {
    if (o.rb) { try { G.world.removeRigidBody(o.rb) } catch { } }
    if (o.obj) { G.scene.remove(o.obj); o.obj.traverse?.(n => { n.geometry?.dispose?.(); }); }
  }
  G.owned = []; G.links = []; G.colliderInfo.clear();
}
export function joint(data, a, b) { const j = G.world.createImpulseJoint(data, a, b, true); G.owned.push({ joint: j }); return j; }
export function removeJoint(j) { try { G.world.removeImpulseJoint(j, true) } catch { } }

// ---------- 素材 ----------
const texCache = new Map();
function canvasTex(key, size, draw, repeat = 1) {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'); draw(x, size);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  texCache.set(key, t); return t;
}
function noise(x, s, base, vary, n = 9000, r = [1, 3]) {
  x.fillStyle = base; x.fillRect(0, 0, s, s);
  for (let i = 0; i < n; i++) { const c = vary[i % vary.length]; x.fillStyle = c; x.globalAlpha = Math.random() * .35; const w = r[0] + Math.random() * (r[1] - r[0]); x.fillRect(Math.random() * s, Math.random() * s, w, w); }
  x.globalAlpha = 1;
}
export const TEX = {
  grass: () => canvasTex('grass', 512, (x, s) => { noise(x, s, '#4d6b2e', ['#3d5a22', '#5e7d38', '#6b8a3f', '#2f4a1a', '#7a8f4a'], 24000, [1, 3]); for (let i = 0; i < 2500; i++) { x.strokeStyle = Math.random() < .5 ? '#6f9a3c' : '#3b5a20'; x.globalAlpha = .4; x.beginPath(); const a = Math.random() * s, b = Math.random() * s; x.moveTo(a, b); x.lineTo(a + Math.random() * 3 - 1.5, b - 4 - Math.random() * 6); x.stroke() } x.globalAlpha = 1 }),
  soil: () => canvasTex('soil', 512, (x, s) => noise(x, s, '#5a3e28', ['#3f2a1a', '#6e4e34', '#7d5a3c', '#2e1e12', '#8a6a4a'], 30000, [1, 4])),
  concrete: () => canvasTex('concrete', 512, (x, s) => { noise(x, s, '#9a9890', ['#85837b', '#aba9a1', '#76746c', '#b6b4ac'], 26000, [1, 3]); x.strokeStyle = '#6f6d66'; x.globalAlpha = .5; x.lineWidth = 2; for (let i = 0; i <= s; i += s / 4) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, s); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(s, i); x.stroke() } x.globalAlpha = 1 }),
  wood: () => canvasTex('wood', 512, (x, s) => { const plank = s / 6; for (let i = 0; i < 6; i++) { const g = 120 + Math.random() * 30; x.fillStyle = `rgb(${g + 40},${g},${g - 45})`; x.fillRect(0, i * plank, s, plank); for (let k = 0; k < 40; k++) { x.strokeStyle = `rgba(70,40,20,${Math.random() * .25})`; x.beginPath(); const y = i * plank + Math.random() * plank; x.moveTo(0, y); x.bezierCurveTo(s * .3, y + Math.random() * 6 - 3, s * .6, y + Math.random() * 6 - 3, s, y); x.stroke() } x.fillStyle = 'rgba(40,25,10,.6)'; x.fillRect(0, i * plank, s, 2); const off = Math.random() * s; x.fillRect(off, i * plank, 2, plank) } }),
  tile: () => canvasTex('tile', 256, (x, s) => { x.fillStyle = '#d9dcd8'; x.fillRect(0, 0, s, s); x.fillStyle = '#b8bbb6'; for (let i = 0; i <= s; i += s / 4) { x.fillRect(i - 1, 0, 2, s); x.fillRect(0, i - 1, s, 2) } }),
  bark: () => canvasTex('bark', 256, (x, s) => { noise(x, s, '#5b4632', ['#3e2f20', '#6f5841', '#2c2116'], 9000, [1, 2]); x.strokeStyle = 'rgba(30,20,10,.6)'; for (let i = 0; i < 60; i++) { x.beginPath(); const a = Math.random() * s; x.moveTo(a, 0); x.bezierCurveTo(a + 8, s * .3, a - 8, s * .6, a + 4, s); x.stroke() } }),
  tread: () => canvasTex('tread', 256, (x, s) => { x.fillStyle = '#1b1b1d'; x.fillRect(0, 0, s, s); x.fillStyle = '#2c2c30'; for (let i = 0; i < 8; i++) x.fillRect(0, i * s / 8, s, s / 16); }),
  leaf: () => canvasTex('leaf', 256, (x, s) => { x.clearRect(0, 0, s, s); for (let i = 0; i < 90; i++) { const a = Math.random() * s, b = Math.random() * s, r = 8 + Math.random() * 14; x.fillStyle = ['#2f5a22', '#3f7a2c', '#4a8a32', '#24481a'][i % 4]; x.beginPath(); x.ellipse(a, b, r, r * .5, Math.random() * 3, 0, 7); x.fill() } }),
};

export function mat(color, o = {}) {
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: o.rough ?? .6, metalness: o.metal ?? 0, clearcoat: o.coat ?? 0, clearcoatRoughness: .25, transparent: !!o.opacity, opacity: o.opacity ?? 1, transmission: o.trans ?? 0, ior: 1.45, thickness: o.thick ?? 0 });
  if (o.map) { m.map = o.map; }
  if (o.emissive) { m.emissive = new THREE.Color(o.emissive); m.emissiveIntensity = o.ei ?? 1; }
  if (o.side) m.side = o.side;
  return m;
}
export function mesh(geo, m, shadow = true) { const x = new THREE.Mesh(geo, m); x.castShadow = shadow; x.receiveShadow = true; return x; }
export function boxMesh(hx, hy, hz, m) { return mesh(new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2), m); }
export function roundBox(w, h, d, r, m) { // 角を落とした箱（工業製品らしい陰影）
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2; r = Math.min(r, w / 2, h / 2);
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  const g = new THREE.ExtrudeGeometry(s, { depth: d - r * 2, bevelEnabled: true, bevelSize: r, bevelThickness: r, bevelSegments: 3, curveSegments: 4 }); g.translate(0, 0, -(d - r * 2) / 2);
  return mesh(g, m);
}

// 物体の情報（タスク判定で使う）
export function tag(c, info) { G.colliderInfo.set(c.handle, info); return info; }
export function infoOf(handle) { return G.colliderInfo.get(handle); }
