import {createGame} from './game.js';
import * as engine from './engine.js';

const $ = id => document.getElementById(id);
const on = (id, handler) => $(id).addEventListener('click', handler);
const el = (tag, text, cls) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
};
const icons = {
  down:'M6 9l6 6 6-6',right:'M9 6l6 6-6 6',
  undo:'M9 4L3 10l6 6M3 10h11a7 7 0 017 7v2',redo:'M15 4l6 6-6 6m6-6H10a7 7 0 00-7 7v2',
  save:'M4 3h12l5 5v13H3V3Zm3 0v6h9V3M7 21v-8h10v8',
  upload:'M12 16V3m-6 6 6-6 6 6M3 16v5h18v-5',download:'M12 3v13m-6-6 6 6 6-6M3 16v5h18v-5',
  open:'M14 3h7v7m0-7L10 14M10 5H4v15h15v-6',play:'M5 3l15 9-15 9Z',pause:'M6 5h3v14H6zm9 0h3v14h-3z',stop:'M5 5h14v14H5z',
  help:'M22 12a10 10 0 11-20 0 10 10 0 1120 0M9 9a3 3 0 116 0c0 2-3 2-3 5m0 3v.2',
  info:'M22 12a10 10 0 11-20 0 10 10 0 1120 0m-10-1v5m0-9v.1',
  layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  plus:'M12 4v16M4 12h16',collapse:'M6 3l6 6 6-6M6 21l6-6 6 6',close:'M5 5l14 14M19 5L5 19',
  search:'M17 10a7 7 0 11-14 0 7 7 0 1114 0m-2 5 6 6',
  frame:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6M7 7h10v10H7z',
  cursor:'M4 3l16 9-7 1-3 7z',hand:'M7 12V6a1.7 1.7 0 013.4 0v5V4a1.7 1.7 0 013.4 0v7-5a1.7 1.7 0 013.4 0v6-3a1.7 1.7 0 013.4 0v6a7 7 0 01-7 7h-1q-3 0-5-3l-5-7q0-4 4 0L7 13',
  grid:'M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18',
  maximize:'M3 9V3h6M15 3h6v6M3 15v6h6M15 21h6v-6',minimize:'M9 3v6H3m18 0h-6V3M3 15h6v6m6 0v-6h6',
  sound:'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q7 7 0 14',mute:'M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6',
  sliders:'M3 7h3m5 0h10M3 17h10m5 0h3M6 5h5v4H6zM13 15h5v4h-5z',
  copy:'M9 9h12v12H9zM15 6V3H3v12h3',trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  browser:'M3 4h18v16H3zM3 12h18M9 4v8m6-8v8',terminal:'M4 5l7 7-7 7m9 0h8',
  log:'M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h8',
  file:'M5 2h9l5 5v15H5zM14 2v6h5m-10 5h6m-6 4h4',
  monitor:'M3 4h18v13H3zM12 17v4m-4 0h8',pipeline:'M6 2h12v5H6zM6 17h12v5H6zM12 7v10m-4-5 4 4 4-4',
  refresh:'M20 11a8 8 0 10-2 7M20 5v6h-6',
  scene:'M3 3h8v8H3zM13 13h8v8h-8zM13 3h8v8h-8zM3 13h8v8H3z',
  player:'M3 4l6 4h6l6-4-1 12-8 5-8-5zM7 13l2 1m8-1-2 1m-4 3h2',
  platform:'M2 12l7-6h13l-7 6H2v5h13l7-6V6M15 12v5',
  shard:'M12 2l7 9-7 11-7-11zM12 2v20M5 11h14',
  checkpoint:'M5 21V3m0 1c6-4 9 4 15 0v9c-6 4-9-4-15 0',
  spikes:'M2 19l4-11 3 9 4-13 3 13 3-8 3 10z',
  goal:'M3 21h18M5 21V10a7 7 0 0114 0v11M9 21V10a3 3 0 016 0v11',
  transform:'M3 12h18M12 3v18M6 9l-3 3 3 3M9 6l3-3 3 3M9 18l3 3 3-3m3-9 3 3-3 3',
  motion:'M13 2L4 14h7l-1 8 10-12h-8z',
  cube:'M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10',
  method:'M6 19q4 4 5-2l2-10q1-6 5-2M7 11h10',
  gemini:'M12 2Q13 11 22 12Q13 13 12 22Q11 13 2 12Q11 11 12 2Z',
  chatgpt:'M12 2l8 5v10l-8 5-8-5V7zM12 7l4 2.5v5L12 17l-4-2.5v-5z',
  claude:'M12 2v20M2 12h20M7 3l10 18M3 7l18 10M3 17 21 7M7 21 17 3'
};
function icon(name, cls = '') {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  const path = document.createElementNS(ns, 'path');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'icon ' + cls);
  const filled = ['play', 'stop', 'pause', 'gemini'].includes(name);
  for (const [key, value] of Object.entries({
    d:icons[name] || icons.cube, fill:filled ? 'currentColor' : 'none',
    stroke:'currentColor', 'stroke-width':1.7, 'stroke-linecap':'round', 'stroke-linejoin':'round'
  })) path.setAttribute(key, value);
  svg.append(path);
  return svg;
}
for (const node of document.querySelectorAll('[data-icon]')) {
  if (!node.textContent && node.title) node.setAttribute('aria-label', node.title);
  node.prepend(icon(node.dataset.icon));
}

