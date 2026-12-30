import { THREE, RAPIER, G, sync, clearAll, removeJoint } from './core.js';
import { initRenderer, followShadow } from './env.js';
import { MACHINES } from './machines.js';
import { TASKS, stepFX, FX } from './tasks.js';
import { CAMPAIGN, FIT, LINES, REACT, REVIEW } from './story.js';
import { makeSensors, shoot, overlay, scope, alarm, quip } from './sensors.js';
import * as A from './audio.js';
const $ = (id) => document.getElementById(id), pick = (a) => a[Math.random() * a.length | 0], fmt = (s) => `${s / 60 | 0}:${String(s % 60 | 0).padStart(2, '0')}`;
const store = { get(k, d) { try { const v = localStorage.getItem('kc2_' + k); return v == null ? d : JSON.parse(v) } catch { return d } }, set(k, v) { try { localStorage.setItem('kc2_' + k, JSON.stringify(v)) } catch { } } };
const NAMES = { excavator: ['小型油圧ショベル', '2,980 kg'], forklift: ['フォークリフト', '3,690 kg'], car: ['乗用車', '1,190 kg'], drone: ['農業用ドローン', '30 kg'] }, RANK = ['不可', '可', '良', '優'];
let machine = null, owned = [], task = null, cur = null, state = 'title', tPlay = 0, done = false, flipT = 0, idleT = 0, view = 0, paused = false, day = null, capT = 0, sheetT = 0, acc = 0, last = performance.now(), hudT = 0;
let sens = null, only = false, mon = true, dets = [[], []], seeT = 0, shotT = 0, quipT = 12, ovOn = false; // 感知
const keys = {}, pressed = {}, cam = { yaw: 0, pitch: .3, dist: 8, at: new THREE.Vector3(), dragT: 9 };
const seal = (r) => r ? `<span class="seal ${RANK[r].length > 1 ? 'w' : ''}">${RANK[r]}</span>` : '';

async function boot() { await RAPIER.init(); initRenderer($('cv')); const rs = () => { G.renderer.setSize(innerWidth, innerHeight, false); G.camera.aspect = innerWidth / innerHeight; G.camera.updateProjectionMatrix() }; rs(); addEventListener('resize', rs); input(); title(); requestAnimationFrame(loop) }
function screen(id) { for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id; state = id }

// ---------- 入力（キーボード・ゲームパッド） ----------
function input() {
  addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey) return; if (!keys[e.code]) pressed[e.code] = true; keys[e.code] = 1; if (state !== 'hud') return; if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); if (e.repeat) return; if (e.code === 'KeyV') { if (only) sens?.next(); else view = (view + 1) % 3; seeT = shotT = 0 } if (e.code === 'KeyN') { sens?.next(); seeT = shotT = 0 } if (e.code === 'KeyM') { mon = !mon; store.set('mon', mon) } if (e.code === 'KeyB') stand(); if (e.code === 'Escape') pause(); if (e.code === 'Tab') { const k = $('keysheet'); sheetT = k.classList.contains('off') ? 1e9 : 0 } });
  addEventListener('keyup', e => { keys[e.code] = 0 }); addEventListener('blur', () => { for (const k in keys) keys[k] = 0 });
  const cv = $('cv'); let d = null; cv.addEventListener('pointerdown', e => { d = [e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId) }); cv.addEventListener('pointermove', e => { if (!d) return; cam.yaw -= (e.clientX - d[0]) * .005; cam.pitch = THREE.MathUtils.clamp(cam.pitch + (e.clientY - d[1]) * .004, -.05, 1.4); d = [e.clientX, e.clientY]; cam.dragT = 0 }); cv.addEventListener('pointerup', () => d = null); cv.addEventListener('wheel', e => { cam.dist = THREE.MathUtils.clamp(cam.dist * (1 + Math.sign(e.deltaY) * .1), 2, 26); e.preventDefault() }, { passive: false });
}
const PAD = { // 左X-,左X+,左Y-,左Y+,右X-,右X+,右Y-,右Y+（ショベルはISO配列）
  excavator: ['KeyQ', 'KeyE', 'KeyL', 'KeyJ', 'KeyO', 'KeyU', 'KeyK', 'KeyI'], forklift: ['KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyJ', 'KeyL', 'KeyI', 'KeyK'], car: ['KeyA', 'KeyD', 'KeyW', 'KeyS'], drone: ['KeyQ', 'KeyE', 'Space', 'KeyX', 'KeyA', 'KeyD', 'KeyW', 'KeyS'] };
