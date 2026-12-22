// Local browser harness. No HTTP command endpoint or arbitrary page/eval tool.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {performance} = require('node:perf_hooks');

const idPattern = /^[a-zA-Z0-9_-]{1,64}$/;
function check(ok, message) { if (!ok) throw Error(message); }
function integer(n, min, max) {
  check(Number.isInteger(n) && n>=min && n<=max, 'Expected an integer from '+min+' to '+max);
  return n;
}
function name(value) {
  check(typeof value==='string' && idPattern.test(value), 'Expected a short alphanumeric ID, _ or -');
  return value;
}
function folder(...parts) {
  let dir='.';
  for (const part of ['.carol',...parts]) {
    dir=path.join(dir, nameOrPrivate(part));
    if(!fs.existsSync(dir)) fs.mkdirSync(dir,{mode:0o700});
    check(fs.lstatSync(dir).isDirectory(), 'Unsafe output directory');
  }
  return dir;
}
function nameOrPrivate(s){ return s==='.carol'?s:name(s); }
function output(kind,id) {
  const dir=path.join(folder(kind),name(id));
  fs.mkdirSync(dir,{mode:0o700});
  return dir;
}
function save(dir,file,data) {
  const dest=path.join(dir,file);
  fs.writeFileSync(dest,data,{flag:'wx',mode:0o600});
  return dest;
}
function unique(){return Date.now()+'-'+process.pid+'-'+Math.random().toString(36).slice(2,8)}
function readReport(id) {
  const dir=path.join(folder('runs'),name(id));
  check(fs.existsSync(dir)&&fs.lstatSync(dir).isDirectory(),'Unknown baseline');
  const file=path.join(dir,'report.json');
  const stat=fs.lstatSync(file);
  check(stat.isFile() && stat.size<=262144,'Invalid report');
  return JSON.parse(fs.readFileSync(file,'utf8'));
}
function currentRevision() {
  try {return execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim()}
  catch {return null}
}
function object(x) {return x!==null && typeof x==='object' && !Array.isArray(x)}
const profiles={desktop:{width:1024,height:640},mobile:{width:390,height:844}};

// Runs before the 2D player loads. Only the game's animation clock is virtual.
function initCanvas(manual) {
  const held=new Set();
  let time=0;
  function key(code,down){
    if(down)held.add(code);else held.delete(code);
    dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code}));
  }
  window.carolDev={
    inspect(part='all'){
      const state=window.__carolGame.getState();
      if(part==='all'||part==='scene')return state;
      if(part==='camera')return {x:state.cameraX,y:state.cameraY};
      if(part==='ui')return Array.from(document.querySelectorAll('button'),b=>({id:b.id,text:b.textContent}));
      if(part==='performance')return {virtualMs:time};
      if(Object.hasOwn(state,part))return state[part];
      throw Error('Unknown Canvas state: '+part);
    },
    input(e){
      if(e.type==='key')key(e.code,e.down);
      else if(e.type==='reset')for(const code of held)key(code,false);
      else if(e.type==='click'){
        const button=document.getElementById(e.id);
        if(!button)throw Error('No button '+e.id);
        button.click();
      }else throw Error('Unsupported Canvas input');
    },
    step(frames,dt,renderEach){
      if(!manual)throw Error('Manual mode required');
      window.__carolGame.step(frames,renderEach);
      time+=frames*1000/60;
    }
  };
}