const types = {player:'Player',platform:'Platform',shard:'Shard',spikes:'Spikes',checkpoint:'Checkpoint',goal:'Goal'};
const defaults = {platform:[112,28], shard:[14,22], spikes:[36,19], checkpoint:[28,57]};
const gameArea = $('display');
const folded = new Set(['shard']);
const undoStack = [], redoStack = [];
let scene, id, game, saved, muted = false, grid = false, mode = 'select', drag;
let sceneAPI = false, lastStatus, timer;
const selected = () => scene.entities.find(e => e.id === id) || scene;
const idle = () => game?.getState().status === 'idle';
function log(text, cls) {
  const node = el('div', undefined, cls);
  node.append(el('time', new Date().toLocaleTimeString('ja-JP',{hour12:false})), String(text));
  const output = $('output');
  if (output.childElementCount >= 250) output.firstChild.remove();
  output.append(node);
  output.scrollTop = output.scrollHeight;
}
function notice(text, error = false) {
  log(text, error ? 'error' : undefined);
  $('message').hidden = false;
  $('message').textContent = text;
  clearTimeout(timer);
  timer = setTimeout(() => { $('message').hidden = true; }, error ? 5200 : 2400);
}
function action(fn) {
  return (...args) => {
    try { fn(...args); } catch (error) { notice(error.message, true); }
  };
}

function validate(s) {
  if (!s || !Array.isArray(s.entities) || s.entities.length > 2000) throw Error('Invalid scene entities');
  const number = (value, low, high) => {
    if (!Number.isFinite(value) || value < low || value > high) throw Error('数値の範囲は ' + low + ' ～ ' + high + ' です。');
  };
  const name = value => {
    if (typeof value !== 'string' || !value.trim() || value.length > 80) throw Error('名前は1〜80文字にしてください。');
  };
  name(s.name);
  number(s.width,640,32000);
  number(s.height,360,360);
  s.gravity ??= 950;
  number(s.gravity,1,10000);
  const ids = new Set();
  for (const e of s.entities) {
    if (!e || !Object.hasOwn(types,e.type)) throw Error('Unknown object type');
    if (typeof e.id !== 'string' || !/^[A-Za-z_][\w-]{0,63}$/.test(e.id) ||
        ids.has(e.id) || ['scene','game','it'].includes(e.id)) throw Error('Invalid or duplicate ID');
    ids.add(e.id);
    name(e.name);
    number(e.w,1,s.width); number(e.h,1,s.height);
    number(e.x,0,s.width-e.w); number(e.y,0,s.height-e.h);
    if (e.type === 'player') {
      e.speed ??= 176; e.jump ??= 370;
      number(e.speed,1,3000); number(e.jump,1,3000);
    }
  }
  if (s.entities.filter(o=>o.type==='player').length !== 1 || s.entities.filter(o=>o.type==='goal').length !== 1) {
    throw Error('Expected exactly one player and one goal');
  }
  engine.validateBehaviors(s);
}

