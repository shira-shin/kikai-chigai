// 光・空・地面
import { THREE, G, body, collider, mesh, addStatic } from './core.js';
import { noiseField, normalFrom, makeTex } from './kit.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

let sky, sun, hemi, pm, envRoom, envRT;
export function initRenderer(canvas) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  r.setPixelRatio(Math.min(1.75, devicePixelRatio)); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1; G.renderer = r;
  const scene = new THREE.Scene(); G.scene = scene; pm = new THREE.PMREMGenerator(r); envRoom = pm.fromScene(new RoomEnvironment(), .04).texture;
  G.camera = new THREE.PerspectiveCamera(46, 1, .05, 900);
  sky = new Sky(); sky.scale.setScalar(800); scene.add(sky);
  sun = new THREE.DirectionalLight(0xfff0dc, 4); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); const c = sun.shadow.camera; c.left = -13; c.right = 13; c.top = 13; c.bottom = -13; c.near = 1; c.far = 120; sun.shadow.bias = -.0002; sun.shadow.normalBias = .018; sun.shadow.radius = 4; scene.add(sun, sun.target);
  hemi = new THREE.HemisphereLight(0xc4d4e8, 0x5c5442, .25); scene.add(hemi); return r;
}
export function outdoor({ elev = 34, azim = 140, haze = 5 } = {}) {
  if (!sky) return; const u = sky.material.uniforms, v = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - elev), THREE.MathUtils.degToRad(azim));
  u.turbidity.value = haze; u.rayleigh.value = 1.1; u.mieCoefficient.value = .004; u.mieDirectionalG.value = .8; u.sunPosition.value.copy(v);
  sky.visible = true; G.scene.background = null; G.scene.fog = new THREE.Fog(0xb9c3c9, 40, 260);
  // 映り込みは実際の空と地面から作る
  const es = new THREE.Scene(), s2 = new Sky(); s2.scale.setScalar(400); for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) s2.material.uniforms[k].value = u[k].value; s2.material.uniforms.sunPosition.value.copy(v); es.add(s2);
  const gnd = new THREE.Mesh(new THREE.CircleGeometry(300, 24), new THREE.MeshBasicMaterial({ color: 0x6a6650 })); gnd.rotation.x = -Math.PI / 2; gnd.position.y = -1.5; es.add(gnd); envRT?.dispose(); envRT = pm.fromScene(es, 0, .1, 500); G.scene.environment = envRT.texture; G.scene.environmentIntensity = 1.05;
  sun.position.copy(v).multiplyScalar(50); sun.intensity = 3.9; hemi.intensity = .55; G.renderer.toneMappingExposure = .66; sunDir.copy(v);
}
const sunDir = new THREE.Vector3(.4, .8, .3);
export function indoor() {
  if (!sky) return; sky.visible = false; G.scene.background = new THREE.Color(0x202224); G.scene.fog = null; G.scene.environment = envRoom; G.scene.environmentIntensity = .38;
  sunDir.set(.35, .85, .4).normalize(); sun.position.copy(sunDir).multiplyScalar(50); sun.intensity = 1.5; hemi.intensity = .5; G.renderer.toneMappingExposure = .95;
}
export function followShadow(p) { if (!sun) return; const q = 26 / 4096; const x = Math.round(p.x / q) * q, z = Math.round(p.z / q) * q; sun.target.position.set(x, 0, z); sun.position.copy(sun.target.position).addScaledVector(sunDir, 50) }
export function lampsIndoor(pts) { for (const p of pts) { const l = new THREE.PointLight(0xffe4c0, 9, 12, 1.7); l.position.set(p.x, p.y - .15, p.z); addStatic(l); const b = mesh(new THREE.CylinderGeometry(.22, .24, .07, 32), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffeacc, emissiveIntensity: 1.6 }), false); b.position.set(p.x, p.y, p.z); addStatic(b) } }

