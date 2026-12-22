'use strict';
const fs=require('node:fs');
const net=require('node:net');
const path=require('node:path');
const {tools,actions}=require('./actions.cjs');
const {folder,check,object}=require('./session.cjs');
const [binary,command,...argv]=process.argv.slice(2);
const cli=binary.includes('/')?path.resolve(binary):binary;
const {call,session,invoke,available}=actions(cli,true);
const emit=value=>console.log(JSON.stringify(value));
const endpoint=()=>folder()+'/player.json';
const host='127.0.0.1';
function discover(){
  const file=endpoint();
  check(fs.existsSync(file),'Start carol play in another terminal');
  const stat=fs.lstatSync(file);
  check(stat.isFile() && stat.size<500 && !(stat.mode&0o077),'Unsafe player metadata');
  const data=JSON.parse(fs.readFileSync(file,'utf8'));
  check(Number.isInteger(data.port)&&data.port>0&&data.port<=65535&&Number.isInteger(data.pid)&&data.pid>0&&
    typeof data.token==='string'&&data.token.length===36,'Invalid player metadata');
  return data;
}

// A private per-launch key protects the four local player operations.
async function listen(options){
  const file=endpoint(),token=require('node:crypto').randomUUID();
  if(fs.existsSync(file)){
    const previous=discover();
    try{process.kill(previous.pid,0);throw Error('A player is already running')}
    catch(e){if(e.code!=='ESRCH')throw e}
    fs.unlinkSync(file);
  }
  const result=await session.start(options);
  let closing=false, pending=Promise.resolve();
  const shutdown=async()=>{
    if(closing)return;
    closing=true;
    server.close();
    if(fs.existsSync(file)&&discover().token===token)fs.unlinkSync(file);
    await session.close();
  };
  const server=net.createServer(conn=>{
    conn.on('error',()=>{});
    conn.setTimeout(15000,()=>conn.destroy());
    let request='';
    conn.setEncoding('utf8');
    conn.on('data',function receive(chunk){
      request+=chunk;
      if(request.length>16384){conn.destroy();return}
      if(!request.includes('\n'))return;
      conn.off('data',receive);
      pending=pending.then(async()=>{
        try{
          const {key,args,token:provided}=JSON.parse(request);
          check(provided===token,'Invalid session');
          check(['inspect','capture','input','stop'].includes(key),'Invalid player command');
          if(key==='stop'){conn.end('{"stopped":true}');await shutdown();return}
          conn.end(JSON.stringify({value:await call(key,args)}));
        }catch(e){conn.end(JSON.stringify({error:e.message}))}
      });
    });
  });
  try{
    await new Promise((resolve,reject)=>server.once('error',reject).listen(0,host,resolve));
    fs.writeFileSync(file,JSON.stringify({pid:process.pid,port:server.address().port,token}),{flag:'wx',mode:0o600});
    process.once('SIGINT',shutdown);process.once('SIGTERM',shutdown);
    session.page.once('close',shutdown);
    emit({...result,ready:true});
  }catch(e){await shutdown();throw e}
}
function remote(key,args={}){
  return new Promise((resolve,reject)=>{
    const {port,token}=discover();
    const conn=net.createConnection({host,port},()=>conn.write(JSON.stringify({key,args,token})+'\n'));
    conn.setEncoding('utf8');
    let raw='';
    conn.on('data',data=>{raw+=data});
    conn.once('error',()=>reject(Error('Start carol play --headless in another terminal')));
    conn.once('end',()=>{
      try{
        const result=JSON.parse(raw);
        if(result.error)throw Error(result.error);
        resolve(result.stopped?result:result.value);
      }catch(e){reject(e)}
    });
  });
}
function parseInput([type,x,y,z]){
  if(type?.startsWith('{'))return JSON.parse(type);
  if(type==='press'||type==='down'||type==='up'){
    const code=/^[a-z]$/i.test(x)?'Key'+x.toUpperCase():x;
    if(type!=='press')return {type:'key',code,down:type==='down'};
    check(!y || y==='--duration' && /^\d+(\.\d+)?s$/.test(z),'Use --duration 0.5s');
    return {type,code,frames:y?Math.round(parseFloat(z)*60):1};
  }
  if(type==='look'||type==='mouse')return {type:'look',dx:Number(x),dy:Number(y)};
  if(type==='stick')return {type,x:Number(x),z:Number(y)};
  if(type==='click')return {type,id:x,...(y?{down:y==='down'}:{})};
  if(type==='step')return {type,frames:Number(x)};
  if(type==='reset')return {type};
  throw Error('Use press, down, up, look, stick, click, step, reset or JSON');
}
function options(args,play){
  const flags={};
  let plan={};
  for(let i=0;i<args.length;i++){
    const token=args[i];
    if(token==='--headless'&&play){flags.manual=true;continue}
    if(token.startsWith('--')){
      const key=token.slice(2);
      check((play?['profile','target']:['name','frames','profile','baseline','target']).includes(key)&&args[i+1],'Invalid option '+token);
      flags[key]=key==='frames'?Number(args[++i]):args[++i];
    }else{
      check(!play && i===0,'Unexpected argument '+token);
      const data=fs.readFileSync(token==='-'?0:token,'utf8');
      check(data.length<131072,'Plan too large');
      plan=JSON.parse(data);
      check(object(plan),'Expected a JSON object');
    }
  }
  return {...plan,...flags};
}
async function main(){
  const args=argv.filter(x=>x!=='--json');
  const [first]=args;
  switch(command){
    case 'mcp':
      check(!args.length||(args.length===1&&first==='--local-models'),'Use mcp [--local-models]');
      await require('./mcp.cjs')(cli,first==='--local-models');return;
    case 'brief':check(!args.length,'Use brief');return call('brief');
    case 'model':return require('./delegate.cjs').runModel(cli,args);
    case 'delegate':{
      const {parseDelegate,delegate}=require('./delegate.cjs');
      return delegate(cli,parseDelegate(args),invoke);
    }
    case 'capabilities':return {engine:fs.existsSync('web/world.json')?'3d':'2d',tools:first==='--local-models'?available:tools};
    case 'validate':check(first==='--all','Use validate --all');return call('check',{all:true});
    case 'schema':return call('schema',first?{type:first}:{});
    case 'references':return call('references',{id:first});
    case 'source':return call('source',{module:first});
    case 'play':await listen({manual:false,...options(args,true)});return;
    case 'stop':return remote('stop');
    case 'input':return remote('input',parseInput(args));
    case 'profile':check(first==='frame','Use profile frame');return remote('inspect',{part:'performance'});
    case 'inspect':return remote('inspect',{part:first??'all'});
    case 'capture':check(!first||first==='screenshot','Use capture screenshot');return remote('capture');
    case 'simulate':case 'benchmark':case 'test':{
      const opts=options(args,false);
      if(command==='benchmark'){opts.benchmark=true;opts.frames??=60}
      const report=await call('run',opts);
      if(!report.passed)process.exitCode=1;
      return report;
    }
    default:throw Error('Unknown command');
  }
}
main().then(value=>{if(value!==undefined)emit(value)}).catch(e=>{
  console.error(JSON.stringify({error:e.message}));process.exitCode=1;
});
