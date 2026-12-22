// Shared allow-list for the CLI and MCP. Local inference tools require explicit MCP opt-in.
'use strict';
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const {Session,run,check,object,selectRoot}=require('./session.cjs');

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
const string={type:'string'},flag={type:'boolean'};
const localTools={
  model_discover:tool('List local Ollama and OpenAI-compatible models. Send no scene data.',{base:string}),
  model_connect:tool('Register an advertised local model under a new profile name.',
    {name:string,model:string,base:string,driver:{type:'string',enum:['openai-local','ollama']}},['name','model','base']),
  delegate:tool('Send one scene task to a trusted loopback model. Use continue for a completed job or failed/open final stage. Creates a local branch checkpoint. expect checks the exact patch. For a 3D review, use focus to return a specific component as evidence.',
    {task:string,base:string,model:string,provider:string,review:flag,focus:string,continue:flag,plain:flag,
      expect:{oneOf:[{type:'object'},{type:'array',items:{type:'object'}}]}},['task'])
};
const tools={
  brief:tool('Start here. Inspect the current project, component IDs and serial job without contacting models.'),
  check:tool('Validate project files and optionally check stock runtime module syntax.',{all:{type:'boolean'}}),
  schema:tool('Get the 3D component field dictionary or one component type.',{type:{type:'string'}}),
  scene:tool('Read a 2D or 3D scene by ID. Choose checkout for the accepted AI branch.',{target,id:{type:'string'}}),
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
function actions(cli,localModels=false){
  const available=localModels?{...tools,...localTools}:tools;
  const session=new Session(cli);
  function invoke(args,input,cwd='.'){
    try{return execFileSync(cli,args,{cwd,input,encoding:'utf8',maxBuffer:4*1024*1024,stdio:['pipe','pipe','pipe']}).trim()}
    catch(e){throw Error(e.stderr?.trim()||e.message)}
  }
  const json=args=>JSON.parse(invoke(args));
  async function call(key,a={}){
    check(Object.hasOwn(available,key) && object(a),'Unknown tool or invalid arguments');
    const schema=available[key].inputSchema;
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
      case 'brief':{
        const scene=await call('scene');
        const ids=world?Object.keys(scene):scene.entities.map(e=>e.id);
        const job=await call('status');
        return {engine:world?'3d':'2d',count:ids.length,ids:ids.slice(0,128),job,
          localModels,sceneSource:'current',workflow:[
            'Inspect scene by ID and schema before proposing changes. Read scene with target checkout after delegation. Patch writes to the current directory only.',
            'Preview patch, apply explicitly, check, then run a focused playtest.',
            'Use run with target checkout for the accepted AI branch. Review the diff before merging.',
            ...(localModels?['If requested, discover a trusted local model and delegate a single scene task.']:[])
          ]};
      }
      case 'model_discover':return require('./models.cjs').discover(a,cli);
      case 'model_connect':return require('./models.cjs').connect(cli,a);
      case 'delegate':return require('./delegate.cjs').delegate(cli,a,invoke);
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
        const {base}=selectRoot(cli,a.target??'current');
        const path=require('node:path');
        const is3d=fs.existsSync(path.join(base,'web/world.json'));
        const file=path.resolve(base,is3d?'web/world.json':'web/scene.json');
        check(fs.realpathSync(file)===file,'Unsafe scene path');
        if(a.id!==undefined)return JSON.parse(invoke([is3d?'world':'scene','get',a.id],undefined,base));
        if(is3d)return JSON.parse(invoke(['world','get'],undefined,base));
        invoke(['check'],undefined,base);
        return JSON.parse(fs.readFileSync(file));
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
  return {session,call,available,invoke};
}
module.exports={tools,actions};
