// Ember Vale • a small platformer built from Carol's Canvas primitives.
import { GameLoop, Input, Camera, Particles, Sound, Sprite, clamp, overlaps, moveBody, validateBehaviors } from './engine.js';
import { loadExtensions } from './extensions.js';

const W = 640, H = 360;
function random(seed) {
  return () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
}
function layer(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d'));
  return canvas;
}
function box(ctx, color, x, y, w, h) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}
function glow(ctx, x, y, r, light) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, light);
  g.addColorStop(1, light.slice(0,7)+'00');
  box(ctx, g, x-r, y-r, r*2, r*2);
}
function ramp(ctx, y, end, ...colors) {
  const g = ctx.createLinearGradient(0,y,0,end);
  colors.forEach((c,i) => g.addColorStop(i/(colors.length-1), c));
  return g;
}
function spark(ctx,x,y,r,c) {
  box(ctx,c,x-r,y,r*2+1,1);
  box(ctx,c,x,y-r,1,r*2+1);
  box(ctx,c,x-1,y-1,3,3);
}

// Draw the matching silhouette and sunlit tips with a seeded branching pattern.
function fir(ctx, x, y, height, shadow, light, rnd) {
  const scale = height/100;
  box(ctx, shadow, x-1.5*scale, y-height, 3*scale, height);
  for (let i=0; i<16; i++) {
    const branch = (4+i*0.86)*scale*(0.8+rnd()*0.5);
    const base = y-height+height*(0.028 + i*0.052);
    for (let k=0;k<branch;k+=1.5) {
      const tip = base+k*0.74 + rnd()*scale*1.8;
      const size = 2+(branch-k)*(0.65+rnd()*0.6);
      box(ctx,shadow,x-k-1,tip,2,size);
      box(ctx,shadow,x+k-1,tip,2,size);
      if (rnd()>0.58) box(ctx,light,x+k-1,tip,2,scale*1.6+1);
    }
  }
}

function sunset(ctx) {
  const rnd = random(31);
  box(ctx,ramp(ctx,0,228,'#252052','#593e87','#a35c9e','#f38092','#ffac79','#ffe894'),0,0,W,H);
  for (let i=0;i<190;i++) {
    const x=rnd()*W, y=rnd()*130;
    if(i%20===0) spark(ctx,x,y,2,'#ffedde');
    else box(ctx,'#fff5d995',x,y,rnd()<0.14?2:1,1);
  }
  const sx=392, sy=109;
  glow(ctx,sx,sy,171,'#ffb255d9');
  glow(ctx,sx,sy,97,'#ff9c5b');
  const sun = ramp(ctx,62,152,'#fffad3','#ffe593','#ffac66');
  for (let dy=-45;dy<=45;dy+=2) {
    const r = Math.round(Math.sqrt(45*45-dy*dy)/2)*2;
    box(ctx,sun,sx-r,sy+dy,r*2,2);
  }
  // Small horizontal pixel clouds. Their lit undersides follow the horizon.
  for (const [x,y,w,h] of [[27,47,155,14],[155,90,120,10],[51,114,92,7],
    [566,66,140,12],[474,104,83,6],[310,127,96,8],[406,141,127,5],[625,120,72,6]]) {
    for(let i=0;i<19;i++) {
      const u = rnd()*2-1;
      const t = Math.round((1-u*u)*rnd()*h/2)*2;
      const start = x+w*u*0.54;
      const len = w*(0.12+rnd()*0.24);
      for(let j=0;j<t+2;j+=2) {
        const w=Math.round(len*(1-j/(t+3))/2);
        box(ctx,'#f18c9b66',start+len/2-w,y-j,w*2,2);
      }
      box(ctx,'#ffbb9799',start-8,y+2,len+5,1);
    }
    box(ctx,'#ffe3aba0',x-w/2,y+6,w*0.36,1);
  }
  for (let i=0;i<65;i++) {
    const x=rnd()*W, y=128+rnd()*86;
    box(ctx,'#fff3bc7d',x,y,rnd()*28+4,1);
  }
}