const padWas = {}; function pad() { const g = [...(navigator.getGamepads?.() || [])].find(Boolean); if (!g || !cur) return keys; const k = { ...keys }, m = PAD[cur.m]; for (let i = 0; i < 4; i++) { const v = Math.abs(g.axes[i]) > .12 ? g.axes[i] : 0, a = m[i * 2 + (v > 0 ? 1 : 0)]; if (a && v) k[a] = Math.max(+k[a] || 0, v * v) } for (const [b, c] of [[4, 'KeyH'], [5, 'KeyG'], [12, 'KeyW'], [13, 'KeyS'], [14, 'KeyA'], [15, 'KeyD'], [6, 'KeyR'], [7, 'KeyF']]) if (g.buttons[b]?.pressed) { k[c] = 1; if (!padWas[b]) pressed[c] = true } g.buttons.forEach((b, i) => padWas[i] = b.pressed); return k }

// ---------- 画面 ----------
function title() { screen('title'); A.stopHums(); const d = store.get('day', 0); $('btnGo').innerHTML = d ? `派遣記録の続き<span>${Math.min(d + 1, 16)}日目</span>` : '派遣記録をはじめる'; $('btnMute').textContent = store.get('mute', false) ? '音を出す' : '音を消す'; cur = { m: 'excavator', t: 'prune' }; world(); task = TASKS.prune.make({ event() { } }); put({ pos: { x: 1.9, y: 0, z: 1.0 }, yaw: .5 }); cam.dist = 7.2; cam.yaw = 2.55; cam.pitch = .10; cam.at.set(.55, 1.2, -.2) }
function board() { screen('matrix'); A.stopHums(); const T = Object.entries(TASKS); $('board').innerHTML = `<tr><th></th>${T.map(([, t]) => `<th>${t.name}<small>${t.place}</small></th>`).join('')}</tr>` + Object.keys(NAMES).map(m => `<tr><th>${NAMES[m][0]}<small>${NAMES[m][1]}</small></th>${T.map(([t]) => `<td><button type="button" data-c="${m}/${t}" aria-label="${NAMES[m][0]}で${TASKS[t].name}"><span class="fit">${FIT[m][t]}<i>%</i></span><span class="marks">${store.get('s_' + m + t, 0) ? `<small>感知のみ ${RANK[store.get('s_' + m + t, 0)]}</small>` : ''}${seal(store.get('r_' + m + t, 0))}</span></button></td>`).join('')}</tr>`).join(''); for (const b of $('board').querySelectorAll('button')) b.onclick = () => { day = null; brief(...b.dataset.c.split('/')) } }
function brief(m, t) {
  sound(); cur = { m, t }; const T = TASKS[t]; load(); screen('brief');
  $('order').innerHTML = `<h2>作業指示書</h2><div class="no"><span>${day != null ? `派遣 ${day + 1}日目` : '配車表による指名'}</span><span>担当　KAI-7</span></div>
  <table class="form"><tr><th>作業</th><td><b>${T.name}</b></td><th>場所</th><td>${T.place}</td></tr><tr><th>使用機械</th><td>${machine.name}</td><th>適合率</th><td>${FIT[m][t]}%</td></tr><tr><th>作業内容</th><td colspan="3">${T.goal}</td></tr><tr><th>依頼主より</th><td colspan="3" class="pen">${LINES[m + '/' + t][0]}　${T.client}</td></tr><tr><th>視界</th><td colspan="3"><div class="opt" id="optSee"><button type="button" data-o="0">外からも見る</button><button type="button" data-o="1">搭載カメラだけで働く</button></div></td></tr><tr><th>操作</th><td colspan="3"><ul class="keys">${machine.controls.map(([k, d]) => `<li><b>${k}</b>${d}</li>`).join('')}</ul></td></tr></table>
  <div class="act"><button class="go" id="go" type="button">作業をはじめる</button><button id="no" type="button">配車表へ</button></div>`;
  const see = () => { for (const b of $('optSee').children) b.setAttribute('aria-pressed', String(+b.dataset.o === +store.get('only', false))) }; for (const b of $('optSee').children) b.onclick = () => { store.set('only', b.dataset.o === '1'); see() }; see();
  $('go').onclick = play; $('no').onclick = board; $('go').focus({ preventScroll: true });
}
const sound = () => { A.audioInit(); A.setMuted(store.get('mute', false)) };

