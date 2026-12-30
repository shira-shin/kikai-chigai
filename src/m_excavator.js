// 3トン級ミニショベル。寸法・圧力は同クラスの実機を参考にした値（全幅1.55m、最大掘削半径 約5m、24.5MPa）
import { THREE, RAPIER, G, body, collider, link } from './core.js';
import { M, Build, plate, box, cylX, cylY, cylZ, tube, sphere, textDecal, decal, placeDecal, roundPoly } from './kit.js';
import { FY, wp, wd, velAt, push, torque, hinge, angleX, angleY, Ram, ramView as ramView2, Oil, Hose, beltFriction, ownGroup, v3, qt } from './mech.js';
import { GROUP, INFO, axis, frameAt } from './m_common.js';
import * as A from './audio.js';

const D = Math.PI / 180;
// バケットのリンク機構（4節リンク）：アーム先端ピンを原点とした平面で解く
const LK = { arm: 1.30, D: [-.25, .045], rocker: .25, link: .27, ear: [-.015, .19], C: [-1.12, .215] };
export function fourBar(phi) {
  const c = Math.cos(phi), s = Math.sin(phi), F = [LK.ear[0] * c - LK.ear[1] * s, LK.ear[0] * s + LK.ear[1] * c], dx = F[0] - LK.D[0], dy = F[1] - LK.D[1], d = Math.hypot(dx, dy);
  const a = (LK.rocker ** 2 - LK.link ** 2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, LK.rocker ** 2 - a * a)); // D→F の左側の交点
  const K = [LK.D[0] + a * dx / d - h * dy / d, LK.D[1] + a * dy / d + h * dx / d]; return { F, K, L: Math.hypot(K[0] - LK.C[0], K[1] - LK.C[1]) };
}
const PHI = [-128 * D, 42 * D];

