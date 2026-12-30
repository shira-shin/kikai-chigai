// 感知：搭載カメラ・回転式の距離センサー・接近警報・物体認識
// カメラは部品（剛体）に固定され、距離は物理世界へ光線を飛ばして測る。自分の体も死角になる。
import { THREE, RAPIER, G } from './core.js';
import { wp, wd, v3, qt, FY } from './mech.js';
import * as A from './audio.js';
const V3 = THREE.Vector3, clamp = THREE.MathUtils.clamp;

// ---------- 取付位置（f:前, y:上, x:右） ----------
const RIG = {
  excavator: {
    cams: [
      { n: '前方', at: m => m.parts[2], p: FY(.42, 1.62, -.30), d: [.10, -.42, -1], fov: 74 },
      { n: 'アーム', at: m => m.parts[4], p: FY(.30, -.24, 0), d: [0, -.10, -1], up: [0, 1, 0], fov: 84 },
      { n: '後方', at: m => m.parts[2], p: FY(-.98, .92, 0), d: [0, -.55, 1], fov: 100, mirror: true },
      { n: '右側方', at: m => m.parts[2], p: FY(.12, 1.10, .62), d: [1, -.62, -.25], fov: 96 }],
    lidar: { at: m => m.parts[2], p: FY(-.35, 1.86, 0), el: [-14, -24, -34, -44, -54] }, foot: [.80, .95, .95], work: { at: m => m.parts[2], half: .62 }, name: 'バケット（自分）',
  },
  forklift: {
    cams: [
      { n: '爪先', at: m => m.tool, p: FY(.17, -.10, 0), d: [0, -.10, -1], fov: 92, fork: true },
      { n: '前上方', at: m => m.chassis, p: FY(.10, 2.12, 0), d: [0, -.52, -1], fov: 82 },
      { n: '後方', at: m => m.chassis, p: FY(-1.92, 1.05, 0), d: [0, -.45, 1], fov: 104, mirror: true }],
    lidar: { at: m => m.chassis, p: FY(-.7, 2.26, 0), el: [-10, -20, -30, -42, -54] }, foot: [.58, .45, 1.95], name: '爪（自分）',
  },
  car: {
    cams: [
      { n: '前方', at: m => m.chassis, p: FY(2.22, .60, 0), d: [0, -.10, -1], fov: 86 },
      { n: '後退', at: m => m.chassis, p: FY(-2.26, .98, 0), d: [0, -.62, 1], fov: 112, mirror: true, path: true },
      { n: '左側方', at: m => m.chassis, p: FY(.42, 1.02, -.98), d: [-.75, -.9, -.12], fov: 104 }],
    lidar: { at: m => m.chassis, p: FY(-.3, 1.66, 0), el: [-8, -16, -24, -34, -44] }, foot: [.88, 1.95, 2.3], name: '自車',
  },
  drone: {
    cams: [
      { n: '下方', at: m => m.chassis, p: FY(.16, -.40, 0), d: [0, -1, -.06], up: [0, 0, -1], fov: 72, gimbal: true },
      { n: '前方', at: m => m.chassis, p: FY(.42, -.05, 0), d: [0, -.38, -1], fov: 92 }],
    lidar: { at: m => m.chassis, p: FY(0, -.05, 0), el: [-2, -14, -28, -44, -62] }, foot: [.85, .85, .85], air: true, name: 'つかみ（自分）',
  },
};
const NAZ = 150, NEAR = 1.2, RANGE = 9, RAYG = (0x0001 << 16) | 0xfffd; // 自機(0x0002)だけの部品は測らない

