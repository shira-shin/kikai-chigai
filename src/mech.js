// 力の要素：油圧シリンダー・ロープ・サスペンション・回転駆動。すべて「力」を計算して剛体の取付点に加える
import { THREE, RAPIER, G, joint } from './core.js';
import { M, Build, cylX, cylZ, box } from './kit.js';

export const v3 = (p) => new THREE.Vector3(p.x, p.y, p.z);
export const qt = (q) => new THREE.Quaternion(q.x, q.y, q.z, q.w);
export const FY = (f, y, x = 0) => ({ x, y, z: -f });          // 側面図の座標 → 剛体座標
export const wp = (rb, p) => v3(p).applyQuaternion(qt(rb.rotation())).add(v3(rb.translation()));
export const wd = (rb, d) => v3(d).applyQuaternion(qt(rb.rotation()));
export const velAt = (rb, w) => { const c = rb.worldCom(), r = w.clone().sub(v3(c)); return v3(rb.angvel()).cross(r).add(v3(rb.linvel())) };
export function push(rb, F, at, dt) { rb.applyImpulseAtPoint({ x: F.x * dt, y: F.y * dt, z: F.z * dt }, { x: at.x, y: at.y, z: at.z }, true) }
export function torque(rb, axis, t, dt) { rb.applyTorqueImpulse({ x: axis.x * t * dt, y: axis.y * t * dt, z: axis.z * t * dt }, true) }
export function hinge(a, pa, b, pb, axis = { x: 1, y: 0, z: 0 }, lim) { const j = joint(RAPIER.JointData.revolute(pa, pb, axis), a, b); if (lim) j.setLimits(lim[0], lim[1]); j.setContactsEnabled(false); return j }
export function slide(a, pa, b, pb, axis, lim) { const j = joint(RAPIER.JointData.prismatic(pa, pb, axis), a, b); if (lim) j.setLimits(lim[0], lim[1]); j.setContactsEnabled(false); return j }
export function angleX(a, b) { const r = qt(a.rotation()).invert().multiply(qt(b.rotation())); let t = 2 * Math.atan2(r.x, r.w); if (t > Math.PI) t -= 2 * Math.PI; if (t < -Math.PI) t += 2 * Math.PI; return t }
export function angleY(a, b) { const r = qt(a.rotation()).invert().multiply(qt(b.rotation())); let t = 2 * Math.atan2(r.y, r.w); if (t > Math.PI) t -= 2 * Math.PI; if (t < -Math.PI) t += 2 * Math.PI; return t }