const snapshot = () => ({scene:structuredClone(scene),id});
function remember(before) {
  if (JSON.stringify(before.scene) === JSON.stringify(scene)) return;
  undoStack.push(before);
  if (undoStack.length > 100) undoStack.shift();
  redoStack.length = 0;
}
function modify(change) {
  const before = snapshot();
  try {
    change();
    validate(scene);
    refresh();
    remember(before);
    historyState();
  } catch (error) {
    scene = before.scene; id = before.id;
    refresh();
    throw error;
  }
}
function historyStep(from, to) {
  if (!from.length) return;
  to.push(snapshot());
  ({scene, id} = from.pop());
  refresh();
  historyState();
}
function historyState() {
  $('undo').disabled = !undoStack.length;
  $('redo').disabled = !redoStack.length;
  const dirty = JSON.stringify(scene) !== saved;
  $('save').classList.toggle('dirty', dirty);
  $('sync').textContent = dirty ? 'Unsaved changes' : sceneAPI ? 'Local server' : 'Static preview';
  document.title = (dirty ? '• ' : '') + scene.name + ' · Carol';
}
function refresh() {
  const camera = game.getState().cameraX;
  game.setScene(scene);
  game.lookAt(camera);
  $('projectName').textContent = scene.name;
  $('objectCount').textContent = scene.entities.length + ' objects';
  drawTree();
  inspect();
  focusObject(false);
}
function select(target, center = false) {
  if (!idle()) game.reset();
  openRule = -1;
  $('fields').scrollTop=0;
  id = target;
  folded.delete(selected().type);
  drawTree();
  inspect();
  focusObject(center);
}
function focusObject(center) {
  const obj = selected(), camera = game.getState().cameraX;
  if (obj !== scene && (center || obj.x+obj.w <= camera || obj.x >= camera+640)) {
    game.lookAt(obj.x + obj.w/2 - 320);
  }
  drawSelection();
}
function drawSelection() {
  const {cameraX,cameraY} = game.getState();
  const obj = selected();
  const outline = $('outline');
  outline.hidden = obj === scene || !idle();
  $('guides').hidden = !grid || !idle();
  $('guides').style.backgroundPosition = (-cameraX / 624 * 100) + '% ' + (-cameraY / 344 * 100) + '%';
  if (!outline.hidden) Object.assign(outline.style,{
    left:(obj.x-cameraX)/6.4+'%',top:(obj.y-cameraY)/3.6+'%',
    width:obj.w/6.4+'%',height:obj.h/3.6+'%'
  });
}
function row(name, kind, current, fn) {
  const button = el('button');
  button.append(icon(kind,'type-'+kind),el('span',name,'node-label'));
  button.setAttribute('aria-current',String(current));
  button.addEventListener('click',fn);
  return button;
}
function drawTree() {
  const tree = $('tree'), scroll = tree.scrollTop;
  const filter = $('filter').value.trim().toLowerCase();
  const root = row(scene.name,'scene',!id,()=>select(null));
  root.className = 'root';
  tree.replaceChildren(root);
  for (const [kind,label] of Object.entries(types)) {
    const objects = scene.entities.filter(e=>e.type===kind && [e.name,e.id,e.type].join(' ').toLowerCase().includes(filter));
    if (!objects.length) continue;
    if (objects.length > 1) {
      const expanded = !!filter || !folded.has(kind);
      const group = row(label+'s',kind,false,()=>{
        $('filter').value = '';
        if (expanded) folded.add(kind); else folded.delete(kind);
        drawTree();
      });
      group.prepend(icon(expanded ? 'down' : 'right'));
      group.append(el('span',objects.length,'count'));
      group.className = 'group';
      group.setAttribute('aria-expanded',String(expanded));
      tree.append(group);
      if (!expanded) continue;
    }
    for (const obj of objects) {
      const button = row(obj.name,kind,id===obj.id,()=>select(obj.id));
      button.className = objects.length > 1 ? 'node child' : 'node';
      button.title = obj.id;
      if (obj.enabled===false) {button.classList.add('inactive'); button.title+=' · Disabled';}
      const event=engine.behaviorEvents[kind];
      if (obj.on?.[event]) {
        button.append(icon('motion','event-badge'));
        button.title+=' · On '+event;
      }
      tree.append(button);
    }
  }
  tree.scrollTop = scroll;
}
function inputFor(obj,key,fieldName) {
  const input = el('input');
  input.type = key === 'name' ? 'text' : 'number';
  input.setAttribute('aria-label',fieldName);
  input.value = obj[key];
  input.id = 'prop-'+key;
  input.addEventListener('keydown',e=>{
    if (e.key === 'Enter' && !e.isComposing) input.blur();
    if (e.key === 'Escape') {input.value = obj[key]; input.blur();}
  });
  input.addEventListener('change',action(()=>{
    const value = input.type === 'text' ? input.value.trim() : input.valueAsNumber;
    if (obj !== selected() || value === obj[key]) return;
    modify(()=>{ obj[key] = value; });
  }));
  return input;
}
function inspect() {
  const obj = selected(), kind = obj === scene ? 'scene' : obj.type;
  const container = $('fields');
  const mutable = !!defaults[kind];
  $('duplicate').disabled = $('remove').disabled = !mutable;
  const identity = el('div',undefined,'identity');
  const label = el('label');
  label.append(inputFor(obj,'name','Name'),el('span',kind === 'scene' ? 'Scene' : types[kind] + ' · #' + obj.id));
  identity.append(icon(kind,'type-'+kind),label);
  container.replaceChildren(identity);
  function category(title,symbol,rows) {
    const block = el('div',undefined,'category');
    const heading = el('h4',title);
    heading.prepend(icon(symbol));
    block.append(heading);
    for (const [caption,keys,unit] of rows) {
      const item = el('div',undefined,'property');
      item.append(el('span',caption));
      for (const key of keys) {
        const field = el('label');
        if (keys.length === 2) field.append(el('b',key.toUpperCase(),key));
        field.append(inputFor(obj,key,keys.length>1 ? caption+' '+key.toUpperCase() : caption));
        if (unit) field.append(el('small',unit));
        item.append(field);
      }
      block.append(item);
    }
    container.append(block);
  }
  if (obj === scene) category('World','scene',[['Width',['width'],'px'],['Gravity',['gravity'],'px/s²']]);
  else category('Transform','transform',[['Position',['x','y']],['Size',['w','h']]]);
  if (kind==='player') category('Movement','motion',[['Speed',['speed'],'px/s'],['Jump',['jump'],'px/s']]);
  if (obj!==scene) container.append(behaviorPanel(obj));
}