// ---------- 認識の語彙と取り違え ----------
const WORDS = {
  ripe: ['トマト 熟', ['りんご', '停止信号', 'だるま', '消火器']], unripe: ['トマト 未熟', ['メロン', 'テニスボール', 'ピーマン']], crate: ['収穫コンテナ', ['洗濯かご', '浴槽', '檻']],
  washer: ['洗濯機', ['冷蔵庫', '白い犬', '墓石', '人物']], pallet: ['パレット', ['すのこ', '鍵盤', 'ベンチ']], zone: ['防水パン', ['まな板', '子ども用プール']],
  dead: ['枯れ枝', ['釣り竿', 'ヘビ', '腕']], live: ['枝', ['腕', '人物', 'ブロッコリー']], trunk: ['りんごの木', ['人物', '電柱']],
  planter: ['花壇', ['棺', '浴槽', 'ベッド']], pile: ['土の山', ['チョコレートケーキ', 'クマ', '毛布']],
  ソファ: ['ソファ', ['牛', 'カバ']], ローテーブル: ['テーブル', ['ベッド', '橋']], 花瓶: ['花瓶', ['ペンギン', '人物']], テレビ: ['テレビ', ['窓', '黒板']], テレビ台: ['棚', ['歩道']], スタンドライト: ['照明', ['人物', '街灯']], 観葉植物: ['観葉植物', ['人物', 'ブロッコリー']],
  self: ['', ['不審物', '他社の機械', '恐竜']],
};
const QUIP = [w => `「${w}」を検出。そんな依頼は受けていない。`, w => `「${w}」がいる。いや、いない。たぶん。`, w => `「${w}」と出た。学習データを作った人に会ってみたい。`, w => `前方に「${w}」。確信は無い。`];
export const quip = w => QUIP[Math.random() * QUIP.length | 0](w);
const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) };

const halfOf = c => { const h = c.halfExtents?.(); if (h) return [h.x, h.y, h.z]; const r = c.radius?.() ?? .1, k = c.halfHeight?.(); return k == null ? [r, r, r] : [r, k + (c.shapeType() === RAPIER.ShapeType.Capsule ? r : 0), r] };
function targets(task, machine, rig) {
  const L = [], add = (k, o) => L.push({ k, id: L.length + 1, seen: 0, ...o });
  for (const t of task.items || []) add(t.ripe ? 'ripe' : 'unripe', { rb: t.rb, h: [.045, .045, .045], gone: () => t.off });
  if (task.crate) add('crate', { rb: task.crate, h: [.27, .15, .19] });
  if (task.washer) { add('washer', { rb: task.washer, h: [.29, .49, .29] }); add('pallet', { rb: task.pallet, h: [.55, .07, .55] }); add('zone', { pos: new V3(task.zone.x, .03, task.zone.z), h: [.4, .03, .38] }) }
  for (const b of task.branches || []) add(b.dead ? 'dead' : 'live', { rb: b.rb, h: [.10, .5, .10] });
  if (task.planter) { add('planter', { pos: new V3(task.planter.x, .16, task.planter.z), h: [1.0, .16, .66] }); add('pile', { pos: new V3(-2.6, .22, -1.2), h: [.6, .2, .6] }) }
  for (const [h, i] of G.colliderInfo) { if (i.kind === 'furniture' && WORDS[i.name]) { const c = G.world.getCollider(h); if (c) add(i.name, { rb: i.rb, h: halfOf(c), gone: () => i.broken }) } if (i.kind === 'trunk') add('trunk', { pos: new V3(0, .95, -1.6), h: [.14, .95, .14], through: true }) }
  if (machine.tool !== machine.chassis) add('self', { rb: machine.tool, h: [.26, .2, .26], self: true, word: rig.name });
  return L;
}