// ---- 地面 ----
const cache = {};
const PAL = { grass: [[58, 74, 30], [86, 102, 44], [112, 118, 62]], soil: [[62, 46, 33], [104, 80, 58], [138, 112, 84]], gravel: [[92, 88, 80], [132, 126, 116], [164, 158, 146]] };
function groundMaps(kind) { if (cache[kind]) return cache[kind]; const n = 512, a = noiseField(n, 6, 7, 3), b = noiseField(n, 64, 3, 9), h = a.map((v, i) => v * .5 + b[i] * .5), p = PAL[kind]; return cache[kind] = { map: makeTex(n, i => { const t = Math.min(1, Math.max(0, (h[i] - .25) * 2)), k = t < .5 ? 0 : 1, f = t * 2 - k; return p[k].map((v, j) => v + (p[k + 1][j] - v) * f) }, true), normalMap: normalFrom(h, n, 7), macro: noiseField(256, 3, 5, 21) } }
export function groundMaterial(kind, rep) { const g = groundMaps(kind), map = g.map.clone(), nm = g.normalMap.clone(); for (const t of [map, nm]) { t.repeat.set(rep, rep); t.needsUpdate = true } return new THREE.MeshStandardMaterial({ map, normalMap: nm, normalScale: new THREE.Vector2(.55, .55), roughness: .96, vertexColors: true }) }
export function ground({ size = 420, tex = 'gravel', friction = .8, vis = null, material = null, rep } = {}) {
  const rb = body({ type: 'fixed', pos: { x: 0, y: -1, z: 0 } }); collider(rb, { box: [100, 1, 100] }, { friction, info: { kind: 'ground' } }); if (!sky) return rb;
  if (material) { const m = mesh(new THREE.PlaneGeometry(vis[0], vis[1]), material, false); m.rotation.x = -Math.PI / 2; addStatic(m); return rb }
  const N = 120, g = new THREE.PlaneGeometry(size, size, N, N), c = new Float32Array((N + 1) ** 2 * 3), mac = groundMaps(tex).macro, p = g.attributes.position; for (let i = 0; i < p.count; i++) { const w = v => Math.sign(v) * (Math.abs(v) * 2 / size) ** 2.2 * size / 2; p.setXY(i, w(p.getX(i)), w(p.getY(i))); const x = Math.abs(Math.round(p.getX(i) * 5)) % 256, y = Math.abs(Math.round(p.getY(i) * 5)) % 256, k = .66 + mac[y * 256 + x] * .62; c[i * 3] = k; c[i * 3 + 1] = k * (.98 + mac[x * 256 + y] * .05); c[i * 3 + 2] = k * .97; g.attributes.uv.setXY(i, p.getX(i) / 2.2, p.getY(i) / 2.2) } g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const m = mesh(g, groundMaterial(tex, 1), false); m.rotation.x = -Math.PI / 2; addStatic(m); return rb;
}
// 草：短い葉を実際に生やす。keep(x,z)=false の場所は除く
export function grassField(n, R, keep = () => true, cx = 0, cz = 0) {
  if (!sky) return; const g = new THREE.BufferGeometry(), v = [], nn = []; for (let k = 0; k < 3; k++) { const a = k * 2.1, ox = Math.cos(a) * .03, oz = Math.sin(a) * .03, dx = Math.cos(a + 1) * .006, dz = Math.sin(a + 1) * .006, lx = Math.cos(a) * .035, lz = Math.sin(a) * .035; v.push(ox - dx, 0, oz - dz, ox + dx, 0, oz + dz, ox + lx, 1, oz + lz); for (let i = 0; i < 3; i++) nn.push(0, 1, 0) } g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3));
  const im = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9, side: THREE.DoubleSide }), n), mx = new THREE.Matrix4(), col = new THREE.Color(), q = new THREE.Quaternion(), Yx = new THREE.Vector3(0, 1, 0); let c = 0;
  for (let t = 0; t < n * 3 && c < n; t++) { const r = R * 1.9 * Math.random() ** .85, a = Math.random() * 6.283, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; if (!keep(x, z)) continue; const h = (.03 + Math.random() * .05) * (1 + r * .02); mx.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(Yx, Math.random() * 6.28), new THREE.Vector3(1.2, h, 1.2)); im.setMatrixAt(c, mx); im.setColorAt(c, col.setHSL(.20 + Math.random() * .05, .38 + Math.random() * .12, .13 + Math.random() * .10)); c++ } im.count = c; im.receiveShadow = true; im.frustumCulled = false; addStatic(im); return im;
}
// 遠景：木立と丘
export function backdrop(seed = 1) {
  if (!sky) return; let s = seed * 7919 + 1; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
  // 山なみ：遠いほど空気の色に寄せる
  const hill = (R, H, near, far, f) => { const n = 720, R2 = 9, pos = [], col = [], idx = [], c0 = new THREE.Color(near), c1 = new THREE.Color(far), t = new THREE.Color(); for (let i = 0; i <= n; i++) { const a = i / n * 6.28319; let h = .42 + .27 * Math.sin(a * f + seed) + .16 * Math.sin(a * f * 2 + 2) + .09 * Math.sin(a * f * 5 + 1) + .045 * Math.sin(a * f * 11) + .022 * Math.sin(a * f * 23 + 4) + .012 * Math.sin(a * f * 51); h = Math.max(.08, h) * H; for (let j = 0; j <= R2; j++) { const v = j / R2, w = 1 + .03 * Math.sin(a * f * 17 + v * 5) * v; pos.push(Math.cos(a) * R * w, -3 + (h + 3) * v, Math.sin(a) * R * w); t.copy(c1).lerp(c0, v * .8 + .05 * Math.sin(a * f * 13 + v * 21) * Math.sin(v * 17 + a * f * 5)); col.push(t.r, t.g, t.b) } } for (let i = 0; i < n; i++) for (let j = 0; j < R2; j++) { const b = i * (R2 + 1) + j, d = b + R2 + 1; idx.push(b, b + 1, d, b + 1, d + 1, d) } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); addStatic(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }))) };
  hill(330, 62, 0x93a9b8, 0xb9c9d2, 2); hill(270, 34, 0x71888c, 0xa9bbc0, 3); hill(215, 17, 0x4f6350, 0x8fa294, 4);
  // 雲
  const cn = noiseField(256, 4, 7, 40 + seed), ca = new Uint8Array(256 * 256 * 4); for (let i = 0; i < 65536; i++) { ca[i * 4] = ca[i * 4 + 1] = ca[i * 4 + 2] = 255; ca[i * 4 + 3] = Math.min(235, Math.max(0, (cn[i] - .50) * 900)) } const ct = new THREE.DataTexture(ca, 256, 256); ct.wrapS = ct.wrapT = THREE.RepeatWrapping; ct.magFilter = THREE.LinearFilter; ct.minFilter = THREE.LinearMipmapLinearFilter; ct.generateMipmaps = true; ct.repeat.set(2.2, 2.2); ct.needsUpdate = true; const cg = new THREE.CircleGeometry(780, 48), cp = cg.attributes.position; for (let i = 0; i < cp.count; i++) cp.setZ(i, 130 - 128 * ((cp.getX(i) ** 2 + cp.getY(i) ** 2) / 780 ** 2)); const cl = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ map: ct, transparent: true, side: THREE.DoubleSide, fog: false, depthWrite: false, opacity: .85 })); cl.rotation.x = -Math.PI / 2; addStatic(cl);
  const lg = new THREE.SphereGeometry(1, 14, 10), p = lg.attributes.position; for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i), k = .84 + .22 * Math.sin(v.x * 9 + 1) * Math.cos(v.z * 8) + .10 * Math.sin(v.y * 13); p.setXYZ(i, v.x * k, v.y * k, v.z * k) } lg.computeVertexNormals();
  const N = 2600, im = new THREE.InstancedMesh(lg, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, envMapIntensity: .5 }), N), mx = new THREE.Matrix4(), c = new THREE.Color(); let i = 0; while (i < N) { const a = rnd() * 6.283, R = 92 + rnd() * 55, H = 4 + rnd() * 5, hue = .23 + rnd() * .06, l = .055 + rnd() * .05; for (let k = 0; k < 9 && i < N; k++) { const y = k / 9, w = H * .30 * (1 - y * .55) * (.7 + rnd() * .5); mx.compose(new THREE.Vector3(Math.cos(a) * R + (rnd() - .5) * H * .55 * (1 - y), H * (.18 + y * .78), Math.sin(a) * R + (rnd() - .5) * H * .55 * (1 - y)), new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 3, rnd() * 6, rnd() * 3)), new THREE.Vector3(w, w * .85, w)); im.setMatrixAt(i, mx); im.setColorAt(i, c.setHSL(hue, .30, l * (.75 + y * .6))); i++ } } im.frustumCulled = false; addStatic(im);
}
export function staticBox(p, h, material, o = {}) { const rb = body({ type: 'fixed', pos: p, rot: o.rot }); collider(rb, { box: h }, { friction: o.friction ?? .7, info: o.info || { kind: 'static' } }); const m = mesh(new THREE.BoxGeometry(h[0] * 2, h[1] * 2, h[2] * 2), material); m.position.set(p.x, p.y, p.z); if (o.rot) m.quaternion.set(o.rot.x, o.rot.y, o.rot.z, o.rot.w); addStatic(m); return { rb, m } }