export function excavator(spawn) {
  const T = frameAt(spawn), parts = [];
  const mk = (f, y, a = 0, o = {}) => { const rb = body({ pos: T.p(0, y, f), rot: T.r(a), sleep: false, angDamp: .02, linDamp: 0, ...o }); parts.push(rb); return rb };
  const col = (rb, s, m, f = 0, y = 0, x = 0, a = 0, o = {}) => collider(rb, s, { offset: FY(f, y, x), rot: a ? T.rx(a) : undefined, mass: m, friction: .55, groups: GROUP, info: INFO, ...o });
  // ================= 下部走行体 =================
  const CY = .30, base = mk(0, CY);
  const SPR = { f: -.80, y: .30, r: .215 }, IDL = { f: .80, y: .285, r: .20 }, ROL = [-.5, -.17, .17, .5].map(f => ({ f, y: .125, r: .085 }));
  const raw = []; for (const c of [SPR, IDL, ...ROL, { f: 0, y: .50, r: .035 }]) for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; raw.push([c.f + Math.cos(a) * (c.r + .018), c.y + Math.sin(a) * (c.r + .018)]) }
  const hull = convex(raw), belt = resample(hull, 44), per = belt.len, pitch = per / 44;
  const tracks = [-1, 1].map(s => { const pts = []; for (const [f, y] of resample(hull, 26).p) for (const x of [-.15, .15]) { const n = Math.hypot(f, y - .3); pts.push(s * .625 + x, y - CY - (y < .3 ? .018 : -.018), -(f + Math.sign(f) * .018 * Math.min(1, n))) } return col(base, { hull: pts }, 330, 0, 0, 0, 0, { friction: 0, frictionMin: true }) });
  col(base, { box: [.42, .10, .42] }, 380, 0, .08);
  const B = new Build();
  B.add(plate([[-.5, -.1], [.5, -.1], [.42, .1], [-.42, .1]], .74, { r: .03 }), M.grey(), [0, .04, 0]).add(cylY(.36, .1, 40), M.cast(), [0, .19, 0]).add(cylY(.41, .035, 40), M.steel(), [0, .225, 0]);
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; B.bolt(Math.cos(a) * .385, .245, Math.sin(a) * .385, 'y', .011) }
  for (const s of [-1, 1]) {
    const x = s * .625; for (const f of [-.3, .3]) B.add(box(.36, .11, .15, .02), M.grey(), [s * .4, .02, f]);
    B.add(plate([[-.6, -.02], [-.66, .1], [.5, .1], [.62, .03], [.62, -.05], [-.5, -.07]], .13, { r: .02 }), M.grey(), [x, .015, 0]); // トラックフレーム
    // 走行モーターと起動輪
    B.add(cylX(.115, .16), M.grey(), [x - s * .02, SPR.y - CY, SPR.f]).add(cylX(.085, .05), M.cast(), [x + s * .09, SPR.y - CY, SPR.f]); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; B.bolt(x + s * .118, SPR.y - CY + Math.sin(a) * .062, SPR.f + Math.cos(a) * .062, 'x', .01) }
    for (const f of [-.35, .35]) B.add(cylX(.035, .16), M.cast(), [x, .50 - CY - .035, f * .1]);
    B.add(box(.02, .05, .22, .01), M.grey(), [x + s * .07, IDL.y - CY, .66]); // 誘導輪の張り装置
    for (const r of ROL) { for (const k of [-1, 1]) B.add(cylX(.085, .035), M.cast(), [x + k * .045, r.y - CY, r.f]); B.add(cylX(.045, .15), M.steel(), [x, r.y - CY, r.f]) }
  }
  link(base, B.done());
  const spin = [-1, 1].map(s => { // 回る部品
    const a = new Build(); const teeth = []; for (let i = 0; i < 38; i++) { const t = i / 38 * Math.PI * 2, r = i % 2 ? .172 : .208; teeth.push([Math.cos(t) * r, Math.sin(t) * r]) } a.add(plate(teeth, .04, { r: .006, holes: [0, 1, 2, 3, 4].map(i => [Math.cos(i * 1.2566) * .125, Math.sin(i * 1.2566) * .125, .024]) }), M.steel());
    const b = new Build(); b.add(cylX(.2, .04, 40), M.cast()).add(cylX(.172, .075, 40), M.cast()).add(cylX(.06, .1), M.steel()); for (let i = 0; i < 5; i++) b.add(cylX(.022, .078, 10), M.hose(), [0, Math.sin(i * 1.2566) * .115, Math.cos(i * 1.2566) * .115]);
    return { s, spr: ownGroup(a.done()), idl: ownGroup(b.done()), trav: 0, v: 0, press: 0 };
  });
  // 履帯：ゴムクローラーのラグを1枚ずつ
  const shoeB = new Build(); shoeB.add(box(.30, .02, pitch * 1.04, .003, .002), M.rubber()); for (const k of [-1, 1]) shoeB.add(box(.125, .026, .034, .006, .005), M.rubber(), [k * .078, -.022, k * .012]); for (const k of [-1, 1]) shoeB.add(box(.022, .034, .034, .006), M.cast(), [k * .032, .025, 0]);
  const shoeGeo = shoeB.done().children.map(m => ({ g: m.geometry, m: m.material })), shoes = shoeGeo.map(({ g, m }) => { const im = new THREE.InstancedMesh(g, m, 88); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; return ownGroup(im) });
  // ---- 排土板 ----
  const bl = mk(.62, .22, 0); col(bl, { box: [.775, .15, .018] }, 95, .5, -.03, 0, 0, { friction: .4, info: { ...INFO, tool: 'blade' } }); for (const x of [-.3, .3]) col(bl, { box: [.03, .03, .22] }, 10, .25, 0, x);
  const bb = new Build(); const arc = []; for (let i = 0; i <= 8; i++) { const a = -.62 + i / 8 * 1.24; arc.push([.98 - Math.cos(a) * .48, -.02 + Math.sin(a) * .28]) } bb.add(plate([...arc, ...arc.slice().reverse().map(p => [p[0] + .014, p[1]])], 1.55, { r: .001, bev: .001 }), M.yellow()); bb.add(box(1.55, .07, .02), M.worn(), [0, -.175, .592]);
  for (const x of [-.3, .3]) bb.add(plate([[-.03, -.035], [.5, -.06], [.5, .06], [-.03, .035]], .05), M.yellow(), [x, 0, 0]).add(cylX(.04, .08), M.cast(), [x, 0, 0]); bb.add(box(.6, .05, .05), M.yellow(), [0, 0, .3]).add(box(.06, .09, .06), M.cast(), [0, .06, .42]); link(bl, bb.done());
  hinge(base, FY(.62, -.08), bl, FY(0, 0), undefined, [-.3, .42]);
  const blRam = new Ram(base, FY(.45, .13), bl, FY(.42, .085), { bore: .08, rod: .045, min: .30, max: .56, speed: .11, K: 1.2e6, C: 9000 });

  // ================= 上部旋回体 =================
  const HY = .56, up = mk(0, HY); hinge(base, FY(0, HY - CY), up, FY(0, 0), { x: 0, y: 1, z: 0 });
  col(up, { box: [.72, .20, .60] }, 720, -.18, .24); col(up, { hull: tail(.74, .05, .62) }, 560); col(up, { box: [.46, .72, .5] }, 170, -.12, 1.16, -.2); col(up, { box: [.12, .16, .15] }, 60, .66, .26);
  const u = new Build(), Y = M.yellow(), K = M.black();
  u.add(box(1.36, .07, 1.3, .03), M.grey(), [0, .07, -.12]);
  // 機械室カバーとカウンターウェイト（後端の丸み）
  const plan = (r, f0) => { const s = []; s.push([.62, f0]); s.push([-.62, f0]); for (let i = 0; i <= 20; i++) { const a = Math.PI + i / 20 * Math.PI; s.push([Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** .42 * r * .97, Math.sin(a) * r]) } return s };
  const solid = (pts, h) => { const g = plate(pts.map(p => [p[1], p[0]]), h, { r: .02, bev: .014 }); g.rotateZ(Math.PI / 2); return g }; // [x,f] の平面図を高さ h に
  u.add(solid(plan(.76, -.62), .34), M.grey(), [0, .28, 0]); u.add(solid(plan(.745, -.55), .30), Y, [0, .60, 0]); u.add(solid(plan(.73, -.52), .05), Y, [0, .77, 0]);
  u.add(box(.60, .62, .62, .05), Y, [.40, .40, -.30]).add(box(.58, .30, .55, .05), Y, [.41, .26, .22]); // 右側：タンク・エンジン側
  u.add(cylY(.035, .03), K, [.55, .43, .30]).add(cylY(.045, .035), K, [.30, .43, .30]).add(cylY(.02, .26), M.cast(), [.58, .83, -.42]).add(tube([[.58, .9, -.42], [.58, 1.0, -.42], [.58, 1.03, -.5]], .022), M.cast());
  for (let i = 0; i < 9; i++) u.add(box(.006, .013, .3, .002, .001), K, [.703, .34 + i * .032, -.34]); for (const f of [-.05, -.52]) u.add(box(.012, .03, .06), K, [.704, .62, f]); u.add(box(.012, .02, .09), K, [.705, .57, -.28]);
  // 運転席
  u.add(box(.94, .06, .98, .02), K, [-.22, .14, .0]).add(box(.50, .26, .34, .05), K, [-.22, .30, -.22]); const seat = (h, y, f, a) => u.add(box(.48, h, .12, .05, .03), M.seat(), [-.22, y, f], [a, 0, 0]); u.add(box(.48, .11, .46, .05, .03), M.seat(), [-.22, .49, -.17]); seat(.5, .76, -.41, -.17); seat(.18, 1.09, -.47, -.1); for (const s of [-1, 1]) u.add(box(.07, .045, .30, .02, .015), M.seat(), [-.22 + s * .31, .66, -.16]).add(box(.13, .26, .34, .03), K, [-.22 + s * .33, .5, -.06]);
  for (const s of [-1, 1]) { u.add(cylY(.012, .13), M.steel(), [-.22 + s * .33, .69, .07]); u.add(cylY(.024, .11, 16, .029), M.plastic(), [-.22 + s * .33, .80, .07]); u.add(cylY(.028, .03, 14, .02), M.plastic(), [-.22 + s * .33, .86, .07]); u.add(cylY(.009, .5), M.steel(), [-.22 + s * .08, .43, .30], [.14, 0, 0]); u.add(sphere(.022), M.plastic(), [-.22 + s * .08, .68, .27]); u.add(box(.11, .02, .19), M.rubber(), [-.22 + s * .09, .2, .33], [.3, 0, 0]) }
  u.add(box(.16, .11, .03), M.plastic(), [.14, .82, .34], [.3, -.5, 0]);
  // キャビン：角パイプの骨組みとガラス
  const px = [-.65, .27], fF = .47, fB = -.50; const post = (x, f0, y0, f1, y1, w = .055) => { const dy = y1 - y0, df = f1 - f0, L = Math.hypot(dy, df); u.add(box(w, L, w, .012), K, [x, (y0 + y1) / 2, (f0 + f1) / 2], [-Math.atan2(df, dy), 0, 0]) };
  for (const x of px) { post(x, fF, .15, .36, 1.82); post(x, fB, .74, fB + .02, 1.82); post(x, -.10, .15, -.08, 1.82, .035) }
  u.add(plate([[-.56, 0], [.44, 0], [.40, .07], [-.50, .085]], 1.02, { r: .03, bev: .02 }), Y, [-.19, 1.83, 0]).add(box(.96, .05, .05), K, [-.19, .17, fF]).add(box(.96, .035, .04), K, [-.19, .92, .425]);
  const gl = (pts, x) => u.add(plate(pts, .005, { r: .02, bev: 0 }), M.glass(), [x, 0, 0]); for (const x of px) { gl([[-.48, .82], [-.12, .82], [-.1, 1.79], [-.46, 1.79]], x); gl([[-.08, .22], [.45, .22], [.35, 1.79], [-.06, 1.79]], x) }
  const fr = box(.90, 1.62, .005, .02, 0); u.add(fr, M.glass(), [-.19, 1.0, .415], [Math.atan2(.11, 1.67), 0, 0]); u.add(box(.90, .85, .005, .02, 0), M.glass(), [-.19, 1.36, -.49]);
  u.add(box(.02, .16, .03), K, [-.685, 1.0, .02]).add(tube([[-.70, .55, .1], [-.72, .9, .12], [-.70, 1.25, .1]], .012), K); // ドアの取っ手
  u.add(tube([[-.44, .96, .45], [-.3, 1.3, .425], [-.24, 1.42, .415]], .006), K).add(box(.012, .4, .01), K, [-.24, 1.28, .432], [.07, 0, .25]);
  for (const x of [-.6, .16]) u.add(box(.12, .08, .06, .015), K, [x, 1.80, .46]).add(box(.1, .06, .01), M.lampW(), [x, 1.80, .495]);
  u.add(tube([[-.72, 1.2, .43], [-.86, 1.24, .52]], .009), K).add(box(.12, .19, .03, .03), K, [-.88, 1.22, .53]).add(tube([[.68, .6, .4], [.70, 1.0, .46], [.74, 1.12, .5]], .01), K).add(box(.12, .19, .03, .03), K, [.75, 1.17, .5]);
  // ブーム取付部（スイングブラケット）
  u.add(box(.26, .09, .34, .03), M.grey(), [0, .06, .60]).add(box(.26, .07, .30, .03), M.grey(), [0, .34, .60]).add(cylY(.055, .44), M.cast(), [0, .2, .67]);
  for (const s of [-1, 1]) u.add(plate([[.60, .02], [.92, .04], [1.03, .11], [1.0, .20], [.88, .40], [.76, .40], [.60, .36]], .04, { r: .04 }), Y, [s * .135, 0, 0]); u.pin(.80, .34, .032, .32).pin(.98, .13, .028, .32);
  const ug = u.done(); placeDecal(ug, textDecal('KD30-7', .34, .1, { color: '#15171a' }), .7045, .64, -.02, 'right'); placeDecal(ug, textDecal('KD30-7', .3, .085, { color: '#15171a' }), 0, .60, -.752, 'back');
  placeDecal(ug, warn('旋回範囲内', '立入禁止'), .34, .60, -.695, 'back'); placeDecal(ug, warn('点検時は', 'エンジン停止'), .7045, .5, -.12, 'right'); placeDecal(ug, textDecal('軽油', .09, .05, { bg: '#e8e8e2', color: '#a01010' }), .7045, .34, .26, 'right'); link(up, ug);

  // ================= 作業装置 =================
  const th0 = 38 * D, al0 = -112 * D, ph0 = -35 * D, BF = [.80, HY + .34], bL = 2.2;
  const tip = [BF[0] + bL * Math.cos(th0), BF[1] + bL * Math.sin(th0)], a0 = th0 + al0, e0 = [tip[0] + LK.arm * Math.cos(a0), tip[1] + LK.arm * Math.sin(a0)];
  const boom = mk(BF[0], BF[1], th0), arm = mk(tip[0], tip[1], a0), bk = mk(e0[0], e0[1], a0 + ph0, { ccd: true });
  // ブーム：くの字の箱断面
  col(boom, { box: [.08, .10, .56] }, 75, .52, .17, 0, .32); col(boom, { box: [.08, .10, .60] }, 68, 1.62, .17, 0, -.28);
  const bo = new Build(); bo.add(plate([[-.07, -.05], [.0, -.075], [.16, -.06], [1.0, .20], [1.18, .21], [2.12, -.08], [2.24, -.075], [2.28, .02], [2.20, .085], [1.36, .43], [1.0, .455], [.78, .39], [.0, .085], [-.07, .04]], .15, { r: .07 }), Y);
  for (const s of [-1, 1]) bo.add(plate([[.86, .18], [1.14, .21], [1.12, .33], [.98, .34]], .02, { r: .04 }), Y, [s * .083, 0, 0]).add(plate([[.96, .40], [1.18, .41], [1.12, .53], [1.0, .53]], .025, { r: .035 }), Y, [s * .055, 0, 0]);
  bo.pin(0, 0, .032, .21).pin(1.0, .28, .028, .21).pin(1.06, .49, .024, .15).pin(bL, 0, .03, .20);
  for (const k of [0, 1, 2, 3]) bo.add(tube([[-.045 + k * .03, .13, .1], [-.045 + k * .03, .33, .62], [-.045 + k * .03, .475, .90]], .0085), M.steel()).add(tube([[-.05 + k * .033, .46, 1.24], [-.05 + k * .033, .33, 1.66], [-.05 + k * .033, .145, 2.1]], .0085), M.steel()); for (const [f, y] of [[.4, .27], [.8, .435], [1.5, .40], [1.9, .235]]) bo.add(box(.14, .022, .03), M.steel(), [0, y, f]);
  bo.add(box(.1, .07, .07, .015), K, [.12, .2, .8]).add(cylZ(.032, .01), M.lampW(), [.12, .2, .84]);
  const bog = bo.done(); for (const s of [1, -1]) { const t = textDecal('KD30', .42, .13, { color: '#15171a' }); t.rotation.order = 'YXZ'; placeDecal(bog, t, s * .0765, .19, 1.62, s > 0 ? 'right' : 'left'); t.rotation.z = s * -.28 * -1 } link(boom, bog);
  hinge(up, FY(.80, .34), boom, FY(0, 0), undefined, [-32 * D, 68 * D]);
  // アーム
  col(arm, { box: [.06, .085, .78] }, 78, .50, .04);
  const ar = new Build(); ar.add(plate([[-.36, .02], [-.33, .11], [-.1, .175], [.2, .165], [1.30, .055], [1.36, 0], [1.30, -.055], [.9, -.075], [.05, -.11], [-.12, -.08]], .115, { r: .05 }), Y); for (const s of [-1, 1]) ar.add(plate([[.06, .13], [.30, .12], [.24, .25], [.13, .25]], .022, { r: .03 }), Y, [s * .045, 0, 0]).add(plate([[.40, -.06], [.62, -.06], [.55, -.18], [.45, -.18]], .02, { r: .03 }), Y, [s * .045, 0, 0]);
  ar.pin(0, 0, .03, .17).pin(-.30, .06, .024, .15).pin(LK.arm + LK.C[0], LK.C[1], .02, .12).pin(LK.arm + LK.D[0], LK.D[1], .02, .16).pin(LK.arm, 0, .026, .20).pin(.50, -.14, .018, .12).pin(1.14, -.09, .02, .19); link(arm, ar.done());
  hinge(boom, FY(bL, 0), arm, FY(0, 0), undefined, [-152 * D, -42 * D]);
  // バケット：板厚のある殻。中に物が入る
  const shell = [[.075, -.235], [.06, .19], [.19, .275], [.37, .27], [.52, .17], [.62, -.02]], bC = []; const W = .5;
  for (let i = 0; i < shell.length - 1; i++) { const [f1, y1] = shell[i], [f2, y2] = shell[i + 1], L = Math.hypot(f2 - f1, y2 - y1); bC.push(col(bk, { box: [W / 2, .010, L / 2 + .006] }, 9, (f1 + f2) / 2, (y1 + y2) / 2, 0, Math.atan2(y2 - y1, f2 - f1), { friction: .5, info: { ...INFO, tool: 'bucket' } })) }
  for (const s of [-1, 1]) { const h = []; for (const [f, y] of [...shell, [.35, -.20]]) for (const e of [-.008, .008]) h.push(s * W / 2 + e, y, -f); bC.push(col(bk, { hull: h }, 9, 0, 0, 0, 0, { friction: .5, info: { ...INFO, tool: 'bucket' } })) }
  const b2 = new Build(), offs = (p, d) => p.map(([f, y], i) => { const a = p[Math.max(0, i - 1)], c = p[Math.min(p.length - 1, i + 1)], L = Math.hypot(c[0] - a[0], c[1] - a[1]); return [f - (c[1] - a[1]) / L * d, y + (c[0] - a[0]) / L * d] });
  b2.add(plate([...shell, ...offs(shell, .014).reverse()], W, { r: .03, bev: .002 }), M.grey()); for (const s of [-1, 1]) { b2.add(plate([...shell, [.36, -.21]], .012, { r: .03, bev: .002 }), M.grey(), [s * W / 2, 0, 0]); b2.add(plate([[.60, .03], [.63, -.03], [.36, -.225], [.33, -.19]], .02, { r: .005 }), M.worn(), [s * (W / 2 + .006), 0, 0]); b2.add(plate([[-.05, -.045], [.02, -.05], [.12, -.02], [.12, .25], [.0, .235], [-.055, .19]], .022, { r: .035 }), M.grey(), [s * .083, 0, 0]) }
  b2.add(box(W + .03, .022, .10), M.worn(), [0, .015, .615], [-1.12, 0, 0]); for (let i = 0; i < 4; i++) { const x = (i - 1.5) * .152; b2.add(plate([[.56, .10], [.60, .0], [.72, -.125], [.735, -.125], [.665, .02], [.60, .10]], .05, { r: .006 }), M.worn(), [x, 0, 0]); bC.push(col(bk, { box: [.022, .012, .055] }, 1, .675, -.06, x, -.82, { info: { ...INFO, tool: 'bucket' } })) }
  b2.pin(0, 0, .026, .2).pin(LK.ear[0], LK.ear[1], .02, .2); link(bk, b2.done()); hinge(arm, FY(LK.arm, 0), bk, FY(0, 0), undefined, PHI);
  const lk1 = new Build(), lk2 = new Build(); const bar = (B, L, w, x) => B.add(plate([[-.035, -.035], [L + .035, -.035], [L + .035, .035], [-.035, .035]], w, { r: .034 }), M.grey(), [x, 0, 0]); for (const s of [-1, 1]) bar(lk1, LK.rocker, .018, s * .075); bar(lk2, LK.link, .075, 0); lk2.pin(0, 0, .02, .19); const rocker = ownGroup(lk1.done()), conn = ownGroup(lk2.done());
  // 油圧サム（親指）
  const be0 = -168 * D, tw = [e0[0] - (LK.arm - 1.14) * Math.cos(a0) + .09 * Math.sin(a0), e0[1] - (LK.arm - 1.14) * Math.sin(a0) - .09 * Math.cos(a0)], thumb = mk(tw[0], tw[1], a0 + be0);
  const tC = [col(thumb, { box: [.10, .012, .18] }, 14, .27, 0, 0, 0, { friction: .55, info: { ...INFO, tool: 'thumb' } }), col(thumb, { box: [.10, .014, .06] }, 4, .48, .035, 0, .6, { friction: .55, info: { ...INFO, tool: 'thumb' } })];
  const tb = new Build(); for (const s of [-1, 1]) tb.add(plate([[-.04, -.03], [.40, -.022], [.54, .065], [.52, .085], [.40, .035], [.22, .055], [.15, .10], [.10, .085], [-.045, .025]], .024, { r: .02 }), Y, [s * .085, 0, 0]); for (const f of [.24, .33, .42]) tb.add(box(.17, .016, .035), M.worn(), [0, .0 + (f > .4 ? .02 : 0), f]); tb.pin(0, 0, .02, .2).pin(.15, .055, .016, .13); link(thumb, tb.done());
  hinge(arm, FY(1.14, -.09), thumb, FY(0, 0), undefined, [-172 * D, -25 * D]);

  const boomRam = new Ram(up, FY(.98, .13), boom, FY(1.0, .28), { bore: .08, rod: .045, min: .775, max: 1.225, speed: .17, K: 4e6, C: 90000 });
  const armRam = new Ram(boom, FY(1.06, .49), arm, FY(-.30, .06), { bore: .075, rod: .045, min: .99, max: 1.50, speed: .20, K: 3e6, C: 45000 });
  const thRam = new Ram(arm, FY(.50, -.14), thumb, FY(.15, .055), { bore: .045, rod: .025, min: .49, max: .805, speed: .16, K: 3e5, C: 3000, pmax: 9e6 });
  const bkOil = new Oil({ bore: .065, rod: .04, min: fourBar(PHI[1]).L, max: fourBar(PHI[0]).L, speed: .21, K: 1.2e6, C: 16000 }), bkView = ramView2({ bore: .065, rod: .04, min: bkOil.min, max: bkOil.max, w: .075 });
  const hoses = []; for (const k of [-1, 1]) hoses.push(new Hose(up, [FY(.66, .33, k * .05), FY(.70, .5, k * .05)], boom, [FY(.02, .22, k * .05), FY(.22, .19, k * .045)], .012), new Hose(boom, [FY(1.98, .19, k * .05), FY(2.14, .24, k * .06)], arm, [FY(-.02, .28, k * .06), FY(.16, .27, k * .045)], .011));
  let swingRef = null, first = true, orb = 0; A.hum('diesel');
  const FINE = .3, Qpump = 2 * 32 / 60000; // 32 L/min のポンプ2連
  const m = {
    id: 'excavator', name: '小型油圧ショベル KD30-7', maker: '機械質量 2,980 kg', parts, chassis: base, dof: 8, camDist: 7.5,
    controls: [['W S', '走行 前・後'], ['A D', '走行 左・右旋回'], ['Q E', '上部旋回 左・右'], ['I K', 'ブーム 上げ・下げ'], ['J L', 'アーム 引き・押し'], ['O U', 'バケット 掘削・ダンプ'], ['G H', 'サム 閉じ・開き'], ['Z C', '排土板 下げ・上げ'], ['Shift', '押している間は微操作']],
    update(dt, k) {
      const fine = (k.ShiftLeft || k.ShiftRight) ? FINE : 1, ax = (n, p) => axis(k, n, p) * fine;
      const cmd = { boom: ax('KeyK', 'KeyI'), arm: ax('KeyL', 'KeyJ'), bk: ax('KeyU', 'KeyO'), th: ax('KeyH', 'KeyG'), bl: ax('KeyC', 'KeyZ') };
      // ポンプの吐出量を分け合う：同時操作では全体が遅くなる
      const thr = ax('KeyS', 'KeyW'), trn = ax('KeyD', 'KeyA'), sw = ax('KeyE', 'KeyQ');
      const q = [boomRam.oil, armRam.oil, bkOil, thRam.oil, blRam.oil].reduce((s, o) => s + o.flow(), 0) + (Math.abs(thr) + Math.abs(trn)) * 5e-4 + Math.abs(sw) * 3e-4, share = Math.min(1, Qpump / Math.max(q, 1e-9));
      boomRam.step(cmd.boom, dt, share); armRam.step(cmd.arm, dt, share); thRam.step(cmd.th, dt, share); blRam.step(cmd.bl, dt, share);
      // バケットシリンダー → 4節リンク → バケット：仮想仕事の関係でモーメントに換算
      const ph = angleX(arm, bk), h = 1e-3, L = fourBar(ph).L, dL = (fourBar(ph + h).L - fourBar(ph - h).L) / (2 * h), ex = wd(arm, { x: 1, y: 0, z: 0 }), w = v3(bk.angvel()).sub(v3(arm.angvel())).dot(ex);
      const F = bkOil.force(L, w * dL, cmd.bk, dt, share), tq = F * dL; torque(bk, ex, tq, dt); torque(arm, ex, -tq, dt);
      // 旋回モーター：最大トルクで頭打ち、中立では油が閉じ込められて止まる
      const ey = wd(base, { x: 0, y: 1, z: 0 }), ws = v3(up.angvel()).sub(v3(base.angvel())).dot(ey); this.sv = (this.sv || 0) + THREE.MathUtils.clamp(sw * .95 * share - (this.sv || 0), -dt * 1.6, dt * 1.6);
      if (Math.abs(this.sv) > .01) swingRef = null; else if (swingRef == null) swingRef = angleY(base, up); let ts = -2.2e4 * (ws - this.sv); if (swingRef != null) { let e = angleY(base, up) - swingRef; if (e > Math.PI) e -= 2 * Math.PI; if (e < -Math.PI) e += 2 * Math.PI; ts -= 1.5e5 * e } ts = THREE.MathUtils.clamp(ts, -7200, 7200); torque(up, ey, ts, dt); torque(base, ey, -ts, dt);
      // 走行：左右の履帯を別々に回し、接地点の摩擦で進む・曲がる
      let tr = 0; spin.forEach((s, i) => { const want = (thr * .95 - s.s * -trn * .62) * share; s.v += THREE.MathUtils.clamp(want - s.v, -dt * 1.5, dt * 1.5); const r = beltFriction(base, tracks[i], s.v, .82, dt); s.trav += s.v * dt; s.press = Math.abs(r.drag) / 9000; tr = Math.max(tr, s.press) });
      this.swing = Math.abs(ts) / 7200; this.trav = tr; const load = Math.min(1, Math.max(boomRam.oil.p, armRam.oil.p, bkOil.p) / 24.5 * Math.min(1, q / Qpump * 2) + tr * .3); this.load = (this.load || 0) + (load - (this.load || 0)) * dt * 6; A.setHum('diesel', .32 + Math.min(1, q / Qpump) * .16 - this.load * .05, this.load);
    },
    draw() {
      for (const r of [boomRam, armRam, thRam, blRam]) r.draw(); for (const o of hoses) o.draw();
      const ph = angleX(arm, bk), s = fourBar(ph), at = p => wp(arm, FY(LK.arm + p[0], p[1])), qa = qt(arm.rotation()), rx = a => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a); bkView(at(LK.C), at(s.K));
      rocker.position.copy(at(LK.D)); rocker.quaternion.copy(qa).multiply(rx(Math.atan2(s.K[1] - LK.D[1], s.K[0] - LK.D[0]))); conn.position.copy(at(s.K)); conn.quaternion.copy(qa).multiply(rx(Math.atan2(s.F[1] - s.K[1], s.F[0] - s.K[0])));
      const qb = qt(base.rotation()), mx = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1); spin.forEach((t, ti) => {
        const x = t.s * .625; t.spr.position.copy(wp(base, FY(SPR.f, SPR.y - CY, x))); t.spr.quaternion.copy(qb).multiply(rx(-t.trav / SPR.r)); t.idl.position.copy(wp(base, FY(IDL.f, IDL.y - CY, x))); t.idl.quaternion.copy(qb).multiply(rx(-t.trav / IDL.r));
        for (let i = 0; i < 44; i++) { const [f, y, a] = belt.at(i * pitch - t.trav); mx.compose(wp(base, FY(f, y - CY, x)), qb.clone().multiply(rx(a)), one); for (const im of shoes) im.setMatrixAt(ti * 44 + i, mx) }
      }); for (const im of shoes) im.instanceMatrix.needsUpdate = true;
    },
    gauges() { return [['ブーム', boomRam.oil.p.toFixed(1), 'MPa', boomRam.oil.p / 24.5], ['アーム', armRam.oil.p.toFixed(1), 'MPa', armRam.oil.p / 24.5], ['バケット', bkOil.p.toFixed(1), 'MPa', bkOil.p / 24.5], ['サム', thRam.oil.p.toFixed(1), 'MPa', thRam.oil.p / 9], ['エンジン', Math.round(2350 - (this.load || 0) * 190), 'rpm', .8]] },
    tool: bk, thumb, rams: { boomRam, armRam, thRam, bkOil },
    cockpit() { return { pos: wp(up, FY(-.18, 1.22, -.22)), dir: wd(up, { x: .06, y: -.24, z: -1 }), up: wd(up, { x: 0, y: 1, z: 0 }) } },
  };
  return m;
}
function warn(a, b) { return decal(.15, .09, (x, W, H) => { x.fillStyle = '#f0b400'; x.fillRect(0, 0, W, H); x.fillStyle = '#111'; x.fillRect(0, 0, W, H * .32); x.fillStyle = '#f0b400'; x.font = `800 ${H * .24}px "BIZ UDGothic",sans-serif`; x.textAlign = 'center'; x.fillText('警 告', W / 2, H * .25); x.fillStyle = '#111'; x.font = `700 ${H * .2}px "BIZ UDGothic",sans-serif`; x.fillText(a, W / 2, H * .58); x.fillText(b, W / 2, H * .85) }) }
function tail(r, y0, y1) { const p = []; for (let i = 0; i <= 12; i++) { const a = Math.PI + i / 12 * Math.PI; for (const y of [y0, y1]) p.push(Math.cos(a) * r * .97, y, -Math.min(-.45, Math.sin(a) * r)) } return p }
function convex(pts) { const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), h = []; for (const pass of [p, p.slice().reverse()]) { const s = h.length; for (const q of pass) { while (h.length >= s + 2 && cr(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q) } h.pop() } return h }
function resample(h, n) { const L = [0]; for (let i = 0; i < h.length; i++) { const a = h[i], b = h[(i + 1) % h.length]; L.push(L[i] + Math.hypot(b[0] - a[0], b[1] - a[1])) } const len = L[h.length]; const at = s => { s = ((s % len) + len) % len; let i = 0; while (L[i + 1] < s) i++; const a = h[i], b = h[(i + 1) % h.length], t = (s - L[i]) / (L[i + 1] - L[i] || 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.atan2(b[1] - a[1], b[0] - a[0])] }; return { len, at, p: Array.from({ length: n }, (_, i) => at(i / n * len)) } }