let openRule=-1;
function behaviorPanel(obj) {
  const event=engine.behaviorEvents[obj.type], actions=obj.on?.[event]??[];
  const block=el('div',undefined,'category behaviors');
  const heading=el('h4','On '+event);
  heading.prepend(icon('motion'));
  block.append(heading);
  function control(tag,label,fn) {
    const input=el(tag);
    input.setAttribute('aria-label',label);
    input.addEventListener('change',action(()=>{
      if (obj===selected()) modify(()=>fn(input));
    }));
    if (tag==='input') input.addEventListener('keydown',e=>{
      if (e.key==='Enter') input.blur();
    });
    return input;
  }
  if (obj.type!=='player') {
    const label=el('label','Enabled');
    const check=control('input','Enabled at start',c=>{obj.enabled=c.checked;});
    check.type='checkbox';
    check.checked=obj.enabled!==false;
    label.title='初期状態の表示と当たり判定';
    label.prepend(check);
    heading.append(label);
  }
  const player=scene.entities.find(e=>e.type==='player');
  const goal=scene.entities.find(e=>e.type==='goal');
  const presets={
    burst:{burst:obj.type==='shard'?'#ffaace':'#74c5ff'},
    tone:{tone:obj.type==='goal'?880:660},
    speed:{target:player.id,speed:220},
    jump:{target:player.id,jump:460},
    enabled:obj===player ? {target:goal.id,enabled:true} : {enabled:false}
  };
  const names={burst:'Burst',tone:'Tone',speed:'Speed',jump:'Jump',enabled:'Enabled'};
  const reveal=()=>$('fields').querySelector('.rule.expanded')?.scrollIntoView({block:'nearest'});
  const add=control('select','Add action on '+event,c=>{
    if (!Object.hasOwn(presets,c.value)) return;
    obj.on={[event]:[...actions,presets[c.value]]};
    openRule=actions.length;
  });
  add.addEventListener('change',reveal);
  add.append(new Option('＋ Add action   ·   '+actions.length+'/8',''));
  add.disabled=actions.length>=8;
  for (const [key,name] of Object.entries(names)) {
    const hint=key==='speed'||key==='jump'?' · #'+player.id:'';
    add.append(new Option(name+hint,key));
  }
  block.append(add);
  actions.forEach((a,i)=>{
    const key=Object.keys(names).find(k=>Object.hasOwn(a,k));
    const card=el('div',undefined,i===openRule?'rule expanded':'rule');
    const head=el('div',undefined,'rule-head');
    const toggle=el('button'), remove=el('button');
    toggle.setAttribute('aria-expanded',String(i===openRule));
    const value=key==='enabled' ? (a.enabled?'On':'Off') : a[key]+(key==='tone'?' Hz':'');
    const title=names[key]+' '+value;
    const summary=el('span',title);
    if (key==='burst') summary.style.borderLeftColor=a.burst;
    if (a.target && a.target!==obj.id) summary.append(el('code','→ #'+a.target));
    toggle.append(icon(i===openRule?'down':'right'),summary);
    if (a.minScore) toggle.append(el('small','≥ '+a.minScore));
    toggle.title=title+' · #'+(a.target??obj.id);
    toggle.addEventListener('click',()=>{openRule=i===openRule?-1:i;inspect();reveal();});
    remove.title='Remove action '+(i+1);
    remove.setAttribute('aria-label',remove.title);
    remove.append(icon('close'));
    remove.addEventListener('click',action(()=>modify(()=>{
      actions.splice(i,1);
      if (!actions.length) delete obj.on;
      openRule=-1;
    })));
    head.append(toggle,remove);
    card.append(head);
    block.append(card);
    if (i!==openRule) return;
    function field(name,input) {
      const row=el('label',name);
      row.append(input); card.append(row);
    }
    if (key==='enabled') {
      const input=control('select','Enabled value',c=>{a.enabled=c.value==='true';});
      input.append(new Option('On','true'),new Option('Off','false'));
      input.value=String(a.enabled);
      field('Value',input);
    } else {
      const input=control('input',names[key]+' value',c=>{a[key]=key==='burst'?c.value:c.valueAsNumber;});
      input.type=key==='burst'?'color':'number';
      input.value=a[key];
      field(key==='tone'?'Hz':key==='burst'?'Color':'px/s',input);
    }
    if (key==='burst' || key==='enabled') {
      const target=control('select','Action target',c=>{
        if (c.value===obj.id) delete a.target;
        else a.target=c.value;
      });
      for (const e of scene.entities) {
        if (key==='enabled' && e===player) continue;
        target.append(new Option('#'+e.id+(e===obj?' (self)':''),e.id));
      }
      target.value=a.target??obj.id;
      field('Target',target);
    } else if (key!=='tone') field('Target',el('code','#'+player.id));
    const threshold=control('input','Minimum score',c=>{
      if (!c.value && !c.validity.badInput) delete a.minScore;
      else a.minScore=c.valueAsNumber;
    });
    threshold.type='number'; threshold.min=0; threshold.max=2000;
    threshold.placeholder='0'; threshold.value=a.minScore??'';
    field('Score ≥',threshold);
  });
  return block;
}