export function makeSensors(kind, machine, task) {
  const rig = RIG[kind], cams = rig.cams, objs = targets(task, machine, rig), cam3 = new THREE.PerspectiveCamera(70, 1.6, .02, 400), ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 });
  const notMine = c => !G.colliderInfo.get(c.handle)?.machine, pts = Array.from({ length: NAZ * rig.lidar.el.length }, () => ({ x: 0, y: 0, z: 0, t: -9, d: 9 }));
  let cur = 0, beam = 0, frac = 0, prox = { d: 9, x: 0, z: 0 }, wrong = null;
  const S = {
    cams, objs, pts, get prox() { return prox }, get index() { return cur }, next() { cur = (cur + 1) % cams.length }, takeWrong() { const w = wrong; wrong = null; return w },
    yaw() { const f = wd(machine.chassis, { x: 0, y: 0, z: -1 }); return Math.atan2(-f.x, -f.z) },
    // カメラの位置と向き
    pose(i, aspect) {
      const c = cams[i], b = c.at(machine), pos = wp(b, c.p); let dir, up; if (c.gimbal) { const y = new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), S.yaw()); dir = new V3(...c.d).applyQuaternion(y); up = new V3(...c.up).applyQuaternion(y) } else { dir = wd(b, v3({ x: c.d[0], y: c.d[1], z: c.d[2] })); up = wd(b, c.up ? { x: c.up[0], y: c.up[1], z: c.up[2] } : { x: 0, y: 1, z: 0 }) }
      cam3.position.copy(pos); cam3.up.copy(up); cam3.lookAt(pos.clone().add(dir)); cam3.fov = c.fov / Math.max(1, aspect / 1.6) ** .5; cam3.aspect = aspect; cam3.updateProjectionMatrix(); cam3.updateMatrixWorld(true); return cam3
    },
    // 距離センサー：毎秒5回転、1回転750本。床は捨てる
    scan(dt) {
      const el = rig.lidar.el, b = rig.lidar.at(machine), o = wp(b, rig.lidar.p), y = S.yaw(); frac += dt * 5 * NAZ; let n = Math.min(NAZ >> 1, frac | 0); frac -= n; if (frac > NAZ) frac = 0;
      ray.origin.x = o.x; ray.origin.y = o.y; ray.origin.z = o.z;
      while (n-- > 0) { beam = (beam + 1) % NAZ; const a = beam / NAZ * Math.PI * 2 + y; for (let e = 0; e < el.length; e++) { const p = pts[beam * el.length + e], t = el[e] * Math.PI / 180, c = Math.cos(t); ray.dir.x = -Math.sin(a) * c; ray.dir.y = Math.sin(t); ray.dir.z = -Math.cos(a) * c; p.t = -9; const h = G.world.castRay(ray, RANGE, true, undefined, RAYG, undefined, undefined, notMine); if (!h || Math.random() < .04) continue; const d = h.timeOfImpact + (Math.random() + Math.random() - 1) * (.02 + h.timeOfImpact * .004), py = o.y + ray.dir.y * d; if (py < .10) continue; p.x = o.x + ray.dir.x * d; p.y = py; p.z = o.z + ray.dir.z * d; p.t = G.time } }
      const c = machine.chassis.translation(), sy = Math.sin(y), cy = Math.cos(y), [hw, ff, fr] = rig.foot, wy = rig.work ? (() => { const f = wd(rig.work.at(machine), { x: 0, y: 0, z: -1 }); return Math.atan2(f.x, -f.z) })() : 0; prox = { d: 9, x: 0, z: 0 };
      for (const p of pts) { if (G.time - p.t > .45) continue; const dx = p.x - c.x, dz = p.z - c.z, r = dx * cy - dz * sy, f = -dx * sy - dz * cy; p.r = r; p.f = f; const ox = Math.max(0, Math.abs(r) - hw), of = Math.max(0, f > 0 ? f - ff : -f - fr); p.d = Math.hypot(ox, of); if (rig.air && Math.abs(p.y - c.y) > .6) continue; if (rig.work && Math.abs(Math.atan2(Math.sin(Math.atan2(dx, -dz) - wy), Math.cos(Math.atan2(dx, -dz) - wy))) < rig.work.half) continue; if (p.d < prox.d) prox = { d: p.d, x: r, z: f } }
      return prox
    },
    // 物体認識：大きさ・遮蔽から確信度を出し、低いほど取り違える
    detect(i, aspect) {
      const cam = S.pose(i, aspect), c = cams[i], b = c.at(machine), out = [], v = new V3(), eye = cam.position, inv = cam.matrixWorldInverse;
      for (const o of objs) {
        if (o.gone?.() || (o.self && b === machine.tool)) continue; let P = o.pos, Q = null; if (!P) { try { P = v3(o.rb.translation()); Q = qt(o.rb.rotation()) } catch { continue } }
        let x0 = 9, x1 = -9, y0 = 9, y1 = -9, bad = 0; for (let k = 0; k < 8; k++) { v.set(k & 1 ? o.h[0] : -o.h[0], k & 2 ? o.h[1] : -o.h[1], k & 4 ? o.h[2] : -o.h[2]); if (Q) v.applyQuaternion(Q); v.add(P); if (v.clone().applyMatrix4(inv).z > -.04) { bad++; continue } v.project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y) }
        if (bad > 3 || x1 < -.96 || x0 > .96 || y1 < -.96 || y0 > .96 || (x1 - x0 > 1.95 && y1 - y0 > 1.95)) continue;
        const d = P.clone().sub(eye), L = d.length(); if (L > 14) continue; d.normalize(); ray.origin.x = eye.x; ray.origin.y = eye.y; ray.origin.z = eye.z; ray.dir.x = d.x; ray.dir.y = d.y; ray.dir.z = d.z;
        const h = G.world.castRay(ray, L, true, undefined, undefined, undefined, b); if (h && !o.through && h.timeOfImpact < L - Math.max(...o.h) - .06 && h.collider.parent()?.handle !== o.rb?.handle) continue;
        const cx0 = Math.max(-1, x0), cx1 = Math.min(1, x1), cy0 = Math.max(-1, y0), cy1 = Math.min(1, y1), cut = (cx1 - cx0) * (cy1 - cy0) / ((x1 - x0) * (y1 - y0) || 1), big = Math.sqrt((x1 - x0) * aspect * (y1 - y0)) / 2, s = clamp((big - .012) / .16, 0, 1) ** .55, w = Math.sin(G.time * 1.7 + o.id * 2.1) * .5 + Math.sin(G.time * 3.9 + o.id) * .3, conf = clamp(.24 + .74 * s * (.45 + .55 * cut) + w * .16 * (1.15 - s), .05, .99); if (conf < .30) continue;
        const slot = Math.floor(G.time / 2.6 + o.id * .37), miss = hash(o.id * 7.3 + slot * 1.9) < (1 - conf) * .45, W = WORDS[o.k], word = miss ? W[1][Math.floor(hash(slot + o.id) * W[1].length)] : o.word || W[0]; if (miss && conf < .8) wrong = word;
        out.push({ x0: cx0, x1: cx1, y0: cy0, y1: cy1, conf, word, miss, k: o.k })
      } return out.sort((a, b) => b.conf - a.conf).slice(0, 16)
    },
    ground() { const c = machine.chassis.translation(); ray.origin.x = c.x; ray.origin.y = c.y; ray.origin.z = c.z; ray.dir.x = 0; ray.dir.y = -1; ray.dir.z = 0; const h = G.world.castRay(ray, 20, true, undefined, RAYG, undefined, undefined, notMine); return h ? h.timeOfImpact : null },
    rig,
  };
  return S;
}

