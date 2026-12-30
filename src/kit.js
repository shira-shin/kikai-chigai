// 部品づくり：側面図の寸法(m)から板金・鋳物・配管を起こし、材質ごとに一つのメッシュへまとめる
// 座標は f=前(-Z), y=上, x=右。寸法はすべて実寸
import { THREE, G } from './core.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// ---- 汚れ・肌の細かい凹凸（継ぎ目の出ないノイズ） ----
function valueNoise(size, cells, seed) {
  const r = new Float32Array(cells * cells); let s = seed; for (let i = 0; i < r.length; i++) { s = (s * 16807) % 2147483647; r[i] = s / 2147483647 }
  const out = new Float32Array(size * size), sm = t => t * t * (3 - 2 * t);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size * cells, v = y / size * cells, a = Math.floor(u), b = Math.floor(v), p = sm(u - a), q = sm(v - b), g = (i, j) => r[(j % cells) * cells + (i % cells)];
    out[y * size + x] = (g(a, b) * (1 - p) + g(a + 1, b) * p) * (1 - q) + (g(a, b + 1) * (1 - p) + g(a + 1, b + 1) * p) * q;
  }
  return out;
}
function fbm(size, base, oct, seed) { const o = new Float32Array(size * size); let amp = 1, tot = 0; for (let k = 0; k < oct; k++) { const n = valueNoise(size, base << k, seed + k * 977); for (let i = 0; i < o.length; i++) o[i] += n[i] * amp; tot += amp; amp *= .55 } for (let i = 0; i < o.length; i++) o[i] /= tot; return o }
function dataTex(size, f, srgb) { const d = new Uint8Array(size * size * 4); for (let i = 0; i < size * size; i++) { const c = f(i); d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255 } const t = new THREE.DataTexture(d, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t }
export function normalFrom(h, size, k) { return dataTex(size, i => { const x = i % size, y = (i / size) | 0, g = (a, b) => h[((b + size) % size) * size + (a + size) % size]; const v = new THREE.Vector3((g(x - 1, y) - g(x + 1, y)) * k, (g(x, y - 1) - g(x, y + 1)) * k, 1).normalize(); return [v.x * 127 + 128, v.y * 127 + 128, v.z * 127 + 128] }) }
const memo = {}; const once = (k, f) => memo[k] || (memo[k] = f());
const N = { grime: () => once('g', () => fbm(256, 3, 6, 11)), fine: () => once('f', () => fbm(256, 32, 3, 5)) };
export const noiseField = fbm; export const makeTex = dataTex;

const std = (c, o = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: .6, metalness: 0, ...o });
// 塗装：砂ぼこりで艶と色がまだらになる
function painted(c, dirt = .3, rough = .42, extra = {}) {
  const n = N.grime(), base = new THREE.Color(c), dust = new THREE.Color(0x8d7a5e);
  const map = dataTex(256, i => { const k = Math.max(0, (n[i] - .48) * 3.2) * dirt; const m = new THREE.Color(1, 1, 1).lerp(new THREE.Color(dust.r / Math.max(.08, base.r), dust.g / Math.max(.08, base.g), dust.b / Math.max(.08, base.b)).multiplyScalar(.9), Math.min(.75, k)); return [m.r, m.g, m.b].map(v => Math.min(255, v * 215)) });
  const rm = dataTex(256, i => { const v = 120 + Math.max(0, n[i] - .4) * 330 * (dirt + .25); return [0, Math.min(255, v), 0] });
  return std(new THREE.Color(c).multiplyScalar(1.05), { map, roughnessMap: rm, roughness: rough * 1.9, clearcoat: .25, clearcoatRoughness: .35, ...extra });
}
export const M = {
  yellow: () => once('m_y', () => painted(0xd87a00, .38)), grey: () => once('m_gr', () => painted(0x3a3d3f, .5, .5)), black: () => once('m_bk', () => painted(0x17181a, .4, .5)),
  orange: () => once('m_or', () => painted(0xc04408, .22)), white: () => once('m_wh', () => painted(0xdcdcd6, .12, .35)), carPaint: () => once('m_cp', () => std(0x7c8a94, { metalness: .55, roughness: .38, clearcoat: 1, clearcoatRoughness: .06 })),
  steel: () => once('m_st', () => std(0x77797b, { metalness: .9, roughness: .5, roughnessMap: dataTex(256, i => [0, 110 + N.grime()[i] * 140, 0]) })),
  worn: () => once('m_wn', () => std(0x8c8a86, { metalness: .95, roughness: .32 })), chrome: () => once('m_ch', () => std(0xe2e5e8, { metalness: 1, roughness: .07 })),
  cast: () => once('m_ct', () => std(0x2b2724, { metalness: .5, roughness: .8, normalMap: normalFrom(N.fine(), 256, 3), normalScale: new THREE.Vector2(.5, .5) })),
  rubber: () => once('m_rb', () => std(0x16161a, { roughness: .92, normalMap: normalFrom(N.fine(), 256, 3), normalScale: new THREE.Vector2(.35, .35) })), hose: () => once('m_hs', () => std(0x0d0d0f, { roughness: .6 })),
  plastic: () => once('m_pl', () => std(0x1b1c1e, { roughness: .62, normalMap: normalFrom(N.fine(), 256, 2), normalScale: new THREE.Vector2(.25, .25) })), carbon: () => once('m_cb', () => std(0x141517, { roughness: .35, clearcoat: .6, clearcoatRoughness: .2 })),
  glass: () => once('m_gl', () => std(0x9fb4b0, { roughness: .03, transparent: true, opacity: .22, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false })), tint: () => once('m_tn', () => std(0x05080a, { roughness: .03, metalness: .1, clearcoat: 1, transparent: true, opacity: .86, depthWrite: true })),
  seat: () => once('m_se', () => std(0x232326, { roughness: .85 })), tank: () => once('m_tk', () => std(0xd8dcd4, { roughness: .35, transparent: true, opacity: .72, clearcoat: .4 })), brass: () => once('m_br', () => std(0xa8823a, { metalness: .9, roughness: .35 })),
  lampW: () => once('m_lw', () => std(0xf4f4f0, { roughness: .1, metalness: .2, clearcoat: 1, emissive: 0xfff4dc, emissiveIntensity: .35 })), lampR: () => once('m_lr', () => std(0x8a0a08, { roughness: .12, clearcoat: 1, emissive: 0x500000, emissiveIntensity: .5 })), lampO: () => once('m_lo', () => std(0xd06a08, { roughness: .15, clearcoat: 1 })),
  red: () => once('m_rd', () => std(0xa01410, { roughness: .5 })), green: () => once('m_gn', () => std(0x20c040, { emissive: 0x10ff30, emissiveIntensity: 1.2 })), silver: () => once('m_sv', () => std(0xb4b8bc, { metalness: .85, roughness: .3, clearcoat: .5 })),
};

