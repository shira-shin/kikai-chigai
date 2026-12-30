import { THREE } from './core.js';
export const GROUP = (0x0002 << 16) | 0xfffd; // 自機どうしは当たらない（関節の可動域で制限する）
export const INFO = { machine: true };
export const axis = (k, n, p) => (+k[p] || 0) - (+k[n] || 0);
export function frameAt(s) { const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.yaw || 0), o = new THREE.Vector3(s.pos.x, s.pos.y, s.pos.z), rx = a => { const r = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a); return { x: r.x, y: r.y, z: r.z, w: r.w } }; return { rx, p: (x, y, f) => { const v = new THREE.Vector3(x, y, -f).applyQuaternion(q).add(o); return { x: v.x, y: v.y, z: v.z } }, r: (a = 0) => { const r = q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a)); return { x: r.x, y: r.y, z: r.z, w: r.w } } } }
import { body, collider, link, RAPIER } from './core.js';
import { hinge, wd, torque, v3 } from './mech.js';
// 実体の車輪：円筒の剛体を車軸でつなぎ、駆動はトルク、推進力は路面との摩擦から生まれる
export function wheel(T, parent, pa, at, r, w, mass, mesh, o = {}) {
  const rb = body({ pos: T.p(...at), rot: T.r(0), sleep: false, angDamp: .01 }), half = Math.SQRT1_2;
  const c = collider(rb, { cyl: [w / 2, r] }, { rot: { x: 0, y: 0, z: half, w: half }, mass, friction: o.mu ?? .95, restitution: 0, groups: GROUP, info: INFO }); c.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Average);
  const j = hinge(parent, pa, rb, { x: 0, y: 0, z: 0 }); j.configureMotorModel(RAPIER.MotorModel.ForceBased); link(rb, mesh);
  return { rb, r, j, spin() { const a = wd(parent, { x: 1, y: 0, z: 0 }); return -v3(rb.angvel()).sub(v3(parent.angvel())).dot(a) }, drive(t, dt) { if (!t) return; const a = wd(parent, { x: 1, y: 0, z: 0 }); torque(rb, a, -t, dt); torque(parent, a, t, dt) }, brake(Tb) { const w = Math.abs(this.spin()); j.configureMotorVelocity(0, Math.max(.05, Tb / Math.max(w, .2))) } };
}
export const ackermann = (d, wb, half) => { if (Math.abs(d) < 1e-3) return [d, d]; const R = wb / Math.tan(d); return [Math.atan(wb / (R - half)), Math.atan(wb / (R + half))] }; // [左(x<0), 右]