// ================= 映像 =================
const K = .17; // 広角レンズのたる形のゆがみ
let quad, qs, qc, RT = [];
function gl() {
  if (quad) return; qs = new THREE.Scene(); qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null }, k: { value: K }, a: { value: 1.6 }, s: { value: 0 }, m: { value: 0 }, r: { value: new THREE.Vector2() } },
    vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `varying vec2 u;uniform sampler2D t;uniform float k,a,s,m;uniform vec2 r;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+s)*43758.5453);}
void main(){vec2 p=u*2.-1.;if(m>.5)p.x=-p.x;float q=dot(p*vec2(a,1.),p*vec2(a,1.))/(a*a+1.);p*=1.+k*(q-1.);vec2 g=p*.5+.5,e=(p*q)*.0011;
vec3 c=vec3(texture2D(t,g+e).r,texture2D(t,g).g,texture2D(t,g-e).b);float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,.82);c*=1.-.42*q*q;
vec2 n=floor(u*r);float z=(h(n)-.5);c+=z*(.018+.05*sqrt(max(l,0.))*(1.-smoothstep(.0,.9,l)));gl_FragColor=vec4(max(c,0.),1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` })); quad.frustumCulled = false; qs.add(quad);
}
// i: 描画先の番号, r: 画面上の枠(CSS px, 左上原点), fresh: 撮り直すか
export function shoot(S, ci, slot, r, W, fresh, shadows) {
  gl(); const R = G.renderer, w = Math.round(Math.min(W, r.w * R.getPixelRatio())), h = Math.round(w * r.h / r.w); let t = RT[slot]; if (!t) t = RT[slot] = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 2 }); if (t.width !== w || t.height !== h) { t.setSize(w, h); fresh = true }
  if (fresh) { const c = S.pose(ci, r.w / r.h), au = R.shadowMap.autoUpdate; R.shadowMap.autoUpdate = shadows; R.setRenderTarget(t); R.render(G.scene, c); R.setRenderTarget(null); R.shadowMap.autoUpdate = au }
  const u = quad.material.uniforms; u.t.value = t.texture; u.a.value = r.w / r.h; u.m.value = S.cams[ci].mirror ? 1 : 0; u.r.value.set(w, h); if (fresh) t.seed = Math.random() * 60; u.s.value = t.seed || 0;
  const H = innerHeight, y = H - r.y - r.h; R.setViewport(r.x, y, r.w, r.h); R.setScissor(r.x, y, r.w, r.h); R.setScissorTest(true); const ac = R.autoClear; R.autoClear = false; R.render(qs, qc); R.autoClear = ac; R.setScissorTest(false); R.setViewport(0, 0, innerWidth, H);
}
// 理想投影(-1..1) → ゆがんだ画面上の px
function lens(x, y, a, mirror, r) { let px = x, py = y; for (let i = 0; i < 7; i++) { const q = (px * px * a * a + py * py) / (a * a + 1), f = 1 + K * (q - 1); px = x / f; py = y / f } if (mirror) px = -px; return [r.x + (px * .5 + .5) * r.w, r.y + (.5 - py * .5) * r.h] }

