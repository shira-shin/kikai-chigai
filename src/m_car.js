// 1.5L セダン（全長4.40m、全幅1.695m、車両質量 1,190kg、前輪駆動、4速AT）
import { THREE, RAPIER, G, body, collider, link } from './core.js';
import { M, Build, box, cylX, cylZ, cylY, tube, sphere, textDecal, placeDecal, tyre, latheX, plate, ringX } from './kit.js';
import { FY, wp, wd, velAt, push, hinge, slide, Rope, v3 } from './mech.js';
import { GROUP, INFO, axis, frameAt, wheel, ackermann } from './m_common.js';
import * as A from './audio.js';
const D = Math.PI / 180, AX = 1.30, R = .298;
const curve = (p) => (x) => { if (x <= p[0][0]) return p[0][1]; for (let i = 1; i < p.length; i++) if (x <= p[i][0]) { const a = p[i - 1], b = p[i], m = (j) => { const q = p[Math.max(0, j - 1)], r = p[Math.min(p.length - 1, j + 1)]; return (r[1] - q[1]) / (r[0] - q[0]) }, h = b[0] - a[0], t = (x - a[0]) / h; return (2 * t ** 3 - 3 * t * t + 1) * a[1] + (t ** 3 - 2 * t * t + t) * h * m(i - 1) + (3 * t * t - 2 * t ** 3) * b[1] + (t ** 3 - t * t) * h * m(i) } return p[p.length - 1][1] };
// 車体の外形線（f=前後, 単位m）
const yTop = curve([[-2.22, .80], [-2.12, .93], [-1.6, .985], [-.9, .965], [0, .935], [.8, .905], [1.4, .86], [1.85, .79], [2.06, .725], [2.12, .67]]), wid = curve([[-2.22, .52], [-2.15, .655], [-2.03, .75], [-1.8, .81], [-1.3, .838], [-.3, .8475], [.6, .845], [1.3, .832], [1.7, .785], [1.95, .69], [2.06, .59], [2.12, .47]]), yCen = curve([[-2.22, .83], [-2.1, .985], [-1.6, 1.035], [.8, .985], [1.4, .925], [1.85, .855], [2.06, .785], [2.12, .70]]);
const arch = (f, c) => { const d = Math.abs(f - c); return d < .348 ? R + .012 + Math.sqrt(.348 ** 2 - d * d) : 0 }, yBot = (f) => Math.max(.195 + (Math.abs(f) > 1.9 ? (Math.abs(f) - 1.9) * .12 : 0), arch(f, AX), arch(f, -AX));
const sideX = (f, y) => { const t = (y - .56) / .40; return wid(f) - .045 * t * t - .02 * Math.max(0, t) ** 3 + .006 * Math.exp(-(((y - .79) / .03) ** 2)) };
function grid(nu, nv, fn, flip) { const p = [], uv = [], ix = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = fn(i / nu, j / nv); p.push(q[0], q[1], -q[2]); uv.push(i / nu, j / nv) } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; flip ? ix.push(a, c, b, b, c, d) : ix.push(a, b, c, b, d, c) } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return g }
const lerp = (a, b, t) => a + (b - a) * t;
let CP; // 客室まわりの外板。運転席から見るときだけ消す
function shell() {
  for (const k of ['carPaint', 'plastic', 'hose', 'tint', 'lampW', 'lampO', 'lampR']) M[k]().side = THREE.DoubleSide;
  const B = new Build(), P = M.carPaint(), K = M.plastic(), Bk = M.hose(), gl = M.tint(); CP ??= P.clone(); B.add(box(1.34, .20, .46, .05, .03), K, [0, .80, .74]).add(box(.34, .10, .16, .04), K, [.36, .92, .62]).add(new THREE.TorusGeometry(.18, .014, 10, 36), Bk, [.36, .86, .40], [-.42, 0, 0]).add(box(.32, .03, .03), Bk, [.36, .86, .40]);
  for (const s of [-1, 1]) {
    const fl = s < 0, S = (f0, f1, y0, y1, o, mat, nu = 24, nv = 8) => B.add(grid(nu, nv, (u, v) => { const f = lerp(f0, f1, u), y = lerp(typeof y0 === 'function' ? y0(f) : y0, typeof y1 === 'function' ? y1(f) : y1, v); return [s * (sideX(f, y) + o), y, f] }, fl), mat);
    S(-2.22, 2.12, yBot, yTop, 0, P, 260, 14);
    // 肩の面・側窓まわり
    B.add(grid(90, 3, (u, v) => { const f = lerp(-1.66, .92, u), y = yTop(f); return [s * lerp(sideX(f, y), .70, v), y + .022 * Math.sin(v * 1.57), f] }, fl), P);
    const gh = (u, v, o = 0) => { const f = lerp(lerp(-1.64, -.99, v), lerp(.88, .13, v), u), y = lerp(yTop(f) + .02, 1.395, v); return [s * (lerp(.70, .555, v) + .018 * Math.sin(v * 3.14) + o), y, f] }; B.add(grid(60, 10, (u, v) => gh(u, v), fl), CP); B.add(tube([[s * .675, .95, .86], [s * .62, 1.19, .50], [s * .535, 1.385, .13]], .026, 20, 8), K).add(tube([[s * .69, .95, -.22], [s * .53, 1.385, -.30]], .035, 12, 8), K);
    for (const [a, b, c, d] of [[.095, .115, .50, .495], [.525, .52, .955, .925]]) B.add(grid(26, 8, (u, v) => { const vv = lerp(.05, .90, v); return gh(lerp(lerp(a, b, v), lerp(c, d, v), u), vv, .004) }, fl), gl);
    const ln = (pts) => B.add(tube(pts.map(([f, y]) => [s * (sideX(f, y) + .0005), y, f]), .0028, 40, 5), Bk), col = (f, lean = 0) => { const p = []; for (let i = 0; i <= 8; i++) { const y = lerp(yBot(f) + .02, yTop(f), i / 8); p.push([f + lean * (y - .6), y]) } return p };
    ln(col(.80, -.05)); ln(col(-.20)); { const p = []; for (let i = 0; i <= 10; i++) { const y = lerp(.52, yTop(-1.1), i / 10); p.push([-1.22 + .16 * Math.exp(-(((y - .52) / .16) ** 2)) + .02, y]) } ln(p) } ln([[-.92, .235], [-.2, .235], [.80, .235]]); ln([[1.66, .30], [1.72, .56], [1.78, .60]]); ln([[-1.70, .30], [-1.76, .60], [-1.80, .72]]);
    for (const f of [-.10, -.92]) B.add(box(.02, .026, .17, .012), P, [s * (sideX(f, .80) + .016), .80, f]).add(box(.004, .035, .12, .01), Bk, [s * (sideX(f, .80) + .002), .80, f]);
    S(1.70, 2.10, (f) => yTop(f) - .135 - (f - 1.7) * .02, (f) => yTop(f) - .022 - (2.1 - f) * .05, .002, M.tint(), 20, 4); S(1.90, 2.085, (f) => yTop(f) - .115, (f) => yTop(f) - .04, .005, M.lampW(), 12, 4); S(1.74, 1.84, (f) => yTop(f) - .10, (f) => yTop(f) - .055, .005, M.lampO(), 6, 3); S(-2.205, -1.93, (f) => .70, (f) => yTop(f) - .015, .004, M.lampR(), 16, 6); S(-2.18, -2.02, .745, .79, .006, M.lampW(), 8, 2);
    B.add(box(.05, .11, .17, .04, .02), P, [s * .92, .995, .60]).add(box(.004, .085, .14, .03), M.chrome(), [s * .92, .995, .512], [0, Math.PI / 2, 0]).add(box(.10, .03, .05), K, [s * .86, .955, .61]); S(-.93, .93, .185, .245, .006, K, 30, 2);
    B.add(grid(24, 6, (u, v) => { const a = lerp(.02, 3.12, u); return [s * lerp(.80, .52, v), R + .012 + Math.sin(a) * .35, AX + Math.cos(a) * .35] }, !fl), Bk).add(grid(24, 6, (u, v) => { const a = lerp(.02, 3.12, u); return [s * lerp(.80, .52, v), R + .012 + Math.sin(a) * .35, -AX + Math.cos(a) * .35] }, !fl), Bk);
  }
  const X = (f0, f1, nu, nv, fn, mat) => B.add(grid(nu, nv, (u, v) => { const f = lerp(f0, f1, v), t = u * 2 - 1; return fn(f, t, v) }), mat), over = (f, t) => { const y = yTop(f); return [t * sideX(f, y), y + (yCen(f) - y) * (1 - Math.abs(t) ** 2.6), f] };
  X(.80, 2.12, 30, 44, over, P); X(-2.22, -1.55, 30, 20, over, P);
  const bow = (t) => 1 - t * t; X(0, 1, 26, 12, (f, t, v) => [t * lerp(.70, .555, v), lerp(.945 + .045 * bow(t), 1.395 + .035 * bow(t), v) + .02 * Math.sin(v * 3.14), lerp(.88 + .13 * bow(t), .13 + .07 * bow(t), v)], CP); X(0, 1, 26, 12, (f, t, v) => { t *= .93; v = lerp(.04, .93, v); return [t * lerp(.70, .555, v), lerp(.945 + .045 * bow(t), 1.395 + .035 * bow(t), v) + .02 * Math.sin(v * 3.14) + .003, lerp(.88 + .13 * bow(t), .13 + .07 * bow(t), v) + .004] }, gl);
  B.add(grid(26, 12, (u, v) => { const t = 1 - u * 2; return [t * lerp(.70, .555, v), lerp(1.0 + .035 * bow(t), 1.395 + .035 * bow(t), v) + .025 * Math.sin(v * 3.14), lerp(-1.64 - .06 * bow(t), -.99 - .05 * bow(t), v)] }), P).add(grid(26, 12, (u, v) => { const t = (1 - u * 2) * .90; v = lerp(.07, .92, v); return [t * lerp(.70, .555, v), lerp(1.0 + .035 * bow(t), 1.395 + .035 * bow(t), v) + .025 * Math.sin(v * 3.14) + .004, lerp(-1.64 - .06 * bow(t), -.99 - .05 * bow(t), v) - .004] }), gl);
  X(-.99, .13, 26, 26, (f, t, v) => [t * .555, 1.395 + .035 * bow(t) + .04 * Math.sin(v * 3.14) * (.35 + .65 * bow(t)), f + bow(t) * lerp(-.05, .07, v)], P);
  // 前後のバンパー面
  const cap = (f, d, y0, y1, w, o = 0, back) => grid(26, 8, (u, v) => { const t = (u * 2 - 1) * (back ? -1 : 1), y = lerp(y0, y1, v); return [t * w, y, f + d * ((1 - Math.abs(t * w / .50) ** 2) * .085 + .02 * Math.sin(v * 3.14) + o)] });
  B.add(cap(2.12, 1, .22, .69, .47), P).add(cap(2.12, 1, .24, .345, .40, .004), Bk).add(cap(2.12, 1, .52, .645, .34, .004), Bk); for (let i = 0; i < 4; i++) B.add(tube([-1, -.5, 0, .5, 1].map(t => [t * .32, .538 + i * .029, 2.146 + .085 * (1 - (t * .64) ** 2)]), .004, 20, 6), M.chrome()); B.add(cylZ(.032, .012), M.chrome(), [0, .583, 2.243]);
  B.add(cap(-2.22, -1, .23, .80, .52, 0, 1), P).add(cap(-2.22, -1, .24, .33, .5, .004, 1), K); B.add(tube([-1, 0, 1].map(t => [t * .50, .56, -2.325 + t * t * .09]), .003, 20, 5), Bk); B.add(box(.5, .02, .03), P, [0, .80, -2.30]);
  B.add(box(1.24, .02, 3.9), Bk, [0, .20, 0]).add(box(1.0, .42, 3.7, .05), Bk, [0, .42, -.05]); for (const s of [-1, 1]) B.add(tube([[s * .1 - .1, .985, .985], [s * .1 + .16, .992, .955], [s * .1 + .34, .975, .90]], .006), Bk);
  B.add(cylZ(.025, .12), M.chrome(), [-.42, .235, -2.24]).add(box(.06, .06, .22), M.cast(), [0, .30, -2.30]).add(cylY(.015, .06), M.steel(), [0, .36, -2.38]).add(sphere(.025), M.chrome(), [0, .40, -2.38]).add(box(.03, .025, .12), P, [0, 1.445, -.90]);
  const g = B.done(); const np = (y, f, face) => { const p = textDecal('転生 500 す 47-07', .33, .165, { bg: '#f2f2ec', color: '#0c5a34', size: .3 }); placeDecal(g, p, 0, y, f, face) }; np(.43, 2.235, 'front'); np(.68, -2.335, 'back'); placeDecal(g, textDecal('SALIO 1.5', .22, .04, { color: '#e8eaec' }), .36, .84, -2.268, 'back'); return g;
}
function carWheel(s) { const b = new Build(), w = .185; tyre(b, R, w, { rimR: .195, blocks: 40 }); b.add(latheX([[.195, -w * .45], [.182, -w * .35], [.178, w * .30], [.196, w * .44]], 48), M.silver()).add(cylX(.055, .05), M.silver(), [s * .045, 0, 0]); for (let i = 0; i < 7; i++) { const g = plate([[-.022, .03], [.022, .03], [.015, .185], [-.015, .185]], .03, { r: .006 }); g.translate(s * .055, 0, 0); g.rotateX(i / 7 * 6.283); b.add(g, M.silver()) } for (let i = 0; i < 4; i++) b.bolt(s * .072, Math.sin(i * 1.571) * .036, Math.cos(i * 1.571) * .036, 'x', .009); b.add(cylX(.128, .02, 40), M.worn(), [-s * .01, 0, 0]); return b.done() }