function createObject(kind,copy) {
  const [w,h] = defaults[kind];
  let count = 1;
  while (scene.entities.some(e => e.id === kind+count)) count++;
  const obj = copy ? {...structuredClone(copy), name:copy.name.slice(0,74)+' copy', x:Math.min(scene.width-copy.w,copy.x+16)} :
    {type:kind,name:types[kind]+' '+count,x:Math.round(game.getState().cameraX+320-w/2),y:180,w,h};
  obj.id = kind+count;
  folded.delete(kind);
  $('filter').value = '';
  modify(()=>{scene.entities.push(obj);id=obj.id;});
}
function removeObject() {
  if (defaults[selected().type]) modify(()=>{ scene.entities=scene.entities.filter(e=>e.id!==id);id=null; });
}
for (const type of Object.keys(defaults)) {
  $('addMenu').append(row(types[type],type,false,action(()=>createObject(type))));
}

function setMode(next) {
  mode = next;
  if (idle()) gameArea.dataset.mode = mode;
  for (const key of ['select','hand']) $(key).setAttribute('aria-pressed',String(key===mode));
}
on('select',()=>setMode('select'));
on('hand',()=>setMode('hand'));
on('grid',()=>{
  grid=!grid;
  $('grid').setAttribute('aria-pressed',String(grid));
  drawSelection();
});
function offset(e) {
  const bounds=gameArea.getBoundingClientRect();
  return {x:640*(e.clientX-bounds.left)/bounds.width, y:360*(e.clientY-bounds.top)/bounds.height};
}
gameArea.addEventListener('pointerdown',e=>{
  if (!idle() || drag || e.button!==0) return;
  const {x,y}=offset(e);
  const {cameraX,cameraY}=game.getState();
  const pan=mode==='hand';
  if (!pan) {
    const obj = scene.entities.filter(o=>x+cameraX>=o.x && x+cameraX<=o.x+o.w &&
      y+cameraY>=o.y && y+cameraY<=o.y+o.h).sort((a,b)=>a.w*a.h-b.w*b.h)[0];
    select(obj?.id);
    if (!obj) return;
  }
  drag={pan, pointer:e.pointerId,x,y,cameraX,orig:{...selected()},before:snapshot()};
  gameArea.classList.add('dragging');
  gameArea.setPointerCapture(e.pointerId);
});
gameArea.addEventListener('pointermove',e=>{
  if (!drag || e.pointerId!==drag.pointer) return;
  const {x,y}=offset(e);
  if (!drag.pan) {
    const obj=selected(), step=grid ? 16 : 1;
    obj.x=engine.clamp(Math.round((drag.orig.x+x-drag.x)/step)*step,0,scene.width-obj.w);
    obj.y=engine.clamp(Math.round((drag.orig.y+y-drag.y)/step)*step,0,scene.height-obj.h);
    $('prop-x').value=obj.x; $('prop-y').value=obj.y;
    game.setScene(scene);
  }
  game.lookAt(drag.cameraX+(drag.pan ? drag.x-x : 0));
  drawSelection();
});
gameArea.addEventListener('lostpointercapture',()=>{
  if (!drag) return;
  if (!drag.pan) {remember(drag.before);historyState();}
  drag=null;
  gameArea.classList.remove('dragging');
});
function updateTransport(state) {
  if (state.status===lastStatus) return;
  lastStatus=state.status;
  $('play').disabled=state.status==='playing';
  $('pause').disabled=state.status!=='playing';
  $('stop').disabled=state.status==='idle';
  $('status').textContent=state.status==='idle' ? 'Editing' : state.status;
  gameArea.dataset.mode=state.status==='idle' ? mode : 'play';
  for (const key of ['select','hand','grid']) $(key).disabled=state.status!=='idle';
  if (game) drawSelection();
  log('Game · '+state.status);
}
on('play',()=>{ game.play(); $('preview').focus({preventScroll:true}); });
on('pause',()=>game.pause());
on('stop',()=>{game.reset();focusObject(false);});
on('sound',()=>{muted=!muted;game.setMuted(muted);$('sound').replaceChildren(icon(muted?'mute':'sound'));});
on('maximize',()=>{
  const big=document.body.classList.toggle('maximized');
  $('maximize').replaceChildren(icon(big?'minimize':'maximize'));
});
on('undo',()=>historyStep(undoStack,redoStack));
on('redo',()=>historyStep(redoStack,undoStack));
on('remove',action(removeObject));
on('duplicate',action(()=>createObject(selected().type,selected())));
on('settings',()=>select(null));
on('collapse',()=>{
  const expand=folded.has('platform') && folded.has('shard');
  folded.clear();
  if (!expand) for(const key of Object.keys(types)) folded.add(key);
  $('filter').value = '';
  drawTree();
});
$('filter').addEventListener('input',drawTree);