// ---------- 作業の組み立て ----------
function world() { if (G.world) { if (machine) take(); clearAll(); FX.length = 0; G.world.free() } G.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 }); G.world.timestep = 1 / 240; G.world.numSolverIterations = 6; G.events = new RAPIER.EventQueue(true); G.time = 0; acc = 0 }
function put(spawn) { const a = G.owned.length; machine = MACHINES[cur.m].make(spawn); owned = G.owned.splice(a); cam.dist = machine.camDist; sens = makeSensors(cur.m, machine, task); dets = [[], []] }
function take() { for (const o of owned) if (o.joint) removeJoint(o.joint); const rbs = new Set(); for (const o of owned) { if (o.rb) { rbs.add(o.rb); try { G.world.removeRigidBody(o.rb) } catch { } } if (o.obj) { G.scene.remove(o.obj); o.obj.traverse?.(n => n.geometry?.dispose()) } } if (machine.tow) { G.scene.remove(machine.tow.mesh) } G.links = G.links.filter(l => !rbs.has(l.rb)); owned = []; machine = null }
function load() { A.stopHums(); world(); task = TASKS[cur.t].make({ event }); put(task.spawn); cam.yaw = (task.spawn.yaw || 0) + .55; cam.pitch = .26; const p = machine.chassis.translation(); cam.at.set(p.x, p.y + 1, p.z) }
function play() { sound(); A.hum(cur.m === 'drone' ? 'rotor' : cur.m === 'excavator' ? 'diesel' : 'engine'); tPlay = 0; done = false; flipT = idleT = 0; only = store.get('only', false); mon = store.get('mon', true); view = only ? 2 : 0; quipT = 12; paused = false; $('pause').hidden = true; for (const k in pressed) delete pressed[k]; screen('hud'); const T = TASKS[cur.t]; $('tName').textContent = T.name; $('tGoal').textContent = T.goal; $('mName').textContent = machine.name; $('mMaker').textContent = machine.maker; $('keysheet').innerHTML = machine.controls.map(([k, d]) => `<li><b>${k}</b>${d}</li>`).join('') + `<li class="sep"><b>N</b>カメラを切り替える</li><li><b>M</b>手元の画面を出す・しまう</li>${only ? '' : '<li><b>V</b>外・運転席・搭載カメラ</li><li><b>ドラッグ</b>外の視点を回す</li>'}`; sheetT = 16; say(LINES[cur.m + '/' + cur.t][1], 6) }
function again() { load(); play() }
function stand() { if (!machine || done) return; const c = machine.chassis, p = c.translation(), q = c.rotation(), f = new THREE.Vector3(0, 0, -1).applyQuaternion(new THREE.Quaternion(q.x, q.y, q.z, q.w)); take(); put({ pos: { x: p.x, y: .05, z: p.z }, yaw: Math.atan2(-f.x, -f.z), hover: task.spawn.hover }); flipT = 0 }
function pause() { if (done) return; paused = !paused; $('pause').hidden = !paused; if (paused) A.stopHums(); else A.hum(cur.m === 'drone' ? 'rotor' : cur.m === 'excavator' ? 'diesel' : 'engine') }
const said = {}; function event(k) { if (state !== 'hud') return; const n = performance.now(); if (n - (said[k] || 0) < 2600) return; said[k] = n; say(pick(REACT[k] || [''])) }
function say(t, s = 3.6) { if (!t) return; $('cap').textContent = t; $('cap').style.opacity = 1; capT = s; idleT = 0 }

