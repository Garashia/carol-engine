// Local, newline-framed JSON-RPC. Keep stdout exclusively for MCP.
'use strict';
const fs=require('node:fs');
const {createInterface}=require('node:readline');
const {actions}=require('./actions.cjs');

module.exports=async function mcp(cli,localModels=false){
  const {call,session,available:tools}=actions(cli,localModels);
  const send=response=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',...response})+'\n');
  const versions=['2025-11-25','2025-06-18','2025-03-26','2024-11-05'];
  let ready=false;
  try{
    for await(const line of createInterface({input:process.stdin,crlfDelay:Infinity})){
      let request;
      try{request=JSON.parse(line)}
      catch{send({id:null,error:{code:-32700,message:'Parse error'}});continue}
      const {id,method,params}=request??{};
      const error=(code,message)=>send({id:id??null,error:{code,message}});
      const reply=result=>send({id,result});
      if(request?.jsonrpc!=='2.0'||typeof method!=='string'){error(-32600,'Invalid Request');continue}
      if(id===undefined)continue;
      if(method==='initialize'){
        ready=true;
        reply({protocolVersion:versions.includes(params?.protocolVersion)?params.protocolVersion:versions[0],
          instructions:'Start with carol_brief. Use scene and schema for IDs and fields, preview patches, validate and playtest.'+
            (localModels?' Delegate only to a trusted local model when requested.':''),
          capabilities:{tools:{}},serverInfo:{name:'carol-engine',version:'0.4.0'}});
      }else if(method==='ping')reply({});
      else if(!ready)error(-32002,'Initialize first');
      else if(method==='tools/list'){
        reply({tools:Object.entries(tools).map(([key,spec])=>({name:'carol_'+key,...spec}))});
      }else if(method==='tools/call'){
        const full=params?.name;
        if(typeof full!=='string'||!full.startsWith('carol_')||!Object.hasOwn(tools,full.slice(6))){
          error(-32602,'Unknown tool');continue;
        }
        try{
          const value=await call(full.slice(6),params.arguments??{});
          const content=[{type:'text',text:JSON.stringify(value)}];
          if(full==='carol_capture')content.push({type:'image',mimeType:'image/png',data:fs.readFileSync(value.file,'base64')});
          reply({content,isError:value?.passed===false});
        }catch(e){reply({isError:true,content:[{type:'text',text:e.message}]})}
      }else error(-32601,'Method not found');
    }
  }finally{await session.close()}
};
