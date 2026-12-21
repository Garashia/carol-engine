// Run real Ember Vale game logic with a deterministic clock and no browser.
import {readFileSync, realpathSync, statSync} from 'node:fs';
import {isAbsolute, relative, sep} from 'node:path';
import {overlaps} from '../web/engine.js';
import {createGame} from '../web/game.js';

const route = [184,343,558,729,912,1070,1209,1396];
const scenarios = new Map([
  ['checkpoint', {jumps:route.slice(0,2), expected:{
    status:'playing', deaths:1, checkpoint:'camp', scoreBeforeFall:4, score:4, atCamp:true
  }}],
  ['win', {jumps:route, expected:{
    status:'won', deaths:0, checkpoint:'camp', score:8, total:8
  }}]
]);

// Render calls still go through the game. Pixels, sound and plugins are not tested.
const noop = () => {};
const gradient = () => ({addColorStop:noop});
const ctx = {fillRect:noop,fillText:noop,drawImage:noop,save:noop,restore:noop,
  translate:noop,scale:noop,createLinearGradient:gradient,createRadialGradient:gradient};
const canvas = () => Object.assign(new EventTarget(),{getContext:()=>ctx});
globalThis.document = {createElement:canvas};
globalThis.matchMedia = () => ({matches:false});
globalThis.fetch = async url => {
  if (!String(url).endsWith('/plugins/manifest.json')) throw Error('Unexpected asset request');
  return {ok:true, json:async()=>[]};
};

async function play(name, scene) {
  const {jumps,expected} = scenarios.get(name);
  const queue = new Map();
  let frame = 0, id = 0, nextJump = 0, scoreBeforeFall = null, game;
  globalThis.window = new EventTarget();
  globalThis.performance = {now:()=>frame*1000/60};
  globalThis.requestAnimationFrame = fn => {queue.set(++id,fn); return id;};
  globalThis.cancelAnimationFrame = id => queue.delete(id);
  const press = (code,up=false) =>
    window.dispatchEvent(Object.assign(new Event(up?'keyup':'keydown'),{code}));
  let state;
  try {
    game = createGame(canvas(),scene);
    await game.ready;
    game.play();
    state = game.getState();
    if (state.extensionError) throw Error(state.extensionError);
    press('ArrowRight');
    while (frame < 540 && state.status === 'playing' && state.deaths === 0) {
      const p = state.player;
      if (p.grounded && nextJump < jumps.length && p.x >= jumps[nextJump]) {
        press('Space'); press('Space',true);
        nextJump++;
      }
      if (queue.size !== 1) throw Error('Expected exactly one active game loop');
      const [handle, fn] = queue.entries().next().value;
      queue.delete(handle);
      frame++;
      scoreBeforeFall = state.score;
      fn(performance.now());
      state = game.getState();
    }
    const {status,deaths,checkpoint,score,total,player} = state;
    const actual = {status,deaths,checkpoint,score};
    if (name === 'checkpoint') {
      const camp = scene.entities.find(e=>e.type==='checkpoint' && e.id==='camp');
      actual.scoreBeforeFall = scoreBeforeFall;
      actual.atCamp = !!camp && overlaps(player,camp);
    } else actual.total = total;
    const passed = Object.keys(expected).every(k=>expected[k]===actual[k]);
    return {name,passed,expected,actual,frame,player:{x:player.x,y:player.y},jumpsTaken:nextJump};
  } catch (e) {
    return {name,passed:false,expected,actual:state??null,frame,error:e.message};
  } finally {
    game?.destroy();
  }
}

function readScene(path) {
  const file = realpathSync(path);
  const local = relative(process.cwd(),file);
  if (isAbsolute(local) || local.split(sep)[0]==='..' || !file.endsWith('.json'))
    throw Error('Expected a JSON scene inside this project');
  const stat = statSync(file);
  if (!stat.isFile() || stat.size > 2*1024*1024)
    throw Error('Expected a JSON scene inside this project (2 MiB max)');
  const scene = JSON.parse(readFileSync(file,'utf8'));
  // Bound render loops even when inspecting a scene that has not passed carol check.
  if (!Array.isArray(scene?.entities) || scene.entities.length>2000 ||
      !Number.isFinite(scene.width) || scene.width<640 || scene.width>32000 || scene.height!==360 ||
      !Number.isFinite(scene.gravity) || scene.gravity<1 || scene.gravity>10000 ||
      scene.entities.some(({x,y,w,h})=>![x,y,w,h].every(Number.isFinite) ||
        x<0 || y<0 || w<1 || h<1 || x+w>scene.width || y+h>scene.height))
    throw Error('Invalid scene bounds or gravity');
  return scene;
}

const args = process.argv.slice(2);
const json = args.includes('--json');
const usage = 'carol playtest [checkpoint|win] [--scene FILE] [--json] | --list [--json]';
async function main() {
  let name, path, list=false;
  for (let i=0; i<args.length; i++) {
    const arg = args[i];
    if (arg==='--json') continue;
    if (arg==='--list') list=true;
    else if (arg==='--scene' && !path && args[i+1] && !args[i+1].startsWith('-')) path=args[++i];
    else if (scenarios.has(arg) && !name) name=arg;
    else throw Error(usage);
  }
  const names = [...scenarios.keys()];
  if (list) {
    if (name || path) throw Error(usage);
    console.log(json ? JSON.stringify({scenarios:names}) : names.join('\n'));
    return;
  }
  path ??= 'web/scene.json';
  const scene = readScene(path);
  const results = [];
  for (const test of name?[name]:names) results.push(await play(test,scene));
  const passed = results.every(r=>r.passed);
  if (json) console.log(JSON.stringify({scene:path,passed,results}));
  else for (const r of results) {
    console.log(r.passed?'PASS':'FAIL',r.name,'frame',r.frame,JSON.stringify(r.actual));
    if (!r.passed) console.log('Expected',JSON.stringify(r.expected),r.error??'');
  }
  if (!passed) process.exitCode=1;
}

main().catch(e=>{
  if (json) console.log(JSON.stringify({passed:false,error:e.message}));
  else console.error(e.message);
  process.exitCode=2;
});