function selectRoot(cli,target){
  if(target==='current')return {base:'.',revision:currentRevision()};
  check(target==='worktree'||target==='checkout','Unknown target');
  const job=JSON.parse(execFileSync(cli,['ai','status'],{encoding:'utf8'}));
  const base=job[target];
  check(/^\.carol\/(views-|ai-)[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)?$/.test(base),'No available AI '+target);
  const revision=job.head;
  check(fs.realpathSync(base)===path.resolve(base),'Unsafe target');
  return {base,revision};
}
function withinWeb(base,p){
  const parts=decodeURIComponent(p).split('/').filter(Boolean);
  let file=path.join(base,'web');
  for(const part of parts){
    check(!part.startsWith('.') && !part.includes('\\'),'Unsafe URL');
    file=path.join(file,part);
    check(!fs.lstatSync(file).isSymbolicLink(),'Symlink');
  }
  check(fs.lstatSync(file).isFile(),'Not a file');
  return file;
}
function localThree(){
  try {
    const root=path.dirname(path.dirname(require.resolve('three')));
    if(JSON.parse(fs.readFileSync(path.join(root,'package.json'))).version==='0.160.0')return root;
  }catch{}
}
class Session {
  constructor(cli){this.cli=cli}
  async start({profile='desktop',manual=true,target='current'}={}){
    check(!this.browser,'Session already active');
    check(Object.hasOwn(profiles,profile),'Expected desktop or mobile');
    const {base,revision}=selectRoot(this.cli,target);
    execFileSync(this.cli,['check'],{cwd:base,stdio:['ignore','pipe','pipe']});
    let chromium;
    try {chromium=require('playwright').chromium}
    catch {throw Error('Install playwright in this project and run npx playwright install chromium')}
    this.manual=manual;
    this.profile=profile;
    this.kind=fs.existsSync(path.join(base,'web/world.json'))?'3d':'2d';
    this.errors=[];
    const root='http://carol.localhost';
    const local=localThree();
    try {
      this.browser=await chromium.launch({headless:manual,executablePath:process.env.CAROL_CHROMIUM||undefined});
      const p=this.page=await this.browser.newPage({viewport:profiles[profile],hasTouch:profile==='mobile',
        isMobile:profile==='mobile',serviceWorkers:'block',acceptDownloads:false});
      const record=s=>{if(this.errors.length<10)this.errors.push(String(s).slice(0,320))};
      p.on('pageerror',e=>record(e.message));
      p.on('console',m=>{if(m.type()==='error')record(m.text())});
      await p.route('**/*',async r=>{
        const url=new URL(r.request().url());
        try {
          if(url.origin===root){
            const uri=url.pathname==='/'?(this.kind==='3d'?'world.html':'play.html'):url.pathname;
            return await r.fulfill({path:withinWeb(base,uri)});
          }
          const prefix='/npm/three@0.160.0/';
          if(url.origin==='https://cdn.jsdelivr.net' && url.pathname.startsWith(prefix)){
            const rel=url.pathname.slice(prefix.length);
            if(/^(build|examples\/jsm)\/[A-Za-z0-9_.\/-]+\.js$/.test(rel) && !rel.includes('..')){
              if(!local)return await r.continue();
              return await r.fulfill({path:path.join(local,rel),headers:{'access-control-allow-origin':'*'}});
            }
          }
        }catch(e){record(e.message)}
        await r.abort().catch(()=>{});
      });
      await p.addInitScript(manual=>{window.__CAROL_DEV__={manual}},manual);
      if(this.kind==='2d')await p.addInitScript(initCanvas,manual);
      await p.goto(root+'/');
      await p.waitForFunction(()=>window.__carolGame || (window.carolDev && window.carolWorld) ||
        document.querySelector('[role=alert]')?.textContent || document.querySelector('#status')?.textContent.includes('Carol 3D •'),
        null,{polling:50,timeout:20000});
      await p.evaluate(async()=>{
        if(window.__carolGame){await window.__carolGame.ready;window.__carolGame.render()}
        else if(!window.carolWorld)throw Error(document.querySelector('#status,[role=alert]')?.textContent||'Player failed');
      });
      return {kind:this.kind,manual,profile,target,revision,viewport:profiles[profile]};
    } catch(e){await this.close();throw e}
  }
  async close(){
    const b=this.browser;
    this.page=this.browser=null;
    if(b)await b.close();
  }
  async inspect(part='all'){
    check(this.page,'Start a local play session first');
    check(typeof part==='string' && part.length<=128,'Invalid part');
    const state=await this.page.evaluate(part=>window.carolDev.inspect(part),part);
    check(state!==undefined,'Unknown state: '+part);
    return state;
  }
  async step(frames,renderEach=false){
    check(this.manual,'Stepping requires headless mode');
    integer(frames,1,3600);
    await this.page.evaluate(([n,draw])=>window.carolDev.step(n,1/60,draw),[frames,renderEach]);
  }
  async input(a){
    check(this.page && object(a),'Missing session or invalid input');
    if(a.type==='step')return this.step(a.frames);
    if(a.type==='press'){
      const frames=integer(a.frames??1,1,3600);
      await this.input({type:'key',code:a.code,down:true});
      try {
        if(this.manual)await this.step(frames);
        else await this.page.waitForTimeout(frames*1000/60);
      }finally {await this.input({type:'key',code:a.code,down:false})}
      return;
    }
    if(a.type==='key')check(/^(Key[A-Z]|Arrow(Up|Down|Left|Right)|Shift(Left|Right)|Enter|Space)$/.test(a.code)&&typeof a.down==='boolean','Invalid key');
    else if(a.type==='look'||a.type==='stick'){
      const fields=a.type==='look'?['dx','dy']:['x','z'];
      check(fields.every(f=>Number.isFinite(a[f]) && Math.abs(a[f])<=10000),'Invalid vector');
    }else if(a.type==='click')check(typeof a.id==='string'&&a.id.length<=128,'Invalid UI ID');
    else check(a.type==='reset','Unknown input');
    await this.page.evaluate(a=>window.carolDev.input(a),a);
  }
  async capture(){
    check(this.page,'No active session');
    if(this.manual && this.kind==='3d')await this.page.evaluate(()=>window.carolDev.step(0));
    return save(folder('captures'),unique()+'.png',await this.page.screenshot());
  }
}

