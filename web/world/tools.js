// Only imported by the development controller. Never accept code or selectors as input.
export function send(input,buttons,event){
  const {type,id,code,down,dx,dy,x,z}=event;
  switch(type){
    case 'key':
      if(typeof code==='string'&&code.length<=64&&typeof down==='boolean'){
        if(down)input.keys.add(code);else input.keys.delete(code);
        return;
      }
      break;
    case 'look':
      if([dx,dy].every(n=>Number.isFinite(n)&&Math.abs(n)<=1e6))return input.look(dx,dy);
      break;
    case 'stick':
      if([x,z].every(n=>Number.isFinite(n)&&Math.abs(n)<=1)){
        input.x=x;input.z=z;return;
      }
      break;
    case 'click':{
      const button=buttons.get(id);
      if(button?.tagName==='BUTTON'&&!button.disabled){
        if(button.onpointerdown){
          if(typeof down!=='boolean')throw Error('Sprint requires down=true or false');
          input.run=down;
        }else button.click();
        return;
      }
      break;
    }
    case 'reset':return input.reset();
  }
  throw Error('Invalid Carol input: '+type);
}


export function createTools(state,buttons,advance,manual){
  const {world,actor,pilot,playerId,input,cameras,feeds,obstacles,lods,renderer}=state;
  let rendered=0,total=0,elapsedMs=0;
  const times=[];
  function performanceStats(){
    const sorted=[...times].sort((a,b)=>a-b);
    const {calls,triangles,points,lines}=renderer.info.render;
    return {frames:state.frames,rendered,elapsed:state.time,elapsedMs,
      fps:window.carolWorld().fps,frameMs:total/Math.max(rendered,1),
      lastMs:times.at(-1)??0,p95Ms:sorted[Math.ceil(sorted.length*.95)-1]??0,
      drawCalls:calls,triangles,points,lines,...renderer.info.memory,
      width:renderer.domElement.width,height:renderer.domElement.height};
  }
  function collisions(){
    const pos=actor.position,size=pilot?.size??[.8,1.8,.8];
    const min=[pos.x-size[0]/2,pos.y,pos.z-size[2]/2];
    const max=min.map((n,i)=>n+size[i]);
    const solids=obstacles.map(b=>({id:b.id,min:b.min.toArray(),max:b.max.toArray()}));
    const contacts=pilot?solids.filter(b=>min.every((n,i)=>
      n<=b.max[i]+1e-6&&max[i]>=b.min[i]-1e-6)).map(b=>b.id):[];
    return {player:pilot?{min,max}:null,contacts,solids};
  }
  function inspect(part='all'){
    const parts={
      player:()=>pilot?{id:playerId,position:actor.position.toArray(),yaw:actor.rotation.y,
        pitch:input.pitch,keys:[...input.keys],stick:[input.x,input.z],paused:input.paused,
        sprint:input.run||input.keys.has('ShiftLeft')||input.keys.has('ShiftRight')}:null,
      camera:()=>{
        const {active,screens}=window.carolWorld();
        return {active,screens,feeds:[...feeds.keys()],cameras:[...cameras].map(([id,{spec,camera}])=>({
          id,mode:spec.mode??'fixed',fov:camera.fov,screen:screens.includes(id),feed:feeds.has(id),
          position:screens.includes(id)||feeds.has(id)?camera.position.toArray():null,
          views:screens.flatMap((source,i)=>source===id?[world[state.screens[i]].view??[0,0,1,1]]:[])
        }))};
      },
      scene:()=>world,
      collisions,
      ui:()=>[...buttons].map(([id,el])=>{
        const {x,y,width,height}=el.getBoundingClientRect();
        return {id,text:el.textContent,action:world[id].action??null,disabled:!!el.disabled,rect:[x,y,width,height]};
      }),
      lod:()=>Object.fromEntries([...new Set([...window.carolWorld().screens,...feeds.keys()])].map(id=>{
        const pos=cameras.get(id).camera.position;
        return [id,lods.map(({node,id:meshId,threshold,levels})=>{
          const distance=node.position.distanceTo(pos);
          return {id:meshId,distance,threshold,level:levels?.get(id)??null};
        })];
      })),
      performance:performanceStats
    };
    if(part==='all'){
      const scene={};
      for(const s of Object.values(world))scene[s.type]=(scene[s.type]??0)+1;
      const contact=collisions();
      return {...window.carolWorld(),scene,player:parts.player(),camera:parts.camera(),
        collisions:{contacts:contact.contacts,solidCount:contact.solids.length},
        ui:parts.ui().slice(0,32),performance:performanceStats()};
    }
    if(Object.hasOwn(parts,part))return structuredClone(parts[part]());
    const id=part.startsWith('id:')?part.slice(3):part;
    if(!Object.hasOwn(world,id))throw Error('Unknown component or section: '+id);
    return structuredClone(world[id]);
  }
  const api=Object.freeze({
    inspect,
    input(event){
      send(input,buttons,event);
      return window.carolWorld();
    },
    step(frames=1,dt=1/60,renderEach=false){
      if(!manual)throw Error('Manual stepping requires manual mode');
      if(!Number.isInteger(frames)||frames<0||frames>60000||
        !Number.isFinite(dt)||dt<=0||dt>.1||typeof renderEach!=='boolean')throw Error('Invalid step arguments');
      return advance(frames,dt,renderEach);
    },
    resetStats(){times.length=0;total=elapsedMs=rendered=0}
  });
  return {
    elapsed(ms){elapsedMs+=ms},
    rendered(ms){
      total+=ms;rendered++;times.push(ms);
      if(times.length>240)times.shift();
    },
    install(){
      window.carolDev=api;
    }
  };
}