function ridge(ctx,width,points,shade,lit,haze) {
  let k=1;
  const rnd = random(1);
  const gradient = ramp(ctx,100,258,shade,haze);
  for (let x=0; x<width; x+=2) {
    if (k<points.length-1 && x>points[k][0]) k++;
    const [ax,ay]=points[k-1], [bx,by]=points[k];
    const y = Math.round((ay+(by-ay)*(x-ax)/(bx-ax) + Math.sin(x*0.18)*2.1
      + Math.sin(x*0.068)*3.5 + rnd()*3)/2)*2;
    box(ctx,gradient,x,y,2,H-y);
    if ((by>ay)===(x<390)) {
      const d = Math.abs(Math.sin(x*0.041)+Math.cos(x*0.122))*9;
      box(ctx,lit,x,y,2,2+Math.round(d/2)*2);
      if(rnd()<0.7) box(ctx,lit,x,y+d+5+rnd()*4,2,rnd()*4);
    }
  }
}

function landscape() {
  const sky = layer(W,H,sunset);
  const horizon = layer(W*2,H,ctx => {
    ridge(ctx,W*2,[[0,150],[95,128],[165,164],[255,113],[276,137],[300,129],
      [384,187],[458,153],[512,123],[596,159],[665,128],[720,125],[1280,140]],
      '#b25788','#ffd0a584','#ffb38b');
    ridge(ctx,W*2,[[0,162],[60,141],[88,163],[167,93],[228,155],[258,144],[355,205],
      [402,196],[440,205],[500,168],[528,172],[600,115],[639,148],[690,108],[800,197],[1280,165]],
      '#633d85','#f194a17d','#ed8794');
    box(ctx,ramp(ctx,229,343,'#ffc788','#95669c','#454581'),0,229,W*2,131);
    const rnd=random(6);
    for (let i=0;i<1000;i++) {
      const x=rnd()*W*2, y=230+rnd()*119;
      box(ctx,Math.abs(x-394)<rnd()*102 ? '#ffe8a6ba':'#f996a890',x,y,rnd()*33,1+rnd());
    }
  });
  const treeline = layer(W*2,H,ctx => {
    const rnd = random(23);
    for (let i=0;i<2;i++) {
      const color = i ? '#342c66':'#653f81';
      const yAt = x => 195+i*30 + 18*Math.sin(x/36) + 68*Math.exp(-((x-370)**2)/14800);
      for(let x=0;x<W*2;x+=2) {
        const y=yAt(x);
        box(ctx,color,x,y,2,H-y);
        if(rnd()<0.31) fir(ctx,x,y+8,24+rnd()*50,color,color,rnd);
      }
      if(!i) box(ctx,ramp(ctx,148,242,'#ed799000','#ef849b94'),0,148,W*2,140);
    }
    box(ctx,ramp(ctx,178,298,'#9a6da000','#9156978e'),0,178,W*2,182);
  });
  const wood = layer(W*2,H,ctx => {
    const rnd=random(5);
    for(let x=0;x<W*2;x+=12) {
      const y=282+42*Math.sin((x-135)/105);
      fir(ctx,x,y+54,53+rnd()*83,'#292555','#41356d',rnd);
      box(ctx,'#292555',x-7,y+36,20,100);
    }
    for(const [x,y,h] of [[-9,320,352],[39,308,234],[74,298,133],[140,304,129],
      [163,300,98],[600,312,203],[641,346,328],[706,306,180],[949,305,228],[1070,290,196]]) {
      fir(ctx,x,y,h,'#171939','#302455',rnd);
    }
  });
  return (ctx,x) => {
    const offset = speed => -Math.round(W-Math.abs((x*speed)%(2*W)-W));
    ctx.drawImage(sky,0,0);
    ctx.drawImage(horizon,offset(0.07),0);
    ctx.drawImage(treeline,offset(0.21),0);
    ctx.drawImage(wood,offset(0.54),0);
  };
}