// ---- 形 ----
export function roundPoly(pts, r) { const s = new THREE.Shape(), n = pts.length; for (let i = 0; i < n; i++) { const p = pts[i], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], rr = p[2] ?? r; const da = Math.hypot(a[0] - p[0], a[1] - p[1]), db = Math.hypot(b[0] - p[0], b[1] - p[1]), k = Math.min(rr, da * .48, db * .48); const s1 = [p[0] + (a[0] - p[0]) / da * k, p[1] + (a[1] - p[1]) / da * k], s2 = [p[0] + (b[0] - p[0]) / db * k, p[1] + (b[1] - p[1]) / db * k]; i ? s.lineTo(...s1) : s.moveTo(...s1); if (k > 1e-4) s.quadraticCurveTo(p[0], p[1], ...s2) } s.closePath(); return s }
// 側面図 [f,y] を左右方向に幅 w で押し出す
export function plate(pts, w, { r = .01, bev = .006, holes = [] } = {}) { const s = pts.isShape ? pts : roundPoly(pts, r); for (const [f, y, rad] of holes) { const h = new THREE.Path(); h.absarc(f, y, rad, 0, Math.PI * 2, true); s.holes.push(h) } bev = Math.min(bev, w * .4); const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(.0005, w - bev * 2), bevelEnabled: bev > 0, bevelSize: bev, bevelOffset: -bev, bevelThickness: bev, bevelSegments: 2, curveSegments: 10 }); g.translate(0, 0, -(w - bev * 2) / 2); g.rotateY(Math.PI / 2); return g }
export const box = (w, h, d, r = .012, bev = Math.min(.008, w * .3, h * .3, d * .3)) => plate([[-d / 2, -h / 2], [d / 2, -h / 2], [d / 2, h / 2], [-d / 2, h / 2]], w, { r, bev });
export const cylX = (r, w, seg = 28, r2 = r) => { const g = new THREE.CylinderGeometry(r2, r, w, seg); g.rotateZ(-Math.PI / 2); return g };
export const cylY = (r, h, seg = 24, r2 = r) => new THREE.CylinderGeometry(r2, r, h, seg);
export const cylZ = (r, d, seg = 24, r2 = r) => { const g = new THREE.CylinderGeometry(r2, r, d, seg); g.rotateX(-Math.PI / 2); return g };
export const ringX = (r, t, seg = 40) => { const g = new THREE.TorusGeometry(r, t, 10, seg); g.rotateY(Math.PI / 2); return g };
export const latheX = (pts, seg = 48) => { const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg); g.rotateZ(-Math.PI / 2); return g }; // [半径, x]
export const tube = (pts, r, seg = 24, rs = 8, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], -p[2])), closed, 'centripetal'), seg, r, rs, closed); // [x,y,f]
export const sphere = (r, a = 20, b = 14) => new THREE.SphereGeometry(r, a, b);