// ---------- 日報 ----------
function finish(quit) {
  done = true; A.stopHums(); const p = task.progress(), pen = task.penalties(), T = TASKS[cur.t], loss = pen.reduce((s, [, n, w]) => s + n * w, 0), ok = p.value >= 1 && !quit, late = Math.max(0, tPlay - T.par), r = !ok ? 0 : loss === 0 && !late ? 3 : loss <= 120 && late < T.par ? 2 : 1, key = (only ? 's_' : 'r_') + cur.m + cur.t; if (r > store.get(key, 0)) store.set(key, r); if (ok && day != null) store.set('day', Math.max(store.get('day', 0), Math.min(15, day + 1)));
  if (ok) A.chime(true); setTimeout(() => { screen('result'); $('report').innerHTML = `<h2>作業日報</h2><div class="no"><span>${day != null ? `派遣 ${day + 1}日目` : ''}</span><span>記入　KAI-7</span></div><table class="form"><tr><th>作業</th><td>${T.name}（${T.place}）</td></tr><tr><th>使用機械</th><td>${machine?.name ?? NAMES[cur.m][0]}</td></tr><tr><th>視界</th><td>${only ? '搭載カメラと距離センサーのみ' : '外部からの視点あり'}</td></tr></table><table class="form" style="border-top:0"><tr><td>出来高</td><td class="r">${p.label ?? ''} ${p.n}${p.need ? ' ／ ' + p.need : ''} ${p.unit}</td></tr>${pen.map(([n, c]) => `<tr><td>${n}</td><td class="r">${c}</td></tr>`).join('')}<tr><td>所要時間（目安 ${fmt(T.par)}）</td><td class="r">${fmt(tPlay)}</td></tr><tr><td colspan="2"><div id="rTop"><span class="pen">${REVIEW[RANK[r]]}<br>${T.client}</span><span id="rSeal"><span class="seal ${RANK[r].length > 1 ? 'w' : ''}">${RANK[r]}</span></span></div></td></tr></table><div class="act">${ok && day != null && day < 15 ? '<button class="go" id="nx" type="button">次の派遣先へ</button>' : ''}<button id="rt" type="button">もう一度やる</button><button id="mn" type="button">配車表へ</button></div>`; $('rt').onclick = again; $('mn').onclick = board; const n = $('nx'); if (n) n.onclick = () => { day++; brief(...CAMPAIGN[day]) } }, ok ? 1500 : 100);
}