function closeMenu() {
  for (const name of ['menuToggle','add']) {
    $(name).setAttribute('aria-expanded','false');
    $($(name).getAttribute('aria-controls')).hidden=true;
  }
}
document.addEventListener('click',e=>{
  const button=e.target.closest('#menuToggle,#add');
  const expand=button?.getAttribute('aria-expanded')==='false';
  closeMenu();
  if (expand) {
    button.setAttribute('aria-expanded','true');
    $(button.getAttribute('aria-controls')).hidden=false;
  }
});
function guide(anchor) {
  game?.pause();
  $('guide').showModal();
  if (anchor) $(anchor).scrollIntoView({block:'start'}); else $('guide').scrollTop=0;
}
on('help',()=>guide());
on('examples',()=>guide('guideWork'));
on('pipelineHelp',()=>guide('guidePipeline'));
on('closeGuide',()=>$('guide').close());

function tab(which) {
  for (const button of document.querySelectorAll('#browser nav button')) {
    const active=button.getAttribute('aria-controls')===which;
    button.setAttribute('aria-pressed',String(active));
    $(button.getAttribute('aria-controls')).hidden=!active;
  }
  $('sourceLabel').hidden=which!=='system';
  if (which==='workspace') $('input').focus();
  if (which==='transcript') $('output').scrollTop=$('output').scrollHeight;
}
for (const button of document.querySelectorAll('#browser nav button')) {
  button.onclick=()=>tab(button.getAttribute('aria-controls'));
}
on('clear',()=>$('output').replaceChildren());