export class Build {
  constructor() { this.m = new Map(); this.group = new THREE.Group() }
  // at = [x, y, f], rot = [rx, ry, rz]
  add(geo, mat, at = [0, 0, 0], rot = null, scale = null) {
    const g = geo.index ? geo.toNonIndexed() : geo; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    const mx = new THREE.Matrix4().compose(new THREE.Vector3(at[0], at[1], -at[2]), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot || [0, 0, 0]))), new THREE.Vector3(...(scale || [1, 1, 1]))); g.applyMatrix4(mx);
    if (!this.m.has(mat)) this.m.set(mat, []); this.m.get(mat).push(g); return this;
  }
  bolt(x, y, f, axis = 'x', r = .012) { const g = new THREE.CylinderGeometry(r, r, r * .9, 6); return this.add(g, M.steel(), [x, y, f], axis === 'x' ? [0, 0, Math.PI / 2] : axis === 'z' ? [Math.PI / 2, 0, 0] : null) }
  pin(f, y, r, w, x = 0) { this.add(cylX(r * 1.75, w * .96), M.cast(), [x, y, f]); this.add(cylX(r, w * 1.06), M.worn(), [x, y, f]); for (const s of [-1, 1]) this.bolt(x + s * w * .5, y + r * 1.35, f, 'x', r * .28); return this }
  done() { for (const [mat, gs] of this.m) { const g = mergeGeometries(gs); if (!g) { console.warn('merge'); continue } const m = new THREE.Mesh(g, mat); m.castShadow = !mat.transparent; m.receiveShadow = true; this.group.add(m) } this.m.clear(); return this.group }
}
// 銘板・注意書き：実機のステッカーを canvas で起こす
export function decal(w, h, draw, px = 512) { const c = document.createElement('canvas'); c.width = px; c.height = Math.round(px * h / w); const x = c.getContext('2d'); draw(x, c.width, c.height); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: .5, polygonOffset: true, polygonOffsetFactor: -2 })); m.receiveShadow = true; return m }
export function textDecal(text, w, h, o = {}) { return decal(w, h, (x, W, H) => { if (o.bg) { x.fillStyle = o.bg; x.fillRect(0, 0, W, H) } x.fillStyle = o.color || '#111'; x.font = `${o.weight || 700} ${H * (o.size || .72)}px ${o.font || '"Arial Narrow","BIZ UDGothic",sans-serif'}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, W / 2, H * .54, W * .96) }) }
export function placeDecal(group, m, x, y, f, face = 'right') { m.position.set(x, y, -f); m.rotation.y = face === 'right' ? Math.PI / 2 : face === 'left' ? -Math.PI / 2 : face === 'front' ? Math.PI : 0; group.add(m) }

// タイヤ：トレッドの溝を実際に刻む
export function tyre(B, r, w, { rimR = r * .62, blocks = 0, lug = false, mat = M.rubber() } = {}) {
  const h = w / 2, sh = r * .985; B.add(latheX([[rimR, -h * .8], [r * .78, -h * 1.02], [r * .93, -h * .98], [sh, -h * .8], [r * .992, -h * .35], [r * .992, h * .35], [sh, h * .8], [r * .93, h * .98], [r * .78, h * 1.02], [rimR, h * .8]]), mat);
  if (lug) { const n = 22; for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const a = (i + (s > 0 ? .5 : 0)) / n * Math.PI * 2, g = box(w * .47, r * .05, r * .1, .004, .003); g.rotateY(s * .42); g.translate(s * w * .25, r * 1.0, 0); g.rotateX(a); B.add(g, mat) } }
  else for (const x of [-.55, -.18, .18, .55]) B.add(ringX(r * .994, .0035, 64), M.hose(), [x * h, 0, 0]);
  if (blocks) for (let i = 0; i < blocks; i++) for (const s of [-1, 1]) { const g = box(w * .16, .004, .004, .001, .001); g.translate(s * h * .74, r * .992, 0); g.rotateX(i / blocks * Math.PI * 2); B.add(g, M.hose()) }
}
export { mergeGeometries };
