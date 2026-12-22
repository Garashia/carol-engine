// One bounded scene assignment. The pipeline owns locking, permissions and Git.
'use strict';
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const {check,object}=require('./session.cjs');
const {connect,discover}=require('./models.cjs');

function options(args,allowed,flags=[]){
  const result={};
  for(let i=0;i<args.length;i++){
    const key=args[i].slice(2);
    check(args[i].startsWith('--')&&(allowed.includes(key)||flags.includes(key))&&!Object.hasOwn(result,key),
      'Unknown or duplicate option '+args[i]);
    if(flags.includes(key)){result[key]=true;continue}
    check(args[i+1]&&!args[i+1].startsWith('--'),'Missing value for --'+key);
    result[key]=args[++i];
  }
  return result;
}

async function runModel(cli,[sub,...args]){
  if(sub==='discover')return discover(options(args,['base']),cli);
  const [name,model,...rest]=args;
  check(sub==='connect'&&name&&model,'Use model connect NAME MODEL --base URL');
  return connect(cli,{name,model,...options(rest,['base','driver'])});
}

async function resolveModel(cli,a,invoke){
  const one=[a.provider,a.gguf,a.base||a.model].filter(x=>x!==undefined);
  check(one.length<=1,'Choose one of provider, gguf or a server/model pair');
  check(a.context===undefined||a.gguf,'context requires a GGUF file');
  if(a.provider!==undefined){
    check(/^[a-z][a-z0-9-]{0,31}$/.test(a.provider),'Invalid provider');
    return {name:a.provider};
  }
  let selected;
  if(a.gguf!==undefined){
    let server=JSON.parse(invoke(['model','status']));
    if(server.running){
      check(fs.realpathSync(a.gguf)===server.file&&(!a.context||a.context===server.context),
        'A different file or context is active. Use model stop first.');
    }else{
      server=JSON.parse(invoke(['model','start',a.gguf,...(a.context?['--context',String(a.context)]:[])]));
    }
    check(server.running,'Local model not ready');
    selected={base:server.base,model:server.model,driver:'openai-local'};
  }else{
    const {models}=await discover({base:a.base},cli);
    // Some servers list the same model via both native and compatibility
    // catalogues. A bare base selects native. An explicit /v1 selects OpenAI.
    const choices=models.filter(m=>a.model===undefined||m.model===a.model)
      .filter(m=>!a.base||m.driver!=='openai-local'||
        !models.some(n=>n.driver==='ollama'&&n.model===m.model&&n.base+'/v1'===m.base));
    check(choices.length===1,choices.length?'Multiple models. Select an exact base and model using model discover.':
      'No matching model. Check model discover, a local provider, or a trusted GGUF path.');
    selected=choices[0];
  }
  const managedFile=a.gguf?fs.realpathSync(a.gguf):selected.managed?JSON.parse(invoke(['model','status'])).file:'';
  const identity=[selected.driver,selected.base,selected.model,managedFile];
  const name='local-'+createHash('sha256').update(JSON.stringify(identity)).digest('hex').slice(0,16);
  return connect(cli,{name,...selected});
}

async function delegate(cli,a,invoke){
  check(typeof a.task==='string'&&a.task.trim()&&Buffer.byteLength(a.task)<=4096&&a.task!=='@saved'&&!a.task.includes('\0'),
    'Provide 1–4096 bytes of explicit instructions');
  if(a.context!==undefined)check(Number.isInteger(a.context)&&a.context>=512&&a.context<=262144,'Invalid context');
  if(a.focus!==undefined)check(a.review&&/^[a-zA-Z0-9_-]{1,128}$/.test(a.focus),'focus requires a 3D review and a component ID');
  if(a.expect!==undefined){
    check(!a.review&&(object(a.expect)||Array.isArray(a.expect)),'expect requires an edit and a JSON patch');
    check(Buffer.byteLength(JSON.stringify(a.expect))<=65536,'Expected patch exceeds 64 KiB');
  }
  const selected=await resolveModel(cli,a,invoke);
  const output=invoke(['ai','local-step',selected.name,a.review?'review':'edit',a.task,a.continue?'continue':'new',
          a.expect===undefined?'':JSON.stringify(a.expect),a.plain?'plain':'structured',a.focus??'','--live']);
  const {job,report,observed}=JSON.parse(output.split('\n').at(-1));
  check(job.phase==='done'&&job.steps.at(-1)?.provider===selected.name,'Check ai status before continuing');
  return {provider:selected.name,report,mode:a.review?'review':'edit',job:job.id,branch:job.branch,head:job.head,
    stages:job.stages,checkout:job.checkout,observed,sceneValidated:true,reportVerified:false,expectationChecked:a.expect!==undefined,
    next:'Inspect the branch diff and playtest target checkout. The original checkout is unchanged.'};
}

function parseDelegate([task,...args]){
  const a=options(args,['gguf','context','base','model','provider','expect','focus'],['continue','review','plain']);
  if(a.context!==undefined)a.context=Number(a.context);
  if(a.expect!==undefined)a.expect=JSON.parse(a.expect);
  return {task,...a};
}
module.exports={delegate,parseDelegate,runModel};