function assertion(state,a){
  check(typeof a.path==='string' && a.path.length<160,'Invalid assertion path');
  let actual=state;
  for(const key of a.path.split('.')){
    check(actual!=null && Object.hasOwn(actual,key),'Missing state field '+a.path);
    actual=actual[key];
  }
  check(['number','string','boolean'].includes(typeof actual),'Expected a scalar at '+a.path);
  const op=a.op??'eq';
  check(['eq','gt','lt','gte','lte'].includes(op) && typeof a.value===typeof actual,'Invalid comparison');
  const passed={eq:actual===a.value,gt:actual>a.value,lt:actual<a.value,gte:actual>=a.value,lte:actual<=a.value}[op];
  return {path:a.path,op,expected:a.value,actual,passed};
}

async function run(cli,opts){
  const {profile='desktop',target='current',steps=[],frames=1,benchmark=false,baseline}=opts;
  check(Array.isArray(steps)&&steps.length<=256,'Expected at most 256 steps');
  integer(frames,1,benchmark?600:3600);
  const id=name(opts.name??unique());
  const old=baseline?readReport(baseline):null;
  const scenario=JSON.stringify({steps,frames,benchmark,profile});
  check(Buffer.byteLength(scenario)<=24576,'Plan exceeds 24 KiB');
  const session=new Session(cli);
  const dir=output('runs',id);
  const report={id,passed:false,profile,frames,benchmark,checks:[],captures:[]};
  const snap=async()=>{
    check(report.captures.length<12,'Maximum 12 screenshots');
    report.captures.push(save(dir,'frame-'+report.captures.length+'.png',await session.page.screenshot()));
  };
  try{
    save(dir,'plan.json',scenario);
    Object.assign(report,await session.start({profile,target}));
    if(old){
      check(old.passed && old.kind===session.kind && old.profile===profile && old.frames===frames &&
        old.benchmark===benchmark && old.plan===scenario,'Baseline needs the same engine, profile, steps and frame count');
    }
    let total=0;
    for(const a of steps){
      check(object(a),'Invalid action');
      if(a.type==='assert')report.checks.push(assertion(await session.inspect(a.part??'all'),a));
      else if(a.type==='capture'){if(session.kind==='3d')await session.page.evaluate(()=>window.carolDev.step(0));await snap()}
      else {
        total+=a.frames??1;
        check(total<=7200,'Input plan exceeds 7200 frames');
        await session.input(a);
      }
    }
    if(benchmark){
      await session.step(2,true);
      await session.page.evaluate(()=>window.carolDev.resetStats?.());
    }
    const start=performance.now();
    if(benchmark){
      report.timing=await session.page.evaluate(async count=>{
        const times=[];
        await new Promise(requestAnimationFrame);
        for(let i=0;i<count;i++){
          const t=performance.now();
          window.carolDev.step(1,1/60,true);
          await new Promise(requestAnimationFrame);
          times.push(performance.now()-t);
        }
        times.sort((a,b)=>a-b);
        return {meanMs:times.reduce((n,t)=>n+t,0)/count,p95Ms:times[Math.ceil(count*.95)-1],
          over33ms:times.filter(ms=>ms>1000/30).length};
      },frames);
    }else await session.step(frames);
    report.wallMs=Math.round(performance.now()-start);
    report.state=await session.page.evaluate(()=>window.carolWorld?.()??window.__carolGame.getState());
    report.performance=await session.inspect('performance');
    await snap();
    report.errors=session.errors;
    report.passed=report.checks.every(c=>c.passed)&&!report.errors.length&&!report.state.extensionError;
    if(old && benchmark)report.deltaMs={baseline,mean:report.timing.meanMs-old.timing.meanMs,p95:report.timing.p95Ms-old.timing.p95Ms};
    report.plan=scenario;
  }catch(e){report.error=e.message.slice(0,800);report.errors=session.errors}
  finally{await session.close()}
  report.file=path.join(dir,'report.json');
  save(dir,'report.json',JSON.stringify(report,null,2));
  return report;
}
module.exports={Session,run,selectRoot,folder,check,object,name,integer};