export function car(spawn) {
  const T = frameAt(spawn), parts = [], mk = (f, y, x = 0) => { const rb = body({ pos: T.p(x, y, f), rot: T.r(0), sleep: false, angDamp: .01, ccd: true }); parts.push(rb); return rb }, col = (rb, s, m, f = 0, y = 0, x = 0, o = {}) => collider(rb, s, { offset: FY(f, y, x), mass: m, friction: .35, groups: GROUP, info: INFO, ...o });
  const rb = mk(0, 0), h1 = []; for (const [f, y, w] of [[2.16, .24, .5], [2.16, .55, .5], [1.7, .25, .76], [1.7, .74, .72], [-2.26, .24, .5], [-2.26, .8, .55], [-1.9, .24, .78], [-1.9, .92, .74], [0, .22, .82], [0, .90, .82]]) h1.push(-w, y, -f, w, y, -f); col(rb, { hull: h1 }, 560); col(rb, { box: [.42, .16, .35] }, 260, 1.35, .45); col(rb, { box: [.55, .1, 1.3] }, 130, 0, .30);
  const h2 = []; for (const [f, y, w] of [[.88, .92, .70], [.13, 1.42, .55], [-.99, 1.42, .55], [-1.64, .98, .70]]) h2.push(-w, y, -f, w, y, -f); col(rb, { hull: h2 }, 80); link(rb, shell());
  // 足まわり：ハブが上下に動き、ばねとダンパーが車体を支える。前輪はハブごと操舵
  const W = []; for (const f of [AX, -AX]) for (const s of [-1, 1]) { const x = s * .74, hub = mk(f, R, x - s * .10); col(hub, { box: [.04, .06, .04] }, 24, 0, 0, 0, { friction: .1 }); slide(rb, FY(f, R, x - s * .10), hub, FY(0, 0), { x: 0, y: 1, z: 0 }, [-.10, .10]); let par = hub, sj = null; if (f > 0) { par = mk(f, R, x - s * .10); col(par, { box: [.03, .05, .03] }, 8, 0, 0, 0, { friction: .1 }); sj = hinge(hub, FY(0, 0), par, FY(0, 0), { x: 0, y: 1, z: 0 }, [-.7, .7]) } const w = wheel(T, par, FY(0, 0, s * .10), [x, R, f], R, .185, 17, carWheel(s), { mu: 1.05 }); W.push({ ...w, hub, f, s, sj, F0: (f > 0 ? 3150 : 2300), k: f > 0 ? 26000 : 23000 }) }
  const HK = FY(-2.38, .37); let steer = 0, tow = null, gear = 1, rpm = 850, gas = 0; A.hum('engine'); const ratio = [0, 3.45, 1.95, 1.28, .92], FD = 4.05;
  const m = {
    id: 'car', name: '乗用車 SALIO 1.5', maker: '車両質量 1,190 kg ／ 前輪駆動', parts, chassis: rb, dof: 2, camDist: 7.5, tool: rb,
    controls: [['W S', 'アクセル・ブレーキ／後退'], ['A D', 'ハンドル'], ['Space', 'サイドブレーキ'], ['G', '牽引ロープを後ろの物に掛ける・外す'], ['Shift', '押している間はそっと踏む']],
    update(dt, k, pressed = {}) {
      const fine = (k.ShiftLeft || k.ShiftRight) ? .35 : 1, thr = axis(k, 'KeyS', 'KeyW'), v = v3(rb.linvel()).dot(wd(rb, { x: 0, y: 0, z: -1 })), up = wd(rb, { x: 0, y: 1, z: 0 }), st = axis(k, 'KeyD', 'KeyA');
      steer += THREE.MathUtils.clamp(st * 34 * D / (1 + Math.abs(v) / 14) - steer, -dt * 1.1, dt * 1.1); const an = ackermann(steer, 2.6, .64);
      const br = (thr < 0 && v > .4) || (thr > 0 && v < -.4), rev = thr < 0 && !br; gas += THREE.MathUtils.clamp((br ? 0 : Math.abs(thr) * fine) - gas, -dt * 5, dt * 2.2);
      const wf = Math.abs((W[0].spin() + W[1].spin()) / 2), g = rev ? 3.2 : ratio[gear]; rpm += (Math.max(850 + gas * 1400, wf * g * FD * 9.55) - rpm) * Math.min(1, dt * 8); if (!rev) { if (rpm > 3600 + gas * 1900 && gear < 4) gear++; else if (rpm < 1500 && gear > 1 && wf * ratio[gear] * FD * 9.55 < 1400) gear-- } else gear = 1;
      const tq = Math.min(1, (900 + rpm) / 3600) * 138 * Math.max(0, 1 - Math.max(0, rpm - 5400) / 900) * gas * g * FD * .88 * (rev ? -1 : 1);
      const idle = !thr && Math.abs(v) < .6;
      for (const w of W) { // ばね・ダンパー・スタビライザー
        const p = v3(w.hub.translation()), a = wp(rb, FY(w.f, R, w.s * .64)), x = p.clone().sub(a).dot(up), dv = v3(w.hub.linvel()).sub(velAt(rb, p)).dot(up); w.x = x; const F = Math.max(0, w.F0 + w.k * x + (dv < 0 ? 2300 : 1500) * dv), Fs = -F; push(rb, up.clone().multiplyScalar(F), p, dt); push(w.hub, up.clone().multiplyScalar(Fs), p, dt);
        if (w.sj) w.sj.configureMotorPosition(w.s < 0 ? an[0] : an[1], 90000, 700); if (w.f > 0 && !br && gas > .01) w.drive(tq / 2 * THREE.MathUtils.clamp(1.6 - Math.abs(w.spin() * R - v) / 1.4, .1, 1), dt); // 空転したら出力を絞る(TCS)
         w.brake(br ? (w.f > 0 ? 900 : 420) * fine : (k.Space && w.f < 0) ? 1600 : idle ? 500 : gas < .05 ? (w.f > 0 ? 35 : 6) : 0);
      }
      for (const i of [0, 2]) { const f = (W[i].x - W[i + 1].x) * 14000; for (const [w, q] of [[W[i], f], [W[i + 1], -f]]) { const p = v3(w.hub.translation()); push(rb, up.clone().multiplyScalar(q), p, dt); push(w.hub, up.clone().multiplyScalar(-q), p, dt) } }
      const lv = v3(rb.linvel()); push(rb, lv.clone().multiplyScalar(-.38 * lv.length()), v3(rb.worldCom()), dt);
      if (pressed.KeyG) this.toggleTow(); tow?.step(dt); this.v = v; this.gearName = rev ? 'R' : idle ? 'N' : gear; A.setHum('engine', Math.min(1, rpm / 6200), gas);
    },
    toggleTow() {
      if (tow) { tow.remove(); tow = null; A.beep(440); return } const H = wp(rb, HK); let best = null, bd = 3.2, an = null, len = 0; for (const l of G.links) { const b = l.rb; try { if (!b.isDynamic() || parts.includes(b) || W.some(w => w.rb === b) || b.mass() < .3) continue; const a = b.userData?.ropeAnchor || { x: 0, y: -.1, z: 0 }, r0 = wp(b, a).distanceTo(H), d = r0 - ((i => i?.dead && !i.off ? 1.5 : i?.off ? -9 : 0)(G.colliderInfo.get(b.collider(0).handle))); if (r0 < 3.2 && d < bd) { bd = d; len = r0; best = b; an = a } } catch { } }
      if (!best) { A.beep(220); this.note = '届く範囲に掛けられる物がない（後ろのフックから3.2m以内）'; return } tow = new Rope(rb, HK, best, an, Math.max(1.4, len + .15), { K: 60000, C: 900, r: .009, mat: M.red() }); A.beep(880);
    },
    draw() { tow?.draw() }, wheels: W, get tow() { return tow },
    gauges() { return [['速度', Math.abs((this.v || 0) * 3.6).toFixed(0), 'km/h', Math.abs(this.v || 0) / 16], ['エンジン', Math.round(rpm / 50) * 50, 'rpm', rpm / 6200], ['ギア', this.gearName ?? 'N', '', 0], ['ロープ張力', tow ? Math.round(tow.T / 10) * 10 : '—', tow ? 'N' : '', tow ? tow.T / 8000 : 0]] },
    get steer() { return steer }, inside(on) { const g = M.tint(); if (g.transparent !== on) { g.transparent = on; g.needsUpdate = true } g.opacity = on ? .16 : 1; g.depthWrite = !on; CP.visible = !on },
    cockpit() { return { pos: wp(rb, FY(-.28, 1.16, .36)), dir: wd(rb, { x: 0, y: -.1, z: -1 }), up: wd(rb, { x: 0, y: 1, z: 0 }) } },
  }; return m;
}
