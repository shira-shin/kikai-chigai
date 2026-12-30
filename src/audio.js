// 合成音：エンジン・油圧・ローター・衝突・つぶれる音
let ac = null, master, noiseBuf;
const voices = {};
export function audioInit() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  ac = new (window.AudioContext || window.webkitAudioContext)();
  master = ac.createGain(); master.gain.value = .5; master.connect(ac.destination);
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noiseBuf.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { b = .97 * b + .03 * (Math.random() * 2 - 1); d[i] = b * 4 + (Math.random() * 2 - 1) * .3 }
}
export function setMuted(m) { if (master) master.gain.value = m ? 0 : .5 }
function noiseSrc() { const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; return s }
// 持続音（機械ごとに一つ）
export function hum(kind) {
  if (!ac) return null; if (voices[kind]) return voices[kind];
  const g = ac.createGain(); g.gain.value = 0; g.connect(master);
  const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 400; f.Q.value = 3; f.connect(g);
  const o = ac.createOscillator(); o.type = kind === 'rotor' ? 'sawtooth' : 'sawtooth'; o.frequency.value = 40; const og = ac.createGain(); og.gain.value = .5; o.connect(og); og.connect(f); o.start();
  const o2 = ac.createOscillator(); o2.type = 'square'; o2.frequency.value = 20; const og2 = ac.createGain(); og2.gain.value = .25; o2.connect(og2); og2.connect(f); o2.start();
  const n = noiseSrc(); const nf = ac.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 900; nf.Q.value = .8; const ng = ac.createGain(); ng.gain.value = .0; n.connect(nf); nf.connect(ng); ng.connect(g); n.start();
  const v = { g, f, o, o2, ng, nf, kind }; voices[kind] = v; return v;
}
// rpm 0..1 / load 0..1
export function setHum(kind, rpm, load = 0, vol = 1) {
  const v = voices[kind]; if (!v) return; const t = ac.currentTime;
  if (kind === 'rotor') { const f = 70 + rpm * 160; v.o.frequency.setTargetAtTime(f, t, .05); v.o2.frequency.setTargetAtTime(f / 2, t, .05); v.f.frequency.setTargetAtTime(500 + rpm * 2200, t, .05); v.ng.gain.setTargetAtTime(.25 + rpm * .5, t, .05); v.nf.frequency.setTargetAtTime(1200 + rpm * 1500, t, .1); v.g.gain.setTargetAtTime(.12 * vol * (.3 + rpm), t, .05) }
  else { const f = 28 + rpm * 55; v.o.frequency.setTargetAtTime(f, t, .08); v.o2.frequency.setTargetAtTime(f / 2, t, .08); v.f.frequency.setTargetAtTime(180 + rpm * 700 + load * 400, t, .08); v.ng.gain.setTargetAtTime(load * .5, t, .05); v.nf.frequency.setTargetAtTime(2400 + load * 1800, t, .1); v.g.gain.setTargetAtTime(.16 * vol * (.4 + rpm * .8), t, .08) }
}
export function stopHums() { if (!ac) return; for (const k in voices) { const v = voices[k]; v.g.gain.setTargetAtTime(0, ac.currentTime, .05); setTimeout(() => { try { v.o.stop(); v.o2.stop() } catch { } }, 400); delete voices[k] } }
// 単発音
export function thud(power = .5, pitch = 1) {
  if (!ac) return; const t = ac.currentTime, s = noiseSrc(), f = ac.createBiquadFilter(), g = ac.createGain();
  f.type = 'lowpass'; f.frequency.value = (300 + power * 1600) * pitch; s.connect(f); f.connect(g); g.connect(master);
  g.gain.setValueAtTime(Math.min(1, power) * .9, t); g.gain.exponentialRampToValueAtTime(.001, t + .12 + power * .25); s.start(t, Math.random()); s.stop(t + .5);
  const o = ac.createOscillator(), og = ac.createGain(); o.frequency.setValueAtTime(90 * pitch, t); o.frequency.exponentialRampToValueAtTime(35, t + .2); og.gain.setValueAtTime(power * .6, t); og.gain.exponentialRampToValueAtTime(.001, t + .25); o.connect(og); og.connect(master); o.start(t); o.stop(t + .3);
}
export function squish() { if (!ac) return; const t = ac.currentTime, s = noiseSrc(), f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'bandpass'; f.frequency.setValueAtTime(1800, t); f.frequency.exponentialRampToValueAtTime(300, t + .18); f.Q.value = 4; s.connect(f); f.connect(g); g.connect(master); g.gain.setValueAtTime(.7, t); g.gain.exponentialRampToValueAtTime(.001, t + .25); s.start(t); s.stop(t + .3) }
export function snap() { if (!ac) return; const t = ac.currentTime, s = noiseSrc(), f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'highpass'; f.frequency.value = 1500; s.connect(f); f.connect(g); g.connect(master); g.gain.setValueAtTime(.9, t); g.gain.exponentialRampToValueAtTime(.001, t + .09); s.start(t); s.stop(t + .12); thud(.3, 1.6) }
export function crash() { for (let i = 0; i < 4; i++) setTimeout(() => { if (!ac) return; const t = ac.currentTime, s = noiseSrc(), f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'highpass'; f.frequency.value = 2500 + Math.random() * 3000; s.connect(f); f.connect(g); g.connect(master); g.gain.setValueAtTime(.5, t); g.gain.exponentialRampToValueAtTime(.001, t + .3); s.start(t); s.stop(t + .35) }, i * 45) }
export function beep(freq = 880, dur = .08, vol = .2) { if (!ac) return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + .02) }
export function chime(ok = true) { const seq = ok ? [660, 880, 1320] : [440, 330, 220]; seq.forEach((f, i) => setTimeout(() => beep(f, .18, .22), i * 120)) }