// 作動油の状態：弁の開度→油量→ロッドの目標位置。圧がリリーフ弁を超えると逃げる
export class Oil {
  constructor(o) { this.A = Math.PI * o.bore ** 2 / 4; this.Ar = this.A - Math.PI * o.rod ** 2 / 4; this.p = 0; this.speed = o.speed; this.pmax = o.pmax ?? 24.5e6; this.K = o.K; this.C = o.C; this.min = o.min; this.max = o.max; this.n = o.n ?? 1; this.ref = null; this.valve = 0; this.single = !!o.single }
  flow() { return Math.abs(this.valve) * this.speed * this.A * this.n }
  force(L, v, u, dt, share = 1) {
    if (this.ref == null) this.ref = L;
    this.valve += THREE.MathUtils.clamp(u - this.valve, -dt / .12, dt / .12); // スプールが動く時間
    this.ref = THREE.MathUtils.clamp(this.ref + this.valve * this.speed * share * dt, this.min, this.max);
    let F = this.K * (this.ref - L) - this.C * v; const hi = this.pmax * this.A * this.n, lo = this.single ? 0 : -this.pmax * this.Ar * this.n;
    if (F > hi) { F = hi; this.ref = L + (F + this.C * v) / this.K } else if (F < lo) { F = lo; if (!this.single) this.ref = L + (F + this.C * v) / this.K }
    this.p = Math.abs(F) / ((F >= 0 ? this.A : this.Ar) * this.n) / 1e6; this.F = F; return F;
  }
}
// 2点間のシリンダー
export class Ram {
  constructor(a, pa, b, pb, o) { this.a = a; this.pa = pa; this.b = b; this.pb = pb; this.oil = new Oil(o); this.view = o.view === false ? null : ramView(o); }
  geom() { const A = wp(this.a, this.pa), B = wp(this.b, this.pb), d = B.clone().sub(A), L = d.length(); return { A, B, L, d: d.divideScalar(L) } }
  step(u, dt, share) { const { A, B, L, d } = this.geom(), v = velAt(this.b, B).sub(velAt(this.a, A)).dot(d), F = this.oil.force(L, v, u, dt, share); push(this.b, d.clone().multiplyScalar(F), B, dt); push(this.a, d.clone().multiplyScalar(-F), A, dt); this.L = L }
  draw() { if (!this.view) return; const g = this.geom(); this.view(g.A, g.B) }
}
export function ramView({ bore, rod, min, max, w = bore * 1.1, paint = M.yellow() }) {
  const R = bore / 2 + .009, bl = min - .11, g1 = new Build(), g2 = new Build();
  g1.add(cylX(R * 1.05, w), M.cast()).add(cylX(R * .5, w * 1.35), M.worn()); g1.add(cylZ(R, bl - .02, 28), paint, [0, 0, -(bl / 2)]); g1.add(cylZ(R * 1.13, .05, 28), paint, [0, 0, -(bl - .02)]); g1.add(cylZ(R * .82, .02, 24), M.steel(), [0, 0, -(bl + .012)]);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; g1.bolt(Math.cos(a) * R * .93, Math.sin(a) * R * .93, -(bl + .006), 'z', .006) }
  g1.add(cylZ(.008, bl * .72, 8), M.steel(), [R * .8, R * .85, -(bl * .5)]).add(box(.03, .03, .04), M.steel(), [R * .8, R * .75, -(bl * .88)]).add(box(.03, .03, .04), M.steel(), [R * .8, R * .75, -.1]);
  g2.add(cylX(R * .95, w), M.cast()).add(cylX(R * .5, w * 1.35), M.worn()).add(cylZ(rod / 2 * 1.5, .06, 20), M.cast(), [0, 0, .05]); const rl = Math.min(min - .05, max - min + .2); g2.add(cylZ(rod / 2, rl, 24), M.chrome(), [0, 0, rl / 2]);
  const A = g1.done(), B = g2.done(); for (const o of [A, B]) { G.scene.add(o); G.owned.push({ obj: o }) }
  // 筒は +Z へ、ロッドは −Z へ伸びる
  return (a, b) => { A.position.copy(a); A.lookAt(b); B.position.copy(b); B.lookAt(b.clone().multiplyScalar(2).sub(a)) };
}
// ロープ：張ったときだけ引く。たるみは懸垂線で描く
export class Rope {
  constructor(a, pa, b, pb, len, o = {}) { Object.assign(this, { a, pa, b, pb, len, K: o.K ?? 40000, C: o.C ?? 300, T: 0, Tmax: o.Tmax ?? Infinity }); this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), o.mat || M.hose()); this.r = o.r ?? .005; this.mesh.castShadow = true; G.scene.add(this.mesh); G.owned.push({ obj: this.mesh }) }
  step(dt) { // 軽い物ほど柔らかくし、計算が発散しない範囲に収める
    if (this.dt !== dt) { this.dt = dt; const m = Math.min(this.a.mass(), this.b.mass()); this.K = Math.min(this.K, .25 * m / dt ** 2); this.C = Math.min(this.C, .25 * m / dt) }
    const A = wp(this.a, this.pa), B = wp(this.b, this.pb), d = B.clone().sub(A), L = d.length() || 1e-6; d.divideScalar(L); const x = L - this.len; if (x <= 0) { this.T = 0; return } const v = velAt(this.b, B).sub(velAt(this.a, A)).dot(d); this.T = Math.max(0, Math.min(this.K * x + this.C * v, this.Tmax)); push(this.a, d.clone().multiplyScalar(this.T), A, dt); push(this.b, d.multiplyScalar(-this.T), B, dt) }
  draw() { const A = wp(this.a, this.pa), B = wp(this.b, this.pb), L = A.distanceTo(B), sag = Math.sqrt(Math.max(0, this.len ** 2 - L ** 2) * .375), p = []; for (let i = 0; i <= 10; i++) { const t = i / 10, q = A.clone().lerp(B, t); q.y = Math.max(.01, q.y - sag * 4 * t * (1 - t)); p.push(q) } this.mesh.geometry.dispose(); this.mesh.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 16, this.r, 6) }
  remove() { G.scene.remove(this.mesh); this.mesh.geometry.dispose() }
}
// 動くホース：両端の剛体に付いた口金どうしをたわませて結ぶ
export class Hose {
  constructor(a, pts, b, pts2, r = .011) { Object.assign(this, { a, pts, b, pts2, r }); this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), M.hose()); this.mesh.castShadow = true; G.scene.add(this.mesh); G.owned.push({ obj: this.mesh }) }
  draw() { const p = [...this.pts.map(q => wp(this.a, q)), ...this.pts2.map(q => wp(this.b, q))]; this.mesh.geometry.dispose(); this.mesh.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p, false, 'centripetal'), 18, this.r, 6) }
}
// 接地点ごとの摩擦：履帯の面が track の速さで動いているときの滑りから力を出す
const stick = new Map(); // 履帯ごとの「踏ん張り」：滑り出すまではばねのように支える
export function beltFriction(rb, col, trackV, mu, dt) {
  let st = stick.get(col); if (!st) stick.set(col, st = { z: new THREE.Vector3(), N: 0 }); const acc = new THREE.Vector3(); let nn = 0;
  let drag = 0, load = 0; const h = dt; const fwd = wd(rb, { x: 0, y: 0, z: -1 });
  G.world.contactPairsWith(col, o => G.world.contactPair(col, o, (m, flip) => {
    const n = v3(m.normal()); if (flip) n.negate(); // col から相手へ向く
    const up = n.clone().negate(), k = m.numSolverContacts(); let imp = 0; for (let i = 0; i < m.numContacts(); i++) imp += m.contactImpulse(i); if (!k || imp <= 0) return; const Nf = imp / h / k; load += imp / h;
    const other = o.parent();
    for (let i = 0; i < k; i++) { const p = v3(m.solverContactPoint(i)); const t = fwd.clone().addScaledVector(up, -fwd.dot(up)).normalize(); const slip = velAt(rb, p); if (other && other.isDynamic()) slip.sub(velAt(other, p)); slip.addScaledVector(up, -slip.dot(up)).addScaledVector(t, -trackV); acc.addScaledVector(slip, Nf); nn += Nf; const f = slip.multiplyScalar(-Nf / 9.81 / dt * .10).addScaledVector(st.z, -5e5 * Nf / Math.max(st.N, Nf)); const F = f.length(); if (F > mu * Nf) f.multiplyScalar(mu * Nf / F); push(rb, f, p, dt); if (other && other.isDynamic()) push(other, f.clone().negate(), p, dt); drag += f.dot(t) }
  }));
  st.N = load; if (nn > 0) st.z.addScaledVector(acc, dt / nn); const lim = mu * load / 5e5; if (st.z.length() > lim) st.z.setLength(lim); return { drag, load };
}
export function ownGroup(o) { G.scene.add(o); G.owned.push({ obj: o }); return o }