function ground(ctx, p) {
  const {x,y,w,h} = p;
  const rnd = random(31+p.w);
  box(ctx,ramp(ctx,y,y+52,'#55315e','#201934','#12142d'),x,y,w,h);
  for(let i=0;i<w;i+=7) {
    const d = Math.floor(rnd()*15);
    box(ctx, '#352443', x+i, y+8, 7, Math.min(h-9,4+d));
    box(ctx, '#6d345b', x+i, y+3, 7, Math.min(h-4,d));
    if(rnd()>.52) box(ctx,'#ad4765',x+i,y+7,3,5);
    if (h<56) {
      box(ctx,'#19162d',x+i,y+h-3,7,d);
      if(rnd()>0.63) {
        const len=10+rnd()*25;
        box(ctx,'#18172d',x+i,y+h-1,2,len);
        for(let j=3;j<len;j+=6) box(ctx,'#342649',x+i+(rnd()<.5?-2:0),y+h+j,4,3);
      }
    }
  }
  for(let i=0;i<w*h/190;i++) {
    const px=x+rnd()*(w-11), py=y+17+rnd()*(h-23);
    box(ctx,'#312042',px,py,4+rnd()*7,2);
    box(ctx,'#20182e',px+3,py+2,5,3);
  }
  box(ctx,'#ae4056',x-2,y,w+4,6);
  box(ctx,'#fa8b61',x-3,y-2,w+6,5);
  box(ctx,'#ffe28a',x-3,y-2,w+6,2);
  for (let i=0; i<w; i+=2) {
    const d=Math.floor(rnd()*6);
    box(ctx, rnd()<.5?'#ffac66':'#ff745d', x+i,y-d,2,d+1);
    if (d>3) box(ctx,'#fff09a',x+i+1,y-1-d,2,2);
    if (rnd()>0.92) {
      const n=5+rnd()*9;
      box(ctx,'#e76069',x+i,y-n,2,n);
      box(ctx,'#ffac66',x+i-2,y-n+3,3,2);
      box(ctx,'#ffdd86',x+i,y-n-2,3,3);
    }
  }
}

function foxSprite() {
  const pixels=[
    '.............w......w.',
    '.............ww....ww.',
    '............owpw..wpwo',
    '............owppwwppwo',
    '.w..........owwwwwwwwo',
    '.wwww......owwwwwwwww.',
    '.wwwww.....owwwwwwoww.',
    '.wwwooow...owwwwwwowww',
    '..wooooow..oowwwwwwwwk',
    '..wooooowrrrroowwwww..',
    '...ooooorwpwwrrrrrrr..',
    '....rroowwwwwwwwwwb...',
    '.......owwwwwwwwwb....',
    '........obbbbbbbb.....',
    '........ww.....ww.....',
    '........www....www....'
  ];
  const colors={w:'#fffbe9', b:'#dfcff3',k:'#17152c',o:'#302046', p:'#f49f95',r:'#ff5446'};
  return new Sprite(layer(22,16,ctx => {
    pixels.forEach((row,y)=>Array.from(row).forEach((c,x)=>{
      if(colors[c]) box(ctx,colors[c],x,y,1,1);
    }));
  }));
}

function jewel(ctx, e, time) {
  const x = e.x + e.w/2;
  const y = Math.round(e.y + e.h/2 + Math.sin(3*time+e.x*.03)*3);
  glow(ctx,x,y,29,'#ffc844c9');
  ctx.save();
  ctx.translate(Math.round(x),y);
  ctx.scale(e.w/14,e.h/22);
  for(let i=-10;i<=10;i+=2) {
    const w=8-Math.floor(Math.abs(i)*0.6);
    box(ctx,'#b04735',-w-1,i-1,2*w+2,4);
  }
  for(let i=-10;i<=10;i+=2) {
    const w=8-Math.floor(Math.abs(i)*0.6);
    box(ctx,'#fff5aa',-w,i,2*w,2);
    box(ctx,i<0?'#ffe767':'#ffbd33',-w+1,i,w-1,2);
    box(ctx,i<0?'#ffd347':'#ff9627',0,i,w-1,2);
  }
  box(ctx,'#fffbed',-3,-5,3,9);
  ctx.restore();
  spark(ctx,x+8,y-10,2,'#fff8bc');
}

function lantern(ctx, e, lit) {
  ctx.save();
  ctx.translate(e.x,e.y);
  ctx.scale(e.w/28,e.h/57);
  box(ctx,'#201835',11,10,6,47);
  box(ctx,'#c67868',11,14,1,39);
  box(ctx,'#18132d',5,51,18,6);
  glow(ctx,14,16,44,lit?'#8effdf':'#ff8741ba');
  box(ctx,'#2b1832',11,0,6,8);
  for(let i=0;i<5;i++) box(ctx,'#2b1832',10-i*2,3+i*2,8+i*4,2);
  box(ctx,'#2b1832',5,12,18,18);
  box(ctx,lit?'#61d6c5':'#ff9239',7,13,14,14);
  box(ctx,lit?'#c2ffec':'#fff49f',10,15,8,10);
  box(ctx,'#301837',2,11,24,2);
  box(ctx,'#301837',3,27,22,3);
  ctx.restore();
}

