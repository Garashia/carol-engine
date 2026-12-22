// Shared allow-list for the CLI and MCP. No shell, model calls, generator execution or network listener.
'use strict';
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const {Session,run,check,object}=require('./session.cjs');

const modules=['movement','systems','passes','compositor','tools','objects','camera','hud'];
const profile={type:'string',enum:['mobile','desktop']};
const target={type:'string',enum:['current','worktree','checkout']};
const action={
  type:'object',required:['type'],additionalProperties:false,
  properties:{
    type:{type:'string',enum:['press','key','stick','look','click','step','reset']},
    code:{type:'string',description:'KeyboardEvent code, e.g. KeyW or ArrowRight'},
    down:{type:'boolean'},id:{type:'string'},frames:{type:'integer',minimum:1,maximum:3600},
    ...Object.fromEntries(['dx','dy','x','z'].map(k=>[k,{type:'number'}]))
  }
};
const step={oneOf:[action,{type:'object',properties:{type:{const:'capture'}},required:['type']},
  {type:'object',properties:{type:{const:'assert'},part:{type:'string'},path:{type:'string'},
    op:{type:'string',enum:['eq','gt','gte','lt','lte']},value:{type:['number','string','boolean']}},
    required:['type','path','value']}]};
function tool(description,properties={},required=[]){
  return {description,inputSchema:{type:'object',properties,required,additionalProperties:false}};
}
const tools={
  check:tool('Validate project files and optionally check stock runtime module syntax.',{all:{type:'boolean'}}),
  schema:tool('Get the 3D component field dictionary or one component type.',{type:{type:'string'}}),
  scene:tool('Read the active 2D or 3D scene, optionally by ID.',{id:{type:'string'}}),
  references:tool('List components referring to this 3D ID.',{id:{type:'string'}},['id']),
  source:tool('Read a replaceable runtime module.',{module:{type:'string',enum:modules}},['module']),
  patch:tool('Preview typed scene changes. Set apply:true explicitly to save. Reload a running player afterwards.',
    {changes:{oneOf:[{type:'object'},{type:'array',items:{type:'object'}}]},apply:{type:'boolean'}},['changes']),
  play:tool('Start a fresh manual browser session. A worktree is the current AI stage, checkout its accepted branch.',{profile,target}),
  input:tool('Send a single player action. Press holds a key for frames then releases. Step advances at 60 Hz.',action.properties,['type']),
  inspect:tool('Inspect all, player, camera, ui, performance, or (3D) scene, collisions, lod, id:NAME.',{part:{type:'string'}}),
  capture:tool('Save a screenshot locally and return the PNG.'),
  stop:tool('Close this browser session.'),
  run:tool('Run an independent headless plan; save local screenshot and JSON. Benchmark measures animation frame intervals.',
    {profile,target,steps:{type:'array',items:step,maxItems:256},benchmark:{type:'boolean'},
      frames:{type:'integer',minimum:1,maximum:3600},name:{type:'string'},baseline:{type:'string'}}),
  status:tool('Inspect the current serial AI job without calling a provider.')
};
function actions(cli){
  const session=new Session(cli);
  function invoke(args,input,cwd='.'){
    try{return execFileSync(cli,args,{cwd,input,encoding:'utf8',maxBuffer:4*1024*1024,stdio:['pipe','pipe','pipe']}).trim()}
    catch(e){throw Error(e.stderr?.trim()||e.message)}
  }
  const json=args=>JSON.parse(invoke(args));
  async function call(key,a={}){
    check(Object.hasOwn(tools,key) && object(a),'Unknown tool or invalid arguments');
    const schema=tools[key].inputSchema;
    for(const field of schema.required)check(Object.hasOwn(a,field),'Missing '+field);
    for(const [field,v] of Object.entries(a)){
      check(Object.hasOwn(schema.properties,field),'Unknown parameter '+field);
      const p=schema.properties[field];
      if(p.type)check(p.type==='integer'?Number.isInteger(v):p.type==='array'?Array.isArray(v):typeof v===p.type,'Invalid '+field);
      if(p.enum)check(p.enum.includes(v),'Invalid '+field);
    }
    const world=fs.existsSync('web/world.json');
    const kind=world?'world':'scene';
    switch(key){
      case 'check':{
        const message=invoke(['check']);
        const files=world?['world.js',...modules.map(m=>'world/'+m+'.js')]:
          ['engine.js','game.js','extensions.js'];
        if(a.all){
          for(const rel of files){
            const file='web/'+rel;
            check(fs.realpathSync(file)===require('node:path').resolve(file),'Unsafe runtime path');
            execFileSync(process.execPath,['--check',file],{stdio:'pipe'});
          }
        }
        return {ok:true,message,syntax:a.all?files:[]};
      }
      case 'schema':{
        const dict=json(['world','schema']);
        if(a.type===undefined)return dict;
        check(Object.hasOwn(dict,a.type),'Unknown component type');return dict[a.type];
      }
      case 'scene':{
        if(a.id!==undefined)return json([kind,'get',a.id]);
        if(world)return json(['world','get']);
        invoke(['check']);
        return JSON.parse(fs.readFileSync('web/scene.json'));
      }
      case 'references':{
        const data=json(['world','get']);
        check(Object.hasOwn(data,a.id),'Unknown ID');
        const dict=json(['world','schema']),refs=[];
        for(const [id,node] of Object.entries(data))
          for(const [field,value] of Object.entries(node))
            if(dict[node.type]?.[field]?.startsWith('@')&&value===a.id)refs.push({id,field});
        return refs;
      }
      case 'source':{
        const file='web/world/'+a.module+'.js';
        for(const f of ['web','web/world',file])check(!fs.lstatSync(f).isSymbolicLink(),'Unsafe path');
        check(fs.statSync(file).isFile()&&fs.statSync(file).size<256*1024,'Source too large');
        return {file,code:fs.readFileSync(file,'utf8')};
      }
      case 'patch':{
        check(world?object(a.changes):Array.isArray(a.changes),world?'Expected ID-keyed changes':'Expected entity array');
        const raw=JSON.stringify(a.changes);
        const result=invoke([kind,'patch',world?'-':raw,...(a.apply?[]:['--dry-run'])],world?raw:undefined);
        return a.apply?{saved:true}:{saved:false,preview:JSON.parse(result)};
      }
      case 'play':await session.close();return session.start(a);
      case 'input':await session.input(a);return session.inspect();
      case 'inspect':return session.inspect(a.part);
      case 'capture':return {file:await session.capture()};
      case 'stop':await session.close();return {stopped:true};
      case 'run':return run(cli,a);
      case 'status':return json(['ai','status']);
    }
  }
  return {session,call};
}
module.exports={tools,actions};
