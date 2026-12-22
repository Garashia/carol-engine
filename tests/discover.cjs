'use strict';

const {discover,connect}=require('../tools/models.cjs');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');

const cli=path.resolve(process.argv[2]||'./carol');
const original=process.cwd();
const requested=[];
let mode='normal';
const server=http.createServer((req,res)=>{
  requested.push([req.method,req.url]);
  assert.equal(req.headers.authorization,undefined);
  assert.equal(req.headers.cookie,undefined);
  if(mode==='redirect'){
    res.writeHead(302,{Location:'/bad'});res.end();return;
  }
  if(mode==='bad'){res.end('invalid JSON');return}
  if(mode==='huge'){res.end('x'.repeat(1024*1024+1));return}
  const native={models:[{name:'fox:7b',details:{context_length:4096}},{model:'fox:7b'}]};
  const compatible={data:[{id:'studio/fox',max_model_len:8192},{id:'moon'},{id:'unusable\ttext'},null]};
  res.setHeader('Content-Type','application/json');
  res.end(JSON.stringify(req.url==='/api/tags'?native:compatible));
});
async function test(){
  const dir=fs.mkdtempSync(path.join(original,'.carol-discover-'));
  try{
    process.chdir(dir);
    await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
    const base='http://127.0.0.1:'+server.address().port;
    for(const invalid of ['http://localhost:80','http://[::1]:80','http://127.0.0.1','http://127.0.0.1:0',
      'http://127.0.0.1:65536','http://127.1:80','http://127.0.0.1:80@host',
      base+'?token=secret',base+'/api/chat',base+'/../v1','https://example.invalid/v1']){
      await assert.rejects(discover({base:invalid}),/Expected http/);
    }
    assert.equal(requested.length,0);
    process.env.HTTP_PROXY=base+'/bad';
    // Route the default catalogue requests into this fixture without probing the host.
    const get=http.get,ports=[];
    try{
      http.get=(options,cb)=>{
        ports.push(options.port);
        assert.equal(options.host,'127.0.0.1');
        assert.equal(options.agent,false);
        return get({...options,port:server.address().port},cb);
      };
      assert((await discover()).checks.every(check=>check.ok));
      assert.deepEqual(ports,[11434,1234,8080,8000,8081,12434]);
    }finally{http.get=get}
    requested.length=0;
    const results=await discover({base});
    assert.deepEqual(results.models.map(m=>[m.model,m.contextTokens]),
      [['fox:7b',4096],['studio/fox',8192],['moon',undefined]]);
    assert.deepEqual(requested.map(r=>r[1]).sort(),['/api/tags','/v1/models']);
    assert(!fs.existsSync('.carol'));
    await discover({base:base+'/engines/v1/'});
    assert.equal(requested.at(-1)[1],'/engines/v1/models');
    const config={base,model:'fox:7b',name:'local-test'};
    await assert.rejects(connect(cli,{...config,model:'fox:7B'}),/not advertised/);
    await assert.rejects(connect(cli,{...config,driver:'openai'}),/Expected openai-local/);
    assert.equal((await connect(cli,config)).driver,'ollama');
    const second=await connect(cli,{name:'studio',base:base+'/v1',model:'moon'});
    assert.equal(second.driver,'openai-local');
    const file='.carol/providers.json',saved=fs.readFileSync(file,'utf8');
    assert.equal(JSON.parse(saved).studio.base,base+'/v1');
    assert.equal((await connect(cli,config)).reused,true);
    await assert.rejects(connect(cli,{...config,model:'studio/fox'}),/profile exists/);
    assert.equal(fs.readFileSync(file,'utf8'),saved);
    mode='redirect';
    assert.equal((await discover({base})).checks[0].error,'HTTP 302');
    mode='bad';
    assert.equal((await discover({base})).checks[0].error,'Invalid JSON catalogue');
    mode='huge';
    assert.equal((await discover({base})).checks[0].ok,false);
    assert(requested.every(([verb,url])=>verb==='GET'&&['/api/tags','/v1/models','/engines/v1/models'].includes(url)));
    console.log('Local model discovery, registration, reuse, conflict and URL guards passed');
  }finally{
    server.close();
    process.chdir(original);
    fs.rmSync(dir,{recursive:true,force:true});
  }
}
test().catch(e=>{console.error(e);process.exitCode=1});
