'use strict';

const http=require('node:http');
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');

// Fixed local model catalogues only. Neither model selection nor model output
// can direct the HTTP client to a different destination.
const defaults=[
  [11434,'ollama',''],[1234,'openai-local','/v1'],[8080,'openai-local','/v1'],
  [8000,'openai-local','/v1'],[8081,'openai-local','/v1'],[12434,'openai-local','/engines/v1']
];
function endpoints(base,driver){
  if(driver!==undefined&&driver!=='openai-local'&&driver!=='ollama')throw Error('Expected openai-local or ollama');
  if(base===undefined)return defaults;
  const match=typeof base==='string'&&/^http:\/\/127\.0\.0\.1:([1-9][0-9]{0,4})(\/(?:engines\/)?v1)?\/?$/.exec(base);
  if(!match||+match[1]>65535)throw Error('Expected http://127.0.0.1:PORT with optional /v1 or /engines/v1');
  const port=+match[1],prefix=match[2];
  if(driver==='ollama'&&prefix)throw Error('Ollama expects a base without /v1');
  const list=[];
  if(!prefix&&driver!=='openai-local')list.push([port,'ollama','']);
  if(driver!=='ollama')list.push([port,'openai-local',prefix||'/v1']);
  return list;
}

function readCatalogue(port,path){
  return new Promise((resolve,reject)=>{
    const req=http.get({host:'127.0.0.1',family:4,port,path,agent:false,
      headers:{Accept:'application/json'}},res=>{
      if(res.statusCode!==200){
        res.destroy();
        reject(Error('HTTP '+res.statusCode));return;
      }
      const chunks=[];
      let bytes=0;
      res.on('error',reject);
      res.on('data',chunk=>{
        bytes+=chunk.length;
        if(bytes>1024*1024){
          reject(Error('Catalogue exceeds 1 MiB'));res.destroy();
        }else chunks.push(chunk);
      });
      res.on('end',()=>{
        try{resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))}
        catch{reject(Error('Invalid JSON catalogue'))}
      });
    });
    const timer=setTimeout(()=>req.destroy(Error('Timeout')),2000);
    req.on('close',()=>clearTimeout(timer));
    req.on('error',reject);
  });
}

const modelID=/^[A-Za-z0-9_.:/+@-]{1,256}$/;
async function probe([port,driver,path]){
  const base='http://127.0.0.1:'+port+path;
  const check={driver,base};
  try{
    const native=driver==='ollama';
    const data=await readCatalogue(port,native?'/api/tags':path+'/models');
    const rows=native?data?.models:data?.data;
    if(!Array.isArray(rows))throw Error('Missing model array');
    const models=new Map();
    for(const row of rows){
      const model=native?(row?.name??row?.model):row?.id;
      if(typeof model!=='string'||!modelID.test(model)||models.has(model))continue;
      const item={driver,base,model};
      const context=[row.context_length,row.max_context_length,row.max_model_len,row.meta?.n_ctx_train,
        row.details?.context_length].find(n=>Number.isSafeInteger(n)&&n>0);
      if(context)item.contextTokens=context;
      models.set(model,item);
      if(models.size>512)throw Error('Catalogue exceeds 512 model IDs');
    }
    return {check:{...check,ok:true,count:models.size},models:[...models.values()]};
  }catch(error){
    // Do not include arbitrary server response bodies in an agent's context.
    const reason=error.code||error.message;
    return {check:{...check,ok:false,error:reason},models:[]};
  }
}

exports.discover=async({base}={},cli)=>{
  const list=endpoints(base).slice();
  let active;
  if(cli&&fs.existsSync('.carol/local-model')){
    const state=JSON.parse(execFileSync(cli,['model','status'],{encoding:'utf8',stdio:'pipe'}));
    if(state.running){
      active=state;
      if(base===undefined&&!list.some(([port,driver,path])=>
        port===state.port&&driver==='openai-local'&&path==='/v1'))
        list.push(...endpoints(state.base,'openai-local'));
    }
  }
  const results=await Promise.all(list.map(probe));
  // The server may advertise its training limit even with a shorter live
  // context. Only expose the launch setting, never the GGUF path, over MCP.
  if(active)for(const {models} of results)for(const item of models){
    if(item.base===active.base&&item.model===active.model){
      item.managed=true;
      item.contextTokens=active.context;
    }
  }
  return {models:results.flatMap(r=>r.models),checks:results.map(r=>r.check)};
};

exports.connect=async(cli,{name,model,base,driver})=>{
  if(typeof name!=='string'||!/^[a-z][a-z0-9-]{0,31}$/.test(name))throw Error('Invalid profile name');
  if(typeof model!=='string'||!modelID.test(model))throw Error('Invalid model ID');
  if(base===undefined)throw Error('connect requires --base');
  const results=await Promise.all(endpoints(base,driver).map(probe));
  const selected=results.flatMap(r=>r.models).find(item=>item.model===model);
  if(!selected)throw Error('Model not advertised by this local server. Run model discover with the same base.');
  const provider=args=>execFileSync(cli,['ai','provider',...args],
    {encoding:'utf8',stdio:['ignore','pipe','pipe']});
  try{
    const exact=[name,selected.driver,model,selected.base,''].join('\t');
    if(provider(['list']).split('\n').includes(exact))return {ok:true,reused:true,name,...selected};
    provider(['add',name,selected.driver,model,'--base',selected.base]);
  }catch(error){
    throw Error(error.stderr?.trim()||'Cannot register local provider');
  }
  return {ok:true,reused:false,name,...selected};
};