// 木・樹皮・土など、色むらと凹凸を持つ材質
const nm = {};
export function noiseMat(k) {
  if (nm[k]) return nm[k]; const n = 256, stretch = { wood: [2, 40], floor: [2, 40], sleeper: [2, 24], pallet: [2, 30], bark: [22, 3], dead: [22, 3] }[k], a = noiseField(n, 4, 5, 31), b = noiseField(n, 32, 3, 17), h = new Float32Array(n * n); for (let i = 0; i < h.length; i++) { const x = i % n, y = i / n | 0; h[i] = stretch ? .6 * a[((y * (stretch[1] > stretch[0] ? 7 : 1)) % n) * n + (x * (stretch[0] > stretch[1] ? 7 : 1)) % n] + .4 * a[((y * (stretch[1] > stretch[0] ? 3 : 1) + 90) % n) * n + (x * (stretch[0] > stretch[1] ? 3 : 1)) % n] : a[i] * .5 + b[i] * .5 }
  const P = { wood: [0x7a5532, 0xa57c50], floor: [0x8c6a45, 0xb8935f], sleeper: [0x4a3a2a, 0x7d6850], pallet: [0x9a7c54, 0xc6a878], bark: [0x3e342a, 0x7a6a58], dead: [0x6e675c, 0xa09888], soil: [0x2e2118, 0x5e4632], bed: [0x35271c, 0x6a5038], crate: [0x1f5a78, 0x2a7092], plaster: [0xd8d4ca, 0xe8e4da] }[k], c0 = new THREE.Color(P[0]).convertLinearToSRGB(), c1 = new THREE.Color(P[1]).convertLinearToSRGB();
  const planks = k === 'floor' ? 8 : 0, map = makeTex(n, i => { const x = i % n, y = i / n | 0; let t = Math.min(1, Math.max(0, (h[i] - .28) * 2.2)), d = 1; if (planks) { const r = y / (n / planks) | 0, off = (r * 97) % n; t = t * .6 + ((r * 37 % 7) / 7) * .4; if (y % (n / planks) === 0 || (x + off) % n < 1) d = .45 } return [c0.r + (c1.r - c0.r) * t, c0.g + (c1.g - c0.g) * t, c0.b + (c1.b - c0.b) * t].map(v => v * 255 * d) }, true);
  const m = new THREE.MeshStandardMaterial({ map, normalMap: normalFrom(h, n, stretch ? 3 : 6), roughness: k === 'floor' ? .42 : k === 'crate' ? .45 : .88 }); if (k === 'floor') { map.repeat.set(7, 10); m.normalMap.repeat.set(7, 10); m.normalScale.set(.3, .3) } if (k === 'plaster') m.normalMap.repeat.set(6, 6); if (k === 'crate') m.map = null, m.color = new THREE.Color(0x1f5f80); return nm[k] = m;
}
