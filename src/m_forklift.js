// 2.5トン積みエンジン式カウンターバランスフォークリフト
import { THREE, RAPIER, G, body, collider, link } from './core.js';
import { M, Build, plate, box, cylX, cylY, cylZ, tube, sphere, textDecal, placeDecal, tyre, latheX } from './kit.js';
import { FY, wp, wd, velAt, push, hinge, slide, Ram, ramView, Oil, Hose, ownGroup, v3, qt } from './mech.js';
import { GROUP, INFO, axis, frameAt, wheel, ackermann } from './m_common.js';
import * as A from './audio.js';
const D = Math.PI / 180;
export function forklift(spawn) {
  const T = frameAt(spawn), parts = [], mk = (f, y, x = 0, o = {}) => { const rb = body({ pos: T.p(x, y, f), rot: T.r(0), sleep: false, angDamp: .02, ...o }); parts.push(rb); return rb };
  const col = (rb, s, m, f = 0, y = 0, x = 0, o = {}) => collider(rb, s, { offset: FY(f, y, x), mass: m, friction: .5, groups: GROUP, info: INFO, ...o });
  const FA = .62, RA = -.98, WB = FA - RA, rF = .335, rR = .27;
  const ch = mk(0, 0); col(ch, { box: [.44, .24, .62] }, 1230, .05, .55); col(ch, { box: [.53, .36, .24] }, 1640, -1.14, .66); col(ch, { box: [.50, .03, .62] }, 70, -.22, 2.05); for (const x of [-.46, .46]) col(ch, { box: [.03, .55, .03] }, 8, .40, 1.45, x);
  const B = new Build(), O = M.orange(), K = M.black(), C = M.grey();
  // 車体
  B.add(plate([[-.92, .26], [.78, .26], [.78, .50], [.50, .62], [-.92, .62]], .74, { r: .04 }), K); // フレーム
  for (const s of [-1, 1]) { B.add(plate([[-.62, .30], [.22, .30], [.22, .58], [.16, .66], [-.62, .66]], .17, { r: .04 }), O, [s * .455, 0, 0]).add(box(.15, .02, .42), M.rubber(), [s * .46, .40, -.02]).add(box(.13, .05, .4, .02), K, [s * .465, .375, -.02]);
    const fd = []; for (let i = 0; i <= 14; i++) { const a = i / 14 * Math.PI * .92 + .05; fd.push([FA + Math.cos(a) * .40, rF + Math.sin(a) * .40]) } B.add(plate([...fd, ...fd.slice().reverse().map(p => [FA + (p[0] - FA) * .93, rF + (p[1] - rF) * .93])], .24, { r: .004, bev: .003 }), O, [s * .475, 0, 0]) }
  // エンジンフードと座席
  B.add(plate([[-.90, .62], [.02, .62], [.02, .92], [-.05, 1.0], [-.86, 1.04], [-.92, .98]], .84, { r: .05, bev: .03 }), O).add(box(.86, .02, .015), K, [0, .70, .022]); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) B.add(box(.006, .012, .22), K, [s * .422, .74 + i * .03, -.62]);
  B.add(box(.50, .12, .48, .06, .035), M.seat(), [0, 1.10, -.36]).add(box(.50, .52, .12, .06, .035), M.seat(), [0, 1.38, -.62], [-.14, 0, 0]).add(box(.3, .05, .3), K, [0, 1.03, -.36]); for (const s of [-1, 1]) B.add(box(.05, .09, .38, .03), M.seat(), [s * .27, 1.18, -.38]);
  // カウンターウェイト：鋳物の丸い尻
  const cw = [], n = 22; for (let i = 0; i <= n; i++) { const a = Math.PI + i / n * Math.PI; cw.push([Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** .5 * .565, -1.02 + Math.sin(a) * .39]) } const pl = [[.565, -.92], [-.565, -.92], ...cw], solid = (sc, h) => { const g = plate(pl.map(p => [-.92 + (p[1] + .92) * sc, p[0] * (.9 + sc * .1)]), h, { r: .015, bev: .03 }); g.rotateZ(Math.PI / 2); return g };
  B.add(solid(1, .40), C, [0, .50, 0]).add(solid(.97, .30), O, [0, .86, 0]).add(solid(.90, .06), O, [0, 1.03, 0]); B.add(cylZ(.045, .05), K, [0, .52, -1.40]).add(cylY(.018, .12), M.steel(), [0, .55, -1.39]);
  for (let i = 0; i < 7; i++) B.add(box(.36, .012, .02), K, [0, .78 + i * .026, -1.405]); B.add(cylY(.03, .2), M.cast(), [-.40, 1.05, -.98]);
  // ダッシュ・ハンドル・レバー
  B.add(plate([[.30, .50], [.56, .50], [.52, 1.12], [.40, 1.18], [.34, 1.10]], .66, { r: .03, bev: .015 }), K).add(cylZ(.025, .3), K, [0, 1.20, .28], [.9, 0, 0]); const st = new THREE.TorusGeometry(.17, .014, 10, 40); st.rotateX(Math.PI / 2); B.add(st, M.plastic(), [0, 1.31, .16], [-.55, 0, 0]).add(cylY(.05, .03), M.plastic(), [0, 1.29, .16], [-.55, 0, 0]); for (let i = 0; i < 3; i++) B.add(box(.02, .012, .32), M.plastic(), [0, 1.30, .16], [-.55, i * 2.09, 0]); B.add(cylY(.018, .06), M.plastic(), [-.13, 1.36, .10], [-.55, 0, 0]);
  for (let i = 0; i < 3; i++) B.add(cylY(.008, .2), M.steel(), [.18 + i * .06, 1.24, .32], [.35, 0, 0]).add(sphere(.02), M.plastic(), [.18 + i * .06, 1.34, .355]); B.add(box(.22, .10, .02), M.tint(), [-.17, 1.13, .345], [-.5, 0, 0]); for (const x of [.08, .22]) B.add(box(.08, .012, .14), M.rubber(), [x, .60, .24], [.6, 0, 0]); B.add(box(.8, .015, .3), M.rubber(), [0, .625, .16]);
  // ヘッドガード
  for (const s of [-1, 1]) { B.add(tube([[s * .47, .66, .47], [s * .47, 1.3, .44], [s * .465, 1.96, .33], [s * .46, 2.05, .24], [s * .46, 2.07, -.4], [s * .46, 2.05, -.76], [s * .465, 1.94, -.86], [s * .48, 1.0, -.95]], .028, 60, 10), K); B.add(cylY(.012, .5), K, [s * .50, 1.45, -.86]) } for (let i = 0; i < 9; i++) B.add(box(.9, .035, .014), K, [0, 2.07, .2 - i * .115]);
  for (const s of [-1, 1]) B.add(box(.11, .10, .06, .025), K, [s * .50, 1.74, .44]).add(cylZ(.042, .012), M.lampW(), [s * .50, 1.74, .475]).add(box(.05, .15, .03), M.lampR(), [s * .47, 1.75, -.955]).add(box(.05, .05, .032), M.lampO(), [s * .47, 1.86, -.955]); B.add(cylY(.045, .10), M.lampO(), [.3, 2.14, -.7]).add(cylY(.05, .02), K, [.3, 2.09, -.7]).add(tube([[.49, 1.6, .42], [.6, 1.66, .42]], .008), K).add(box(.03, .19, .13, .03), K, [.62, 1.68, .42], [0, 1.3, 0]);
  const cg = B.done(); for (const s of [1, -1]) { placeDecal(cg, textDecal('KFG25', .3, .09, { color: '#15171a' }), s * .4275, .93, -.30, s > 0 ? 'right' : 'left'); placeDecal(cg, textDecal('2500', .16, .07, { color: '#f4f4f0' }), s * .542, .53, -.45, s > 0 ? 'right' : 'left') } placeDecal(cg, textDecal('KFG25', .42, .12, { color: '#f0f0ea' }), 0, .60, -1.436, 'back'); link(ch, cg);
  // ---- 車輪：前2輪駆動、後ろは中央で揺れる車軸に操舵ナックル ----
  const wm = (r, w, lug) => { const b = new Build(); tyre(b, r, w, { rimR: r * .55, lug }); b.add(latheX([[r * .55, -w * .4], [r * .52, -w * .1], [r * .3, w * .02], [r * .3, w * .10], [r * .52, 0], [r * .56, w * .42]], 36), M.white()); b.add(cylX(r * .2, w * .7), M.cast()); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; b.bolt(w * .10, Math.sin(a) * r * .38, Math.cos(a) * r * .38, 'x', .016); b.bolt(-w * .10, Math.sin(a) * r * .38, Math.cos(a) * r * .38, 'x', .016) } return b.done() };
  const fw = [-1, 1].map(s => wheel(T, ch, FY(FA, rF, s * .48), [s * .48, rF, FA], rF, .18, 48, wm(rF, .18, true), { mu: .9 }));
  const ax = mk(RA, rR); col(ax, { box: [.30, .05, .06] }, 95); hinge(ch, FY(RA, rR), ax, FY(0, 0), { x: 0, y: 0, z: 1 }, [-3 * D, 3 * D]); const ab = new Build(); ab.add(box(.74, .10, .12, .02), M.cast()).add(cylZ(.05, .3), M.steel()).add(cylX(.032, .56), M.grey(), [0, .02, .10]).add(cylX(.016, .74), M.chrome(), [0, .02, .10]); link(ax, ab.done());
  const kn = [], rw = []; for (const s of [-1, 1]) { const k = mk(RA, rR, s * .39); col(k, { box: [.04, .06, .04] }, 14); const j = hinge(ax, FY(0, 0, s * .39), k, FY(0, 0), { x: 0, y: 1, z: 0 }, [-1.4, 1.4]); const b = new Build(); b.add(cylY(.035, .17), M.cast()).add(box(.05, .03, .13), M.cast(), [0, .02, .05]); link(k, b.done()); kn.push(j); rw.push(wheel(T, k, FY(0, 0, s * .085), [s * .475, rR, RA], rR, .15, 26, wm(rR, .15, true), { mu: .9 })) }
  // ---- マスト：外レール → 内レール → バックレスト＋フォーク ----
  const PV = [.68, .335], out = mk(...PV), OF = .20; for (const s of [-1, 1]) col(out, { box: [.035, .92, .06] }, 105, OF, .66, s * .33);
  const rail = (b, x, y0, y1, f, d, mat) => { const h = y1 - y0; b.add(box(.018, h, d, .003), mat, [x, (y0 + y1) / 2, f]); for (const k of [-1, 1]) b.add(box(.045, h, .016, .003), mat, [x - Math.sign(x) * .022, (y0 + y1) / 2, f + k * (d / 2 - .008)]) };
  const ob = new Build(); for (const s of [-1, 1]) { rail(ob, s * .355, -.27, 1.60, OF, .13, K); ob.add(plate([[-.05, -.05], [.16, -.12], [.16, .14], [-.05, .05]], .05, { r: .04 }), K, [s * .30, 0, 0]).add(plate([[.12, .50], [.10, .585], [.14, .66]], .04, { r: .02 }), K, [s * .38, 0, 0]); ob.add(cylX(.03, .09), M.steel(), [s * .38, .585, .12]) } for (const [y, f] of [[-.22, OF], [.75, .13], [1.57, .13]]) ob.add(box(.71, .10, .03), K, [0, y, f]); link(out, ob.done());
  hinge(ch, FY(...PV), out, FY(0, 0), undefined, [-6.5 * D, 12.5 * D]);
  const inn = mk(PV[0] + OF, PV[1] - .22), ib = new Build(); for (const s of [-1, 1]) { col(inn, { box: [.02, .90, .05] }, 12, 0, .92, s * .29); rail(ib, s * .315, 0, 1.84, 0, .105, C); ib.add(cylX(.045, .03), M.worn(), [s * .27, 1.72, .03]) } for (const y of [.06, .95, 1.80]) ib.add(box(.62, .08, .025), C, [0, y, -.05]); link(inn, ib.done()); const inJ = slide(out, FY(OF, -.22), inn, FY(0, 0), { x: 0, y: 1, z: 0 }, [-.01, 1.51]);
  const FK = .055 - (PV[1] - .22), car = mk(PV[0] + OF, PV[1] - .22, 0, { ccd: true }), cb = new Build(), fInfo = { ...INFO, tool: 'fork' }; col(car, { box: [.50, .22, .02] }, 95, .12, .30); col(car, { box: [.50, .28, .012] }, 26, .13, .84); slide(out, FY(OF, -.22), car, FY(0, 0), { x: 0, y: 1, z: 0 }, [0, 3.0]);
  for (const y of [.12, .47]) cb.add(box(1.0, .075, .035), K, [0, y, .10]); for (const s of [-1, 1]) { cb.add(box(.03, .44, .09), K, [s * .25, .29, .05]); for (const y of [.12, .45]) cb.add(cylX(.045, .035), M.worn(), [s * .285, y, 0]);
    col(car, { box: [.061, .019, .535] }, 34, .69, FK - .019, s * .24, { friction: .35, info: fInfo }); col(car, { box: [.061, .25, .02] }, 12, .145, .22, s * .24, { info: fInfo });
    cb.add(plate([[.125, FK - .038], [.18, FK - .04], [1.20, FK - .022], [1.225, FK - .008], [1.20, FK], [.185, FK], [.165, FK + .02], [.165, .53], [.125, .53]], .122, { r: .012 }), M.steel(), [s * .24, 0, 0]).add(plate([[.09, .47], [.165, .47], [.165, .55], [.09, .55]], .10, { r: .01 }), M.steel(), [s * .24, 0, 0]); }
  for (const x of [-.49, -.33, -.165, 0, .165, .33, .49]) cb.add(box(.022, .62, .022), K, [x, .82, .13]); for (const y of [.54, 1.13]) cb.add(box(1.0, .03, .025), K, [0, y, .13]); link(car, cb.done());
  const tilt = [-1, 1].map(s => new Ram(ch, FY(.24, .82, s * .38), out, FY(.12, .585, s * .38), { bore: .065, rod: .032, min: .435, max: .635, speed: .035, K: 2.5e6, C: 25000, paint: K }));
  const lift = new Oil({ bore: .045, rod: .035, n: 2, min: 0, max: 1.5, speed: .26, K: 3e6, C: 36000, pmax: 18e6, single: true }), lv = [-1, 1].map(() => ramView({ bore: .05, rod: .035, min: 1.52, max: 3.02, w: .03, paint: K }));
  const chainM = [-1, 1].map(() => { const m = new THREE.Mesh(new THREE.BoxGeometry(.03, 1, .012), M.steel()); return ownGroup(m) });
  let steer = 0, gas = 0; A.hum('engine');
  return {
    id: 'forklift', name: 'フォークリフト KFG25', maker: '最大荷重 2,500 kg ／ 車両質量 3,690 kg', parts, chassis: ch, dof: 7, camDist: 7.5, tool: car,
    controls: [['W S', '前進・後進'], ['A D', 'ハンドル（後輪が切れる）'], ['I K', 'リフト 上昇・下降'], ['J L', 'ティルト 後傾・前傾'], ['Space', '駐車ブレーキ'], ['Shift', '押している間は微速']],
    update(dt, k) {
      const fine = (k.ShiftLeft || k.ShiftRight) ? .3 : 1, thr = axis(k, 'KeyS', 'KeyW') * fine, st = axis(k, 'KeyD', 'KeyA'), up = wd(out, { x: 0, y: 1, z: 0 });
      steer += THREE.MathUtils.clamp(st * 68 * D - steer, -dt * 1.5, dt * 1.5); const ang = ackermann(-steer, WB, .39); kn.forEach((j, i) => j.configureMotorPosition(ang[1 - i], 90000, 700));
      gas += THREE.MathUtils.clamp(thr - gas, -dt * 2, dt * 2); const w = (fw[0].spin() + fw[1].spin()) / 2, v = w * rF; this.speed = v; const stop = k.Space || (!thr && Math.abs(v) < 1.2);
      for (const h of fw) { h.brake(k.Space ? 4000 : stop ? 2200 : thr ? 0 : 420); if (thr) h.drive(THREE.MathUtils.clamp((gas * 3.6 - h.spin() * rF) * 2600, -2700, 2700), dt) }
      for (const t of tilt) t.step(-axis(k, 'KeyL', 'KeyJ') * fine, dt); // 後傾＝縮む
      // シリンダーは内マストを押し、チェーンが荷台を2倍動かす（荷台が受ける力は半分）。下降は荷の重さだけで下がる
      const li = axis(k, 'KeyK', 'KeyI') * fine, pC = v3(car.worldCom()), z = v3(car.translation()).sub(wp(out, FY(OF, -.22))).dot(up), vz = v3(car.linvel()).sub(velAt(out, v3(car.translation()))).dot(up);
      const F = lift.force(z / 2, vz / 2, li, dt); push(car, up.clone().multiplyScalar(F / 2), pC, dt); push(out, up.clone().multiplyScalar(-F / 2), pC, dt); inJ.configureMotorPosition(Math.max(0, z / 2), 20000, 280);
      this.height = z; this.load = (this.load || 0) + (F / 2 / 9.81 - 217 - (this.load || 0)) * dt * 5; A.setHum('engine', .22 + Math.abs(v) / 9 + Math.abs(lift.valve) * .25, Math.abs(li) * .5 + Math.abs(gas) * .3);
    },
    draw() { for (const t of tilt) t.draw(); lv.forEach((f, i) => { const x = (i ? 1 : -1) * .40; f(wp(out, FY(OF - .02, -.24, x)), wp(inn, FY(-.02, 1.52, x))) }); chainM.forEach((m, i) => { const x = (i ? 1 : -1) * .27, A1 = wp(inn, FY(.075, 1.72, x)), B1 = wp(car, FY(.075, .5, x)); m.position.copy(A1).add(B1).multiplyScalar(.5); m.quaternion.copy(qt(inn.rotation())); m.scale.y = A1.distanceTo(B1) }) },
    gauges() { return [['速度', Math.abs((this.speed || 0) * 3.6).toFixed(1), 'km/h', Math.abs(this.speed || 0) / 5], ['揚高', Math.max(0, this.height || 0).toFixed(2), 'm', (this.height || 0) / 3], ['荷重', Math.max(0, Math.round((this.load || 0) / 5) * 5), 'kg', (this.load || 0) / 2500], ['リフト圧', lift.p.toFixed(1), 'MPa', lift.p / 18]] },
    cockpit() { return { pos: wp(ch, FY(-.36, 1.80)), dir: wd(ch, { x: 0, y: -.32, z: -1 }), up: wd(ch, { x: 0, y: 1, z: 0 }) } },
  };
}