// ================= 重ね書き =================
export function overlay(x, S, ci, r, dets, big, machine) {
  const c = S.cams[ci], a = r.w / r.h, L = (px, py) => lens(px, py, a, c.mirror, r); x.save(); x.beginPath(); x.rect(r.x, r.y, r.w, r.h); x.clip();
  if (c.path || c.fork) { const cam = S.pose(ci, a), b = c.at(machine), v = new V3(), line = (P, col, w) => { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); let on = false; for (const q of P) { v.copy(q); if (v.clone().applyMatrix4(cam.matrixWorldInverse).z > -.05) { on = false; continue } v.project(cam); const [sx, sy] = L(v.x, v.y); on ? x.lineTo(sx, sy) : x.moveTo(sx, sy); on = true } x.stroke() };
    if (c.path) { const k = Math.tan(machine.steer || 0) / 2.6, y = S.yaw(), o = b.translation(), at = (s, e) => { const th = k * s, rx = Math.abs(k) < 1e-4 ? 0 : (1 - Math.cos(th)) / k, rf = Math.abs(k) < 1e-4 ? s : Math.sin(th) / k, X = -rx + e * Math.cos(th), F = rf + e * Math.sin(th) - 1.3; return new V3(o.x + X * Math.cos(y) - F * Math.sin(y), .02, o.z - X * Math.sin(y) - F * Math.cos(y)) }; // 舵角から予想進路を引く
      for (const e of [-.86, .86]) line(Array.from({ length: 16 }, (_, i) => at(-1.1 - i * .19, e)), '#f0c24a', big ? 3 : 1.6); for (const [s, col] of [[-1.5, '#e0452f'], [-2.4, '#f0c24a'], [-3.6, '#e9e4d6']]) line([-.86, -.43, 0, .43, .86].map(e => at(s, e)), col, big ? 2.5 : 1.4) }
    if (c.fork) for (const s of [-1, 1]) line([.4, .8, 1.225, 1.7, 2.4].map(f => wp(b, { x: s * .24, y: -.45, z: -f }).setY(wp(b, { x: 0, y: -.45, z: -f }).y)), '#f0c24a88', big ? 2 : 1) }
  const fs = big ? 14 : 10; x.font = `600 ${fs}px "BIZ UDPGothic","Yu Gothic",sans-serif`; x.textBaseline = 'bottom'; let n = 0; const used = [];
  for (const d of dets) { const C = [[d.x0, d.y0], [d.x1, d.y0], [d.x0, d.y1], [d.x1, d.y1]].map(q => L(...q)), X = C.map(q => q[0]), Y = C.map(q => q[1]), x0 = Math.min(...X), y0 = Math.min(...Y), w = Math.max(...X) - x0, h = Math.max(...Y) - y0, col = d.conf > .7 ? '#e9e4d6' : '#f0c24a'; x.strokeStyle = col; x.lineWidth = big ? 1.6 : 1; x.setLineDash(d.conf < .5 ? [4, 3] : []); x.strokeRect(x0, y0, w, h); x.setLineDash([]);
    if (n >= (big ? 9 : 4)) continue; const s = `${d.word}　${Math.round(d.conf * 100)}%`, tw = x.measureText(s).width + 8, tx = clamp(x0, r.x + 2, r.x + r.w - tw - 2), ty = Math.max(y0, r.y + fs + (big ? 8 : 22)); if (used.some(u => Math.abs(u[1] - ty) < fs + 4 && tx < u[0] + u[2] && u[0] < tx + tw)) continue; used.push([tx, ty, tw]); n++; x.fillStyle = '#191a1acc'; x.fillRect(tx, ty - fs - 5, tw, fs + 5); x.fillStyle = col; x.fillText(s, tx + 4, ty - 2) }
  x.restore();
}
export function scope(x, S, W, machine) { // 距離センサーの上面図（前が上）
  const c = W / 2, k = c / 5, [hw, ff, fr] = S.rig.foot; x.clearRect(0, 0, W, W); x.save(); x.beginPath(); x.arc(c, c, c - 1, 0, 7); x.fillStyle = '#191a1ae6'; x.fill(); x.clip(); x.strokeStyle = '#4b4c49'; x.lineWidth = 1; for (const r of [2, 4]) { x.beginPath(); x.arc(c, c, r * k, 0, 7); x.stroke() }
  for (const p of S.pts) { const age = G.time - p.t; if (age > .6 || p.r == null) continue; x.globalAlpha = 1 - age / .7; x.fillStyle = p.d < .35 ? '#e0452f' : p.d < NEAR ? '#f0c24a' : '#d9dad2'; x.fillRect(c + p.r * k - 1.2, c - p.f * k - 1.2, 2.4, 2.4) } x.globalAlpha = 1;
  x.strokeStyle = '#e9e4d6'; x.lineWidth = 1.5; if (S.rig.air) { x.beginPath(); x.arc(c, c, hw * k, 0, 7); x.stroke() } else x.strokeRect(c - hw * k, c - ff * k, hw * 2 * k, (ff + fr) * k); const t = machine.tool.translation(), o = machine.chassis.translation(), y = S.yaw(), dx = t.x - o.x, dz = t.z - o.z; if (machine.tool !== machine.chassis) { x.beginPath(); x.moveTo(c, c); x.lineTo(c + (dx * Math.cos(y) - dz * Math.sin(y)) * k, c - (-dx * Math.sin(y) - dz * Math.cos(y)) * k); x.stroke() } x.restore();
}
let beepT = 0; export function alarm(S, machine, dt) { const p = S.prox, v = machine.chassis.linvel(), w = (S.rig.work?.at(machine) || machine.chassis).angvel().y, mv = Math.hypot(v.x, v.z) > .07 || Math.abs(w) > .12; beepT -= dt; if (p.d > NEAR || !mv || beepT > 0) return; A.beep(p.d < .3 ? 1750 : 1400, .05, .07); beepT = p.d < .3 ? .11 : .18 + p.d * .4 }
