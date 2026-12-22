import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateBehaviors, moveBody, Particles, Sound} from '../web/engine.js';
import {createGame} from '../web/game.js';

const stock=JSON.parse(readFileSync(new URL('../web/scene.json',import.meta.url)));
const byId=(s,id)=>s.entities.find(e=>e.id===id);
const testAction=a=>{
  const s=structuredClone(stock);
  byId(s,'camp').on={activate:[a]};
  validateBehaviors(s);
};
validateBehaviors(stock);
for (const a of [null,[],{}, {target:'fox'}, {target:'none',tone:440}, {tone:79},
  {tone:'440'}, {tone:2001}, {tone:440,burst:'#ff00ff'}, {burst:'#fff'}, {burst:123},
  {speed:200}, {target:'fox',speed:0}, {target:'fox',jump:3001}, {enabled:1},
  {target:'fox',enabled:false}, {tone:440,minScore:0.5}, {tone:440,minScore:2001},
  {tone:440,extra:true}, {script:'throw Error()'}, JSON.parse('{"__proto__":{}}')])
  assert.throws(()=>testAction(a));
for (const on of [null,[],{collect:[{tone:440}]},{activate:[]},
  {activate:Array(9).fill({tone:440})},{activate:{tone:440}}]) {
  const s=structuredClone(stock);
  byId(s,'camp').on=on;
  assert.throws(()=>validateBehaviors(s));
}
const disabledFloor={x:0,y:10,w:100,h:4,enabled:false};
const falling={x:1,y:0,w:2,h:2,vx:0,vy:100};
assert.equal(moveBody(falling,[disabledFloor],.1),undefined);
assert.equal(falling.grounded,false);

// Use the real input, fixed-step loop and collisions. Observe effects just before
// they would reach the audio device or particle system.
const tones=[], bursts=[];
Sound.prototype.tone=hz=>tones.push(hz);
Particles.prototype.emit=(x,y,c)=>bursts.push([x,y,c]);
const noop=()=>{}, grad=()=>({addColorStop:noop});
const ctx={fillRect:noop,fillText:noop,drawImage:noop,save:noop,restore:noop,
  translate:noop,scale:noop,createLinearGradient:grad,createRadialGradient:grad};
const canvas=()=>Object.assign(new EventTarget(),{getContext:()=>ctx});
globalThis.window=new EventTarget();
globalThis.document={createElement:canvas};
globalThis.matchMedia=()=>({matches:false});
globalThis.fetch=async()=>({ok:true,json:async()=>[]});
let now=0,frame;
globalThis.performance={now:()=>now};
globalThis.requestAnimationFrame=fn=>{frame=fn; return 1;};
globalThis.cancelAnimationFrame=()=>{frame=null;};
function tick(n) { while (n-->0) frame(now+=1000/60); }

const level=structuredClone(stock);
level.entities=level.entities.filter(e=>['fox','bluff','shard1','camp','gate'].includes(e.id));
byId(level,'bluff').on={land:[{target:'fox',speed:201}]};
Object.assign(byId(level,'shard1'),{x:112,y:234,on:{collect:[
  {target:'gate',enabled:true,minScore:1},{target:'fox',speed:220},
  {target:'camp',burst:'#6a67ef'},{tone:1000,minScore:2}
]}});
Object.assign(byId(level,'camp'),{x:122,on:{activate:[{tone:610},{target:'fox',jump:450}]}});
Object.assign(byId(level,'gate'),{x:177,y:187,enabled:false,on:{enter:[{tone:1200}]}});
const original=structuredClone(level);
const game=createGame(canvas(),level);
await game.ready;
game.play();
tick(10);
const state=game.getState();
assert.equal(state.score,1);
assert.equal(state.checkpoint,'camp');
assert.equal(state.player.speed,220); // land ran before collect, not every tick
assert.equal(state.player.jump,450);
assert.equal(tones.filter(t=>t===610).length,1);
assert(!tones.includes(1000));
assert.deepEqual(bursts.filter(b=>b[2]==='#6a67ef'),[[136,224.5,'#6a67ef']]);
window.dispatchEvent(Object.assign(new Event('keydown'),{code:'ArrowRight'}));
tick(18);
assert.equal(game.getState().status,'won');
assert(tones.includes(1200));
game.reset();
assert.equal(game.getState().player.speed,176);
assert.equal(game.getState().score,0);
assert.deepEqual(level,original);

// Disable the crystal. The gate now stays disabled even while the player overlaps it.
byId(level,'shard1').enabled=false;
game.setScene(level);
game.play();
window.dispatchEvent(Object.assign(new Event('keydown'),{code:'ArrowRight'}));
tick(20);
assert(game.getState().player.x>145);
assert.equal(game.getState().player.speed,201);
assert.equal(game.getState().status,'playing');
assert.equal(game.getState().score,0);

const danger=structuredClone(stock);
Object.assign(byId(danger,'briar'),{x:113,on:{hit:[{enabled:false},{tone:321}]}});
byId(danger,'fox').on={respawn:[{jump:500},{tone:654}]};
game.setScene(danger);
game.play();
tick(10);
assert.equal(game.getState().deaths,1);
assert.equal(game.getState().player.jump,500);
assert.deepEqual(tones.slice(-3),[321,240,654]);
byId(danger,'fox').enabled=true;
assert.throws(()=>game.setScene(danger));
game.destroy();
console.log('Scene behaviors OK (validation, all six events, targets, conditions, collisions, reset)');