function showCode(method) {
  const source=Function.prototype.toString.call(method);
  $('source').replaceChildren();
  const token=/([/][/].*|['"][^'"]*['"]|\b(?:if|else|while|for|return|const|let|new|this|function|of|true|false|null|class|throw)\b|\b\d+(?:\.\d+)?\b|\b\w+(?=\())/g;
  source.split('\n').forEach((line,i)=>{
    const out=el('span');
    const parts=(i>0 ? line.replace(/^  /,'') : line).split(token);
    parts.forEach((part,n)=>{
      if (n%2===0) out.append(part);
      else out.append(el('span',part,part.startsWith('//')?'comment':/^['"]/.test(part)?'str':
        /^\d/.test(part)?'number':parts[n+1]?.startsWith('(')?'fn':'word'));
    });
    $('source').append(out);
  });
  $('code').scrollTo(0,0);
}
function browse() {
  const modules = {}, helpers = {};
  for (const [key,entry] of Object.entries(engine)) {
    if (typeof entry !== 'function') continue;
    if (entry.toString().startsWith('class ')) {
      const methods = {};
      for (const name of Object.getOwnPropertyNames(entry.prototype)) {
        if (name !== 'constructor' && typeof entry.prototype[name] === 'function') methods[name]=entry.prototype[name];
      }
      modules[key]=methods;
    } else helpers[key]=entry;
  }
  modules.Functions=helpers;
  function list(container,names,start,symbol,fn) {
    container.replaceChildren();
    for (const name of names) {
      const button = row(name,symbol,false,()=>{
        for (const b of container.children) b.setAttribute('aria-current',String(b===button));
        fn(name);
      });
      container.append(button);
    }
    container.children[Math.max(0,names.indexOf(start))]?.click();
  }
  list($('classes'),Object.keys(modules),'GameLoop','cube',cls=>{
    const methods=modules[cls];
    list($('methods'),Object.keys(methods),'tick','method',method=>showCode(methods[method]));
  });
}

function doIt(source) {
  const parts=source.trim().replace(/\.$/,'').split(/\s+/);
  if (!parts[0]) return;
  const [who,what,value,y,dy]=parts;
  const target=who==='game'? game : who==='scene' ? scene : who==='it' ? selected() : scene.entities.find(e=>e.id===who);
  if (!target) throw Error('Unknown object: '+who);
  log('› '+source);
  if (what==='inspect' && parts.length===2) {
    log(JSON.stringify(target===game ? game.getState() : target,null,1));
    return;
  }
  if (target===game && ['play','pause','reset'].includes(what) && parts.length===2) {
    game[what](); return;
  }
  if (target!==game) {
    const property=what?.replace(/:$/,'');
    const editable=target===scene ? ['width','gravity'] : ['x','y','w','h',...(target.type==='player'?['jump','speed']:[])];
    if (parts.length===3 && what.endsWith(':') && editable.includes(property)) {
      modify(()=>{id=target.id;target[property]=Number(value);});
      log(target[property]); return;
    }
    if (target!==scene && parts.length===5 && what==='moveBy:' && y==='y:') {
      modify(()=>{id=target.id;target.x+=Number(value);target.y+=Number(dy);});
      log('x='+target.x+' y='+target.y); return;
    }
  }
  throw Error('Unknown message: '+source);
}
on('execute',()=>{
  const field=$('input'), {value,selectionStart:a,selectionEnd:b}=field;
  const source=a===b ? value.slice(value.lastIndexOf('\n',a-1)+1).split('\n')[0] : value.slice(a,b);
  try {source.split('\n').forEach(doIt);} catch(e) {notice(e.message,true);}
  tab('transcript');
});

let etag;
function download() {
  const url=URL.createObjectURL(new Blob([JSON.stringify(scene,null,2)+'\n'],{type:'application/json'}));
  const link=el('a');
  link.href=url;
  link.download='scene.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  notice('scene.json を書き出しました。');
}
on('download',download);
on('importScene',()=>$('file').click());
$('file').onchange=async e=>{
  const file=e.target.files[0];
  if (!file) return;
  try {
    if(file.size>2097152) throw Error('ファイルサイズが 2 MiB を超えています。');
    const parsed=JSON.parse(await file.text());
    validate(parsed);
    modify(()=>{scene=parsed;id=scene.entities.find(e=>e.type==='player').id;});
    $('filter').value=''; drawTree();
    focusObject(true);
    notice('Imported '+file.name);
  } catch(error) { notice(error.message,true); }
  finally {e.target.value='';}
};
// A property edit sends just the affected IDs. Structural edits and imports
// can change the world or the entity list, so retain full-document saves.
function sceneChanges(before,after) {
  const {entities:old,...a}=before, {entities:current,...b}=after;
  if (JSON.stringify(a)!==JSON.stringify(b) || old.length!==current.length) return null;
  const patch=[];
  const allowed=new Set(['name','x','y','w','h','on','enabled','speed','jump']);
  for (let i=0;i<old.length;++i) {
    const prev=old[i], entity=current[i], change={id:entity.id};
    if (prev.id!==entity.id || Object.keys(prev).some(k=>!Object.hasOwn(entity,k))) return null;
    for (const [key,value] of Object.entries(entity)) {
      if (JSON.stringify(prev[key])===JSON.stringify(value)) continue;
      if (!allowed.has(key)) return null;
      change[key]=value;
    }
    if (Object.keys(change).length>1) patch.push(change);
  }
  return patch;
}
on('save',async()=>{
  if (!sceneAPI) { download(); return; }
  $('save').disabled=true;
  const body=JSON.stringify(scene);
  try {
    const headers={'Content-Type':'application/json'};
    if (etag) headers['If-Match']=etag;
    const patch=etag && saved ? sceneChanges(JSON.parse(saved),scene) : null;
    const response=await fetch('./api/scene',{
      method:patch?'PATCH':'PUT',headers,body:patch?JSON.stringify(patch):body
    });
    if (response.status===412) throw Error('別の変更があります。編集内容を Export し、再読み込みしてください。');
    const result=await response.json();
    if (!response.ok || !result.ok) throw Error(result.error || 'Save failed');
    saved=body;
    etag=response.headers?.get?.('ETag');
    historyState();
    notice(patch?.length?'Saved · '+patch.map(e=>'#'+e.id).slice(0,3).join(', ')+(patch.length>3?' …':''):'Saved scene.json');
  } catch(error) { notice(error.message,true); }
  finally {$('save').disabled=false;}
});

const candidates=['ChatGPT','Claude','Gemini'];
const modes={unassigned:'未割り当て',review:'独立レビュー',followup:'追加レビュー',revise:'修正',legacy:'旧版',edit:'編集'};
const phaseNotes={
  idle:'最初の担当は自由に選べます。',
  unassigned:'次の担当を選び、ai assign で作業内容を指定してください。',
  planning:'計画担当が分担案を作る段階です。手動の場合は ai prompt で指示を確認してください。',
  proposed:'分担案が届きました。./carol ai proposal で確認してください。',
  waiting:'履歴の要請があります。./carol ai request で確認してください。',
  failed:'./carol ai status で作業場所を確認し、エラーを解消してから再開してください。'
};

function assignmentExample(slug,mode,role) {
  const text="./carol ai assign "+slug+" "+mode+" '"+role+"'";
  const row=el('div',undefined,'assignment-example');
  const copy=el('button');
  copy.title=modes[mode]+'の指名例をコピー';
  copy.setAttribute('aria-label',copy.title);
  copy.append(icon('copy'));
  copy.addEventListener('click',async()=>{
    try {
      await navigator.clipboard.writeText(text);
      copy.textContent='コピー済み';
    } catch {
      copy.textContent='手動でコピー';
    }
  });
  row.append(el('code',text),copy);
  return row;
}

async function pipeline(requested=false) {
  let steps=candidates.map(provider=>({provider,mode:'unassigned'}));
  let info='ローカルの進行状況を取得できません。候補とコマンド例を表示しています。';
  let phase,lead;
  try {
    const result=await fetch('./api/pipeline',{cache:'no-store'});
    if (!result.ok) throw Error('No local pipeline');
    const state=await result.json();
    steps=[...state.steps,...(state.alternatives||[])];
    if (!steps.length || steps.some(s=>typeof s.provider!=='string' || !/^[a-z][a-z0-9-]{0,31}$/i.test(s.provider)))
      throw Error('Invalid pipeline');
    sceneAPI=true;
    phase=state.phase;
    lead=state.lead;
    info=[phase,state.branch,state.localOnly?'ローカル接続限定':'',state.stages?state.stages+' 工程':'',phaseNotes[phase]].filter(Boolean).join('　');
    if (state.legacy) info+='　旧版で開始したジョブです。';
    if (requested) notice('Pipeline updated');
  } catch {
    if (requested) notice(info);
  }
  $('pipelineNote').textContent=info;
  $('roleNotes').replaceChildren();
  $('steps').replaceChildren();
  $('steps').title=info;
  for (const step of steps) {
    const slug=step.provider.toLowerCase();
    const mode=modes[step.mode] || modes.unassigned;
    const unassigned=mode===modes.unassigned;
    const planning=lead===slug && (phase==='planning' || phase==='proposed');
    const status=planning?phase:unassigned?'candidate':step.status;
    const readOnly=step.mode==='review' || step.mode==='followup';
    const http=step.driver && step.driver!=='cli';
    const paths=http ? (step.scope?.length && !step.scope.some(x=>x==='web/' || x==='web/scene.json')
      ? 'シーン変更は範囲外' : 'web/scene.json') : step.scope?.length?step.scope.join('　'):'web/　extensions/';
    const scope=readOnly?'ゲームは読み取り専用':(unassigned?'編集を任せる場合の範囲　':'編集範囲　')+paths;
    const note=el('section');
    note.id='scope-'+slug;
    note.append(el('h4',step.provider+' · '+(planning?'分担案の作成':mode)));
    if (http) note.append(el('p',step.driver+' · シーンと指示だけを送信します。コードの実行はできません。'));
    if (step.role && !unassigned) note.append(el('p',step.role));
    note.append(el('p',scope));
    if (unassigned) note.append(el('p','指名待ちのときに、どちらか一方を選び、依頼文を変更して使います。'),
      assignmentExample(slug,'edit',http?'ランタンでジャンプ力を上げる':'月明かりを調整する'),
      assignmentExample(slug,'review','足場を検証する'));
    $('roleNotes').append(note);
    const item=el('button',undefined,'step');
    item.setAttribute('aria-haspopup','dialog');
    item.addEventListener('click',()=>guide(note.id));
    const badge=el('span',undefined,'badge');
    badge.append(icon(http?'monitor':slug));
    const description=el('span',undefined,'assignment');
    const summary=planning?'分担案の作成':unassigned?(http?step.driver+' · ':'')+mode:mode+(step.role?' · '+step.role:'');
    description.append(el('strong',step.provider),el('small',summary));
    item.title=step.provider+' · '+summary+' · '+scope;
    const label=({candidate:'指名例',planning:'計画中',proposed:'承認待ち'})[status] || status;
    item.append(badge,description,el('em',label,status));
    $('steps').append(item);
  }
  if (scene) historyState();
}
on('refresh',()=>pipeline(true));

document.addEventListener('keydown',e=>{
  if (!game || e.isComposing || drag || $('guide').open) return;
  const cmd=e.ctrlKey||e.metaKey, key=e.key.toLowerCase();
  if (cmd && key==='s') {
    e.preventDefault();
    if (e.target.matches('input')) e.target.blur();
    $('save').click(); return;
  }
  if (e.target===$('input') && cmd && key==='enter') { e.preventDefault();$('execute').click();return; }
  if (e.target.closest('input,textarea,select')) return;
  if (cmd) {
    if (!['z','y','d'].includes(key)) return;
    e.preventDefault();
    $(key==='d' ? 'duplicate' : key==='y' || e.shiftKey ? 'redo' : 'undo').click();
  } else if (key==='escape') {
    closeMenu();
    if (!idle()) $('stop').click();
    else if (document.body.classList.contains('maximized')) $('maximize').click();
  } else if (key==='f5') {e.preventDefault();$(lastStatus==='playing'?'pause':'play').click();}
  else if (key==='?') guide();
  else if (idle()) {
    if (key==='f') focusObject(true);
    if (key==='delete') $('remove').click();
    if (['v','h','g'].includes(key)) $(({v:'select',h:'hand',g:'grid'})[key]).click();
  }
});

async function start() {
  browse();
  pipeline();
  const response=await fetch('./scene.json',{cache:'no-store'});
  if (!response.ok) throw Error('Cannot open scene.json');
  etag=response.headers?.get?.('ETag');
  scene=await response.json();
  validate(scene);
  saved=JSON.stringify(scene);
  id=scene.entities.find(e=>e.type==='player').id;
  game=createGame($('preview'),scene,{onState:updateTransport,onError:err=>notice(String(err),true)});
  refresh();historyState();
}
start().catch(error=>{
  notice(error.message,true);
  clearTimeout(timer);
  $('status').textContent='Load error';
  for(const button of document.querySelectorAll('button:not(#help,#closeGuide)')) button.disabled=true;
});
