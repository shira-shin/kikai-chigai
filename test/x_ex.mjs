import {core,world,runner,P} from './env.mjs';import {excavator,fourBar} from '../src/m_excavator.js';import {ground} from '../src/env.js';import {angleX,angleY} from '../src/mech.js';
const D=Math.PI/180;console.log('linkage L by phi:',[-128,-100,-70,-40,-10,20,42].map(a=>a+':'+fourBar(a*D).L.toFixed(3)).join(' '));
world();ground({});const m=excavator({pos:{x:0,y:0,z:0}}),run=runner(m),R=m.rams;const g=()=>m.gauges().map(x=>x[0]+x[1]).join(' ');const [base,,up,boom,arm,bk]=m.parts;
const st=(l)=>console.log(l.padEnd(14),'base',P(base),'yaw',(2*Math.atan2(base.rotation().y,base.rotation().w)).toFixed(2),'bk',P(bk),'ang',(angleX(up,boom)/D).toFixed(0),(angleX(boom,arm)/D).toFixed(0),(angleX(arm,bk)/D).toFixed(0),'|',g());
console.log('mass',m.parts.reduce((s,p)=>s+p.mass(),0).toFixed(0));
run(.02);st('t0');run(2);st('settle');for(const [k,s] of [['KeyI',2],['KeyK',3],['KeyI',1.5],['KeyL',2.5],['KeyJ',2],['KeyO',2.5],['KeyU',2.5],['KeyG',2],['KeyH',2],['KeyQ',2],['KeyW',3],['KeyA',3]]){const t=performance.now();run(s,{[k]:1});st(k+' '+s+'s');if(k=='KeyW')console.log('ms/simsec',((performance.now()-t)/s).toFixed(0))}run(2);st('rest');
