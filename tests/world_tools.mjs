import assert from 'node:assert/strict';
import {createTools} from '../web/world/tools.js';
import {passes} from '../web/world/passes.js';

// Exercise the same controller contract as the browser without a GPU or network.
const vector=(...xyz)=>({toArray:()=>xyz.slice()});
const state={
  world:{main:{type:'camera'},player:{type:'player'},toggle:{type:'ui',action:'pause'}},
  input:{keys:new Set(),pitch:0,paused:false,look(x,y){this.pitch=y},reset(){this.keys.clear()}},
  actor:{position:{...vector(1,0,1),x:1,y:0,z:1},rotation:{y:0}},pilot:{size:[1,2,1]},playerId:'player',
  obstacles:[{id:'wall',min:vector(1.5,0,1),max:vector(2,1,2)}],screens:['main'],feeds:new Map(),
  cameras:new Map([['main',{camera:{position:vector(3,4,5),fov:60},spec:{}}]]),lods:[],
  frames:0,time:0,renderer:{domElement:{width:400,height:300},info:{render:{calls:5},memory:{textures:2}}}
};
globalThis.window={carolWorld:()=>({active:'main',screens:['main'],fps:60})};
const actions=new Map([['toggle',{tagName:'BUTTON',click(){state.input.paused=!state.input.paused},getBoundingClientRect(){return {x:1,y:1,width:10,height:8}}}]]);
const monitor=createTools(state,actions,(frames,dt,all)=>{state.frames+=frames;state.time+=frames*dt;return all},true);
monitor.install();
const api=window.carolDev;
api.input({type:'key',code:'KeyW',down:true});
assert.deepEqual(api.inspect('player').keys,['KeyW']);
api.input({type:'reset'});
api.input({type:'click',id:'toggle'});
assert.equal(api.inspect().player.paused,true);
assert.deepEqual(api.inspect('player').keys,[]);
assert.deepEqual(api.inspect('collisions').contacts,['wall']);
assert.equal(api.inspect('id:player').type,'player');
assert.equal(api.inspect('camera').active,'main');
api.inspect('scene').main.type='light';
assert.equal(api.inspect('main').type,'camera');
api.step(60);
assert.equal(api.inspect('performance').elapsed,1);
assert.equal(api.step(1,.01,true),true);
monitor.rendered(30);
monitor.rendered(50);
assert.equal(api.inspect('performance').frameMs,40);
assert.equal(api.inspect('performance').p95Ms,50);
assert.equal(api.inspect('performance').drawCalls,5);
api.resetStats();
assert.equal(api.inspect('performance').frameMs,0);
assert.throws(()=>api.step(0,-1));
assert.throws(()=>api.step(100000));
assert.throws(()=>api.input({type:'stick',x:5,z:0}));
assert.throws(()=>api.input({type:'click',id:'absent'}));
assert.throws(()=>api.inspect('__proto__'));
assert.ok(passes('main',state.world.main).every(code=>typeof code==='string'));
console.log('3D controller: input, snapshots, stepping, contacts and timing passed');
