// Node 用の最小 DOM と計測道具
const ctx=new Proxy({},{get:(o,k)=>k==='measureText'?()=>({width:10}):/Gradient/.test(k)?()=>({addColorStop(){}}):()=>{},set:()=>true});globalThis.document={createElement:()=>({getContext:()=>ctx,width:1,height:1})};
export const core=await import('../src/core.js');const {THREE,RAPIER,G}=core;await RAPIER.init();G.scene=new THREE.Scene();
export function world(h=1/240){if(G.world){core.clearAll();G.world.free()}G.world=new RAPIER.World({x:0,y:-9.81,z:0});G.world.timestep=h;G.world.numSolverIterations=6;G.events=new RAPIER.EventQueue(true);G.time=0}
export function runner(m,task){return(sec,k={},each)=>{const h=G.world.timestep;for(let i=0;i<Math.round(sec/h);i++){m?.update(h,k,{});task?.update(h);G.world.step(G.events);G.events.drainContactForceEvents(e=>{const a=G.colliderInfo.get(e.collider1()),b=G.colliderInfo.get(e.collider2()),f=e.maxForceMagnitude();a?.onForce?.(f,b);b?.onForce?.(f,a)});G.time+=h;each?.(i*h)}}}
export const P=(rb)=>{const t=rb.translation();return [t.x,t.y,-t.z].map(v=>v.toFixed(2)).join(',')};
