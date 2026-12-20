// Headless physics + game state smoke test. Swap the canvas stub for a real
// canvas in browser tests. Only browser events, the clock and draw calls are stubbed.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { moveBody, GameLoop } from '../web/engine.js';
import { createGame } from '../web/game.js';

const body = {x:10, y:2, w:8, h:8, vx:0, vy:600};
const floor = [{x:0, y:15, w:30, h:1}];
moveBody(body, floor, 0.1);
assert.equal(body.y, 7);
assert.equal(body.grounded, true);
body.y=24;
body.vy=-300;
moveBody(body, [{...floor[0],oneWay:true}], 0.05);
assert.equal(body.y, 9);

let now=0, next=0;
const queue=new Map();
globalThis.performance={now:()=>now};
globalThis.requestAnimationFrame=fn=>{queue.set(++next,fn);return next;};
globalThis.cancelAnimationFrame=id=>queue.delete(id);
function tick(n=1) {
  while(n-->0) {
    assert.equal(queue.size,1,'Expected exactly one loop');
    const [id,fn]=queue.entries().next().value;
    queue.delete(id);
    fn(now+=1000/60);
  }
}

let calls=0;
const loop=new GameLoop(()=>calls++, ()=>{});
loop.start();
loop.start();
tick(60);
assert.ok(Math.abs(120-calls)<=1);
loop.stop();

const noop=()=>{};
const grad=()=>({addColorStop:noop});
const ctx={fillRect:noop,fillText:noop,drawImage:noop,save:noop,restore:noop,
  translate:noop,scale:noop,createLinearGradient:grad,createRadialGradient:grad};
const canvas=()=>Object.assign(new EventTarget(),{getContext:()=>ctx});
globalThis.window=new EventTarget();
globalThis.document={createElement:canvas};
globalThis.matchMedia=()=>({matches:false});
globalThis.fetch=async url=>{
  assert.ok(String(url).endsWith('/plugins/manifest.json'));
  return {ok:true,json:async()=>[]};
};
const scene=JSON.parse(readFileSync(new URL('../web/scene.json',import.meta.url)));
const game=createGame(canvas(),scene);
const key=(code,up=false)=>window.dispatchEvent(Object.assign(new Event(up?'keyup':'keydown'),{code}));
const tap=code=>{key(code);key(code,true);};
const state=()=>game.getState();
game.play();
await game.ready;
assert.equal(state().extensionError,null);
assert.equal(state().status,'playing');
tick(20);
game.pause();
assert.equal(queue.size,0);
assert.equal(state().status,'paused');
game.play();
tap('KeyR');
tick(3);
assert.equal(queue.size,1);

// Walk into a gap, then restart. This also tests keyboard listeners.
key('ArrowRight');
tick(87);
assert.equal(state().deaths,1);
key('ArrowRight',true);
game.reset();
game.lookAt(10000);
assert.equal(state().cameraX,scene.width-640);
game.setScene(scene);
assert.equal(state().cameraX,0);

// This route intentionally exercises the stock level, without optional plugins.
game.play();
key('ArrowRight');
const jumps=[184,343,558,729,912,1070,1209,1396];
for(let i=0; i<540 && state().status==='playing'; i++) {
  const p=state().player;
  if(p.grounded && p.x>=jumps[0]) {tap('Space');jumps.shift();}
  tick();
}
assert.equal(state().status,'won');
assert.equal(state().score,8);
assert.equal(state().deaths,0);
assert.equal(state().checkpoint,'camp');
key('ArrowRight',true);
tap('Enter');
tick(2);
assert.equal(state().status,'playing');
assert.equal(state().score,0);
game.destroy();
assert.equal(queue.size,0);
console.log('Canvas runtime OK (8/8 embers; checkpoint, death, win, restart)');

const {Assets, SpriteAnimation}=await import('../web/engine.js');
const assets=new Assets();
let loads=0;
globalThis.fetch=async()=>({ok:true,json:()=>++loads});
assert.deepEqual(await Promise.all([assets.json('./level'),assets.json('level')]),[1,1]);
assets.clear();
assert.equal(await assets.json('level'),2);
const sprite=new SpriteAnimation([{},{}],10,false);
sprite.update(.1);
assert.equal(sprite.index,1);
sprite.update(.1);
assert.equal(sprite.done,true);
sprite.reset();
assert.equal(sprite.index,0);