// ---------- 進行 ----------
function step(h, k) { if (state === 'hud' && !done) machine.update(h, k, pressed); else machine?.update(h, {}, {}); for (const p in pressed) delete pressed[p]; task?.update(h); G.world.step(G.events); G.events.drainContactForceEvents(e => { const a = G.colliderInfo.get(e.collider1()), b = G.colliderInfo.get(e.collider2()), f = e.maxForceMagnitude(); a?.onForce?.(f, b); b?.onForce?.(f, a) }); G.time += h }
let dead = false;
function loop(now) {
  if (dead) return; try { frame(now) } catch (e) { dead = true; console.error(e); document.body.insertAdjacentHTML('beforeend', '<div class="err">計算が破綻したので作業を止めました。<br><button type="button" onclick="location.reload()" style="border-bottom:1px solid">開き直す</button></div>') }
}
function frame(now) {
  if (!window.__manual) requestAnimationFrame(loop); const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (G.world && !paused) { acc = Math.min(acc + dt, .06); const h = G.world.timestep, k = pad(); let n = 0; const t0 = performance.now(); while (acc >= h && n < 14) { step(h, k); acc -= h; n++; if (performance.now() - t0 > 26) { acc = 0; break } } stepFX(dt); sync(); task?.draw?.(); machine?.draw?.(); if (state === 'hud' && !done) tick(dt) }
  camera(dt); const on = state === 'hud' && sens && machine, full = on && view === 2; task?.onCamera?.(full ? { x: 0, y: 1, z: 0 } : G.camera.position); if (machine) followShadow(machine.chassis.translation());
  machine?.inside?.(!!on && view === 1); if (!full) G.renderer.render(G.scene, G.camera); perceive(dt, on, full);
}
// ---------- 感知の表示 ----------
function perceive(dt, on, full) {
  const o = $('ov'), x = o.getContext('2d'); $('monitor').hidden = $('scope').hidden = !on || !mon; $('hud').classList.toggle('mon', !!on && mon); if (!on) { if (ovOn) { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, o.width, o.height); ovOn = false } return }
  const q = Math.min(2, devicePixelRatio), W = innerWidth, H = innerHeight; if (o.width !== Math.round(W * q) || o.height !== Math.round(H * q)) { o.width = Math.round(W * q); o.height = Math.round(H * q) } x.setTransform(q, 0, 0, q, 0, 0); x.clearRect(0, 0, W, H); ovOn = true;
  const a = sens.index, b = full ? (a + 1) % sens.cams.length : a, R = { x: 0, y: 0, w: W, h: H - 82 }, live = !paused && !done; if (live) { sens.scan(dt); alarm(sens, machine, dt) }
  const look = (seeT -= dt) <= 0, snap = (shotT -= dt) <= 0; if (look) seeT = .11; if (snap) shotT = 1 / 15;
  if (full) { shoot(sens, a, 0, R, 1280, true, true); if (look) dets[0] = sens.detect(a, R.w / R.h); overlay(x, sens, a, R, dets[0], true, machine) }
  if (mon) {
    const m = $('screen').getBoundingClientRect(), r = { x: m.left, y: m.top, w: m.width, h: m.height }; if (snap) task.solid?.(true); shoot(sens, b, 1, r, 480, snap, false); if (snap) task.solid?.(false); if (look) dets[1] = sens.detect(b, r.w / r.h); overlay(x, sens, b, r, dets[1], false, machine);
    if (look) { const p = sens.prox, g = sens.rig.air ? sens.ground() : null; $('mCam').textContent = sens.cams[b].n + 'カメラ'; $('mAct').textContent = full ? '' : 'N で切替'; $('sNum').innerHTML = p.d < 5 ? `最短 <b class="${p.d < .35 ? 'hi' : ''}">${p.d.toFixed(2)}</b> m` : '周囲 5m 以内なし'; $('sAlt').textContent = g == null ? '' : `対地 ${g.toFixed(2)} m` } const c = $('scopeCv'); if (c.height !== 300) c.width = c.height = 300; const y = c.getContext('2d'); y.setTransform(2, 0, 0, 2, 0, 0); scope(y, sens, 150, machine);
  }
  $('bigCam').textContent = full ? `${sens.cams[a].n}カメラ` : ''; const w = sens.takeWrong(); if ((quipT -= dt) <= 0 && w && live && (mon || full) && capT <= 0) { quipT = 28; say(quip(w)) }
}
function tick(dt) {
  tPlay += dt; idleT += dt; capT -= dt; sheetT -= dt; if (capT <= 0) $('cap').style.opacity = 0; $('keysheet').classList.toggle('off', sheetT <= 0);
  if (machine.note) { say(machine.note); machine.note = null }
  const p = task.progress(); if ((hudT -= dt) <= 0) { hudT = .1; $('tNum').innerHTML = `${p.label ? `<i style="margin:0 6px 0 0">${p.label}</i>` : ''}${p.n}${p.need ? '<i>／</i> ' + p.need : ''}<i>${p.unit}</i>`; $('tTime').textContent = fmt(tPlay); $('pens').textContent = [p.note, ...task.penalties().filter(x => x[1]).map(([n, c]) => `${n} ${c}`)].filter(Boolean).join('　'); $('gauges').innerHTML = machine.gauges().map(([n, v, u, r]) => `<div class="g"><span>${n}</span><b>${v}</b><i>${u}</i>${u ? `<u><s class="${r > .92 && n !== '電池' ? 'hi' : ''}" style="width:${Math.max(0, Math.min(1, r)) * 100}%"></s></u>` : ''}</div>`).join('') }
  const q = machine.chassis.rotation(), y = new THREE.Vector3(0, 1, 0).applyQuaternion(new THREE.Quaternion(q.x, q.y, q.z, q.w)).y; if (y < .4) { flipT += dt; if (flipT > 1 && flipT - dt <= 1) event('flip') } else flipT = 0; if (idleT > 50) say(pick(REACT.idle)); if (p.value >= 1) finish();
}
function camera(dt) {
  const c = G.camera; cam.dragT += dt; if (machine && state === 'hud' && view === 1) { const k = machine.cockpit(); c.position.copy(k.pos); c.up.copy(k.up); c.lookAt(k.pos.clone().add(k.dir)); if (c.fov !== 68) { c.fov = 68; c.updateProjectionMatrix() } return } c.up.set(0, 1, 0); if (c.fov !== 42) { c.fov = 42; c.updateProjectionMatrix() }
  if (state === 'title') cam.yaw += dt * .025; else if (machine) { const p = machine.chassis.translation(), w = machine.tool.translation(); cam.at.lerp(new THREE.Vector3(p.x * .6 + w.x * .4, Math.max(.8, p.y * .55 + w.y * .45 + .35), p.z * .6 + w.z * .4), Math.min(1, dt * 3.5)) }
  const d = cam.dist * (state === 'brief' ? 1.1 : 1); c.position.set(cam.at.x + Math.sin(cam.yaw) * Math.cos(cam.pitch) * d, Math.max(.25, cam.at.y + Math.sin(cam.pitch) * d), cam.at.z + Math.cos(cam.yaw) * Math.cos(cam.pitch) * d); c.lookAt(cam.at);
}
addEventListener('DOMContentLoaded', () => {
  $('btnGo').onclick = () => { day = Math.min(store.get('day', 0), 15); brief(...CAMPAIGN[day]) }; $('btnBoard').onclick = () => { sound(); board() }; $('btnBack').onclick = title; $('btnMute').onclick = () => { store.set('mute', !store.get('mute', false)); sound(); $('btnMute').textContent = store.get('mute') ? '音を出す' : '音を消す' };
  $('pResume').onclick = pause; $('pRetry').onclick = again; $('pEnd').onclick = () => { paused = false; $('pause').hidden = true; finish(true) }; $('pMenu').onclick = () => { paused = false; board() };
  window.__kc = { tick: () => loop(performance.now()), go: (m, t) => { day = null; brief(m, t); play() }, sim: (s, k = {}) => { for (let i = 0; i < s * 240; i++) step(1 / 240, k); sync(); task?.draw?.(); machine?.draw?.() }, cam, keys, get sens() { return sens }, set view(v) { view = v }, get machine() { return machine }, get task() { return task }, get state() { return state } };
  boot().catch(e => { console.error(e); document.body.insertAdjacentHTML('beforeend', `<pre class="err">起動できませんでした。\n${e.stack}</pre>`) });
});