function arch(ctx, e, time) {
  const {x,y,w,h}=e;
  glow(ctx,x+w/2,y+h/2,72,'#ffe397b0');
  for (let i=0; i<5; i++) {
    const inset=(4-i)*w/12;
    box(ctx,'#302245',x+inset,y+i*h/14,w-inset*2,h-i*h/14);
    box(ctx,'#ffb355',x+inset+4,y+i*h/14+4,w-inset*2-8,h-i*h/14-4);
    box(ctx,'#fffac1',x+inset+6,y+i*h/14+6,w-inset*2-12,h-i*h/14-6);
  }
  for (let i=0;i<14;i++) {
    spark(ctx,x+w*(0.2+0.6*Math.abs(Math.sin(i*3.7))),y+h*(1-(time*0.5+i*.352)%0.7),2,'#ffbc4a');
  }
}

function hud(ctx, state, input) {
  ctx.save();
  ctx.fillStyle='#181a36cc';
  ctx.fillRect(14,14,82,28);
  jewel(ctx,{x:25,y:20,w:10,h:16},0);
  ctx.font='bold 14px monospace';
  ctx.textAlign='center';
  ctx.fillStyle='#fff7dc';
  ctx.fillText(state.score+' / '+state.total,63,33);
  if (state.status==='won') {
    box(ctx,'#191636cd',0,0,W,H);
    ctx.font='bold 26px monospace';
    ctx.fillStyle='#ffe0a1';
    ctx.fillText('VALE CROSSED',320,147);
    ctx.font='bold 16px monospace';
    ctx.fillStyle='#fff4e9';
    ctx.fillText(state.score+' / '+state.total+' EMBERS    '+state.time.toFixed(1)+'s',320,181);
    ctx.font='14px monospace';
    ctx.fillText('Tap or press R to play again',320,219);
  } else if (matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0) {
    for(const [x,action,icon] of [[48,'left','◀'],[128,'right','▶'],[592,'jump','▲']]) {
      ctx.fillStyle=input.held(action) ? '#ffb45cce' : '#100d30a8';
      ctx.beginPath();
      ctx.arc(x,310,30,0,Math.PI*2);
      ctx.fill();
      ctx.lineWidth=2;
      ctx.strokeStyle='#ffffff99';
      ctx.stroke();
      ctx.font='bold 22px sans-serif';
      ctx.fillStyle='white';
      ctx.fillText(icon,x,318);
    }
  }
  ctx.restore();
}

let background;
let mote;
const fireflies = (() => {
  const rnd = random(34);
  return Array.from({length:79},()=>[rnd()*W,136+rnd()*H*.6,rnd()*6.28]);
})();

export function createGame(canvas, scene, options = {}) {
  validateBehaviors(scene);
  canvas.width=W;
  canvas.height=H;
  const ctx=canvas.getContext('2d');
  ctx.imageSmoothingEnabled=false;
  background ??= landscape();
  mote ??= layer(14,14,c=>glow(c,7,7,7,'#ffbc6766'));
  const fox=foxSprite();
  const camera=new Camera(W,H);
  const input=new Input(canvas);
  const sound=new Sound();
  const particles=new Particles();
  const loop=new GameLoop(update,render);
  let entities, targets, platforms, player, spawn, checkpoint, score, total, time, deaths;
  const cliffs=new Map();
  let facing, grace, buffered, status, collected, speed, jump;
  let extensions=[], loaded=false, destroyed=false, extensionError=null;
  const fail = err => {
    extensionError=String(err);
    console.error('[Carol] Extension failure', err);
    options.onError?.(err);
  };
  const ready=loadExtensions().then(hooks => { extensions=hooks; }).catch(fail)
    .then(()=>{ loaded=true; if(!options.manual && !destroyed && status==='playing') loop.start(); });

  function getState() {
    return {score,total,status,time,deaths,cameraX:Math.round(camera.x),
      cameraY:Math.round(camera.y),player:{...player},checkpoint,extensionError};
  }

  function reset() {
    loop.stop();
    input.clear();
    input.enabled=false;
    status='idle';
    time=score=deaths=grace=buffered=0;
    checkpoint=null;
    facing=1;
    collected=new Set();
    entities=scene.entities.map(e=>e.on ? structuredClone(e) : {...e});
    targets=new Map(entities.map(e=>[e.id,e]));
    platforms=entities.filter(e=>e.type==='platform');
    total=entities.filter(e=>e.type==='shard').length;
    player=entities.find(e=>e.type==='player') ?? {x:32,y:20,w:38,h:32};
    Object.assign(player,{vx:0,vy:0,grounded:false});
    speed=player.speed??176;
    jump=player.jump??370;
    spawn={x:player.x,y:player.y};
    camera.lookAt(player.x-W*0.36,player.y-H*0.55,scene);
    particles.items.length=0;
    render();
  }

  function play() {
    if (destroyed || status==='playing') return;
    if (status==='won') reset();
    sound.unlock();
    input.enabled=true;
    status='playing';
    if (loaded && !options.manual) loop.start();
    options.onState?.(getState());
  }

  function pause() {
    if (status!=='playing') return;
    loop.stop();
    status='paused';
    input.enabled=false;
    input.clear();
    render();
  }

  // Only the current run changes. Ordered actions do not dispatch other events.
  function trigger(owner,event) {
    const actions=owner.on?.[event];
    if (!actions) return;
    for (const a of actions) {
      if (score<(a.minScore??0)) continue;
      const target=targets.get(a.target??owner.id);
      if ('enabled' in a) target.enabled=a.enabled;
      else if ('speed' in a) player.speed=speed=a.speed;
      else if ('jump' in a) player.jump=jump=a.jump;
      else if ('burst' in a) particles.emit(target.x+target.w/2,target.y+target.h/2,a.burst,22);
      else if ('tone' in a) sound.tone(a.tone,.18);
    }
  }

  function respawn() {
    deaths++;
    sound.tone(240,.25,'triangle',68);
    Object.assign(player,spawn,{vx:0,vy:0,grounded:false});
    camera.lookAt(player.x-W*.36,player.y-H*.55,scene);
    grace=buffered=0;
    particles.emit(player.x+player.w/2,player.y+player.h/2,'#ffd6bb',20);
    trigger(player,'respawn');
  }

  function update(dt) {
    if (input.pressed('reset') || (status==='won' &&
        (input.pressed('enter') || input.pressed('jump') || input.axis()))) {
      reset();
      play();
      return;
    }
    if (status!=='playing') return;
    time+=dt;
    particles.update(dt);
    player.speed=speed;
    player.jump=jump;
    const frame={player,input:{x:input.axis(),jump:input.pressed('jump')},
      gravity:scene.gravity??950,time,score,entities};
    for(const ext of extensions) {
      try { ext(frame,dt); }
      catch(error) {
        extensions=extensions.filter(other=>other!==ext);
        fail(error);
      }
    }
    const dir=clamp(frame.input.x,-1,1);
    if(dir) facing=Math.sign(dir);
    const accel=player.grounded?1700:1050;
    player.vx+=clamp(dir*player.speed-player.vx,-accel*dt,accel*dt);
    grace=player.grounded?0.095:grace-dt;
    buffered=frame.input.jump?0.125:buffered-dt;
    if(buffered>0 && grace>0) {
      buffered=grace=0;
      player.vy=-player.jump;
      sound.tone(320,.14,'triangle',730);
      particles.emit(player.x+player.w/2,player.y+player.h,'#ffb670',6);
    }
    player.vy=Math.min(player.vy+frame.gravity*dt,670);
    const wasGrounded=player.grounded;
    const support=moveBody(player,platforms,dt);
    player.x=clamp(player.x,0,scene.width-player.w);
    if(!wasGrounded && support) {
      particles.emit(player.x+player.w/2,player.y+player.h,'#ffda7a',5);
      trigger(support,'land');
    }
    if(player.y>scene.height) respawn();
    for(const e of entities) {
      if(e.enabled===false || !overlaps(player,e)) continue;
      if(e.type==='shard' && !collected.has(e.id)) {
        collected.add(e.id);
        score++;
        particles.emit(e.x+e.w/2,e.y+e.h/2,'#fff9a6',18);
        sound.tone(590+score*53,.17,'sine',1200+score*71);
        trigger(e,'collect');
      } else if(e.type==='checkpoint' && checkpoint!==e.id) {
        checkpoint=e.id;
        spawn={x:e.x+(e.w-player.w)/2,y:e.y+e.h-player.h};
        sound.tone(450,.38,'sine',900);
        particles.emit(e.x+e.w/2,e.y+e.h/2,'#abffde',25);
        trigger(e,'activate');
      } else if(e.type==='spikes') {
        trigger(e,'hit');
        respawn();
      }
      else if(e.type==='goal') {
        status='won';
        input.clear();
        sound.tone(440,.65,'sine',1320);
        trigger(e,'enter');
        break;
      }
    }
    camera.follow(player,scene,dt);
  }

  function render() {
    const state=getState();
    const {cameraX:x,cameraY:y}=state;
    background(ctx,x);
    for(const [px,py,phase] of fireflies) {
      const a=(px+2*W-(x*.65)%W+Math.sin(phase+time)*5)%W;
      const b=py+Math.sin(phase+time*1.7)*4;
      const size=Math.sin(phase+time)>.2?2:1;
      ctx.drawImage(mote,Math.round(a)-7,Math.round(b)-7);
      box(ctx,'#ffde80',a,b,size,size);
    }
    ctx.save();
    ctx.translate(-x,-y);
    for(const p of platforms) {
      if(p.enabled===false || p.x>x+W+8 || p.x+p.w<x-8) continue;
      // Keep cached canvases small even when a platform spans the world.
      const width=Math.min(1024, Math.ceil(p.w)), key=width+'x'+p.h;
      if(!cliffs.has(key)) {
        if(cliffs.size>=16) cliffs.clear();
        cliffs.set(key,layer(width+16,p.h+74,d=>ground(d,{...p,x:8,y:22,w:width})));
      }
      const first = Math.max(0, Math.floor((x-p.x)/width)*width);
      for(let i=first; i<p.w && p.x+i<=x+W; i+=width) {
        const len=Math.min(width,p.w-i)+16, height=cliffs.get(key).height;
        ctx.drawImage(cliffs.get(key),0,0,len,height,Math.round(p.x+i)-8,Math.round(p.y)-22,len,height);
      }
    }
    for(const e of entities) {
      if(e.enabled===false || e.x>x+W+50 || e.x+e.w<x-50) continue;
      if(e.type==='shard' && !collected.has(e.id)) jewel(ctx,e,time);
      if(e.type==='checkpoint') lantern(ctx,e,checkpoint===e.id);
      if(e.type==='goal') arch(ctx,e,time);
      if(e.type==='spikes') {
        box(ctx,'#8b2d52',e.x,e.y+e.h-4,e.w,4);
        const n=Math.max(1,Math.round(e.w/12));
        for(let i=0;i<n;i++) {
          const cx=e.x+(i+0.5)*e.w/n;
          for(let j=1;j<=e.h;j++) {
            const half=Math.ceil(j/e.h*e.w/(2*n));
            box(ctx,'#f394a0',cx-half,e.y+j,half*2,1);
            box(ctx,'#ffe2cd',cx-half,e.y+j,2,1);
          }
        }
      }
    }
    const running=player.grounded && Math.abs(player.vx)>1;
    const bob=running ? Math.round(Math.abs(Math.sin(time*18))*3) : 0;
    if (player.grounded) box(ctx,'#361b3d90',player.x+5,player.y+player.h-2,player.w-8,3);
    fox.draw(ctx,player.x-3,player.y-bob,player.w+6,player.h,facing<0);
    particles.draw(ctx);
    ctx.restore();
    if(status!=='idle') hud(ctx,state,input);
    options.onState?.(state);
  }

  // A click or keypress can unlock browser audio after automatic playback.
  const events=new AbortController();
  const unlock=()=>{if(status==='playing') sound.unlock();};
  for(const type of ['keydown','pointerdown']) {
    window.addEventListener(type,unlock,{signal:events.signal});
  }
  function destroy() {
    destroyed=true;
    events.abort();
    loop.stop();
    input.destroy();
    sound.destroy();
  }
  reset();
  return {ready,play,pause,reset,destroy,getState,render,
    step(frames,renderEach=false) {
      if(!options.manual || !loaded || destroyed) throw Error('Manual mode required');
      if(!Number.isInteger(frames)||frames<0||frames>3600) throw Error('Invalid frame count');
      for(let i=0;i<frames;i++){
        // The stock loop runs physics at 120 Hz.
        if(status==='playing') update(loop.dt);
        if(status==='playing') update(loop.dt);
        if(renderEach)render();
      }
      if(!renderEach)render();
    },
    setScene(next) {validateBehaviors(next); scene=next; reset();},
    lookAt(x) { camera.lookAt(x,camera.y,scene); render(); },
    setMuted(value) { sound.muted=!!value; if(!value && status==='playing') sound.unlock(); }
  };
}
