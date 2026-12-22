import * as T from 'three';

const V=(a)=>new T.Vector3(...a);
const Y=new T.Vector3(0,1,0);
const shapes={
  box:new T.BoxGeometry(),
  sphere:new T.SphereGeometry(.5,24,16),
  cylinder:new T.CylinderGeometry(.5,.5,1,24)
};

// Reuse scratch buffers across frames by output slot. Each feed owns a separate, postprocessed output.
function compositor(renderer){
  const buffers=new Map();
  const uniforms={source:{value:null},stepUV:{value:new T.Vector2()},
    bloom:{value:0},mono:{value:0},vignette:{value:0},exposure:{value:1}};
  const plane=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms,depthWrite:false,depthTest:false,
    vertexShader:`varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      varying vec2 v;
      uniform sampler2D source;
      uniform vec2 stepUV;
      uniform float bloom,mono,vignette,exposure;
      void main(){
        vec3 c=texture2D(source,v).rgb;
        if(bloom>0.) for(int i=1;i<=12;i++){
          float t=float(i);
          vec2 p=v+vec2(cos(2.4*t),sin(2.4*t))*stepUV*t;
          c+=max(texture2D(source,p).rgb-.58,0.)*bloom/12.;
        }
        c=mix(c,vec3(dot(c,vec3(.2126,.7152,.0722))),mono);
        gl_FragColor=vec4(c*exposure*(1.-vignette*dot(v-.5,v-.5)*2.),1.);
        #include <colorspace_fragment>
      }`
  }));
  plane.frustumCulled=false;
  const flat=new T.OrthographicCamera(-1,1,1,-1,0,1);
  return function draw(scene,{camera,spec},rect,out=null,slot=out){
    const [x,y,w,h]=rect;
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
    if(!buffers.has(slot))buffers.set(slot,new T.WebGLRenderTarget(w,h));
    const scratch=buffers.get(slot);
    scratch.setSize(w,h);
    uniforms.source.value=scratch.texture;
    renderer.setRenderTarget(scratch);
    renderer.setViewport(0,0,w,h);
    renderer.clear();
    renderer.render(scene,camera);
    uniforms.stepUV.value.set(1/w,1/h);
    for(const k of ['bloom','mono','vignette','exposure'])
      uniforms[k].value=spec[k]??(k==='exposure'?1:0);
    renderer.setRenderTarget(out);
    renderer.setViewport(x,y,w,h);
    renderer.render(plane,flat);
  };
}

function controls(canvas){
  const keys=new Set();
  const input={keys,yaw:0,pitch:0,x:0,z:0,run:false,paused:false};
  let stick,look;
  addEventListener('keydown',e=>keys.add(e.code));
  addEventListener('keyup',e=>keys.delete(e.code));
  addEventListener('blur',()=>{
    keys.clear();stick=look=null;input.x=input.z=0;input.run=false
  });
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);
    if(e.pointerType!=='mouse' && e.clientX<innerWidth/2)stick=e;
    else look=e;
  };
  canvas.onpointermove=e=>{
    if(e.pointerId===stick?.pointerId){
      input.x=(e.clientX-stick.clientX)/42;
      input.z=(e.clientY-stick.clientY)/42;
    }
    if(e.pointerId===look?.pointerId){
      input.yaw-=(e.clientX-look.clientX)*.005;
      input.pitch=T.MathUtils.clamp(input.pitch-(e.clientY-look.clientY)*.004,-1.1,1.1);
      look=e;
    }
  };
  canvas.onlostpointercapture=e=>{
    if(e.pointerId===stick?.pointerId){stick=null;input.x=input.z=0}
    if(e.pointerId===look?.pointerId)look=null;
  };
  return input;
}

// Ground-plane movement with independent axis resolution for wall sliding.
function controller(spec,actor,obstacles,input){
  const size=V(spec.size??[.8,1.8,.8]),box=new T.Box3(),center=new T.Vector3();
  const axes=['x','z'];
  return dt=>{
    const key=(a,b)=>Number((spec.controls!=='arrows'&&input.keys.has('Key'+a))||
      (spec.controls!=='wasd'&&input.keys.has('Arrow'+b)));
    const delta=new T.Vector3(input.x+key('D','Right')-key('A','Left'),0,
      input.z+key('S','Down')-key('W','Up'));
    const sprint=input.run||input.keys.has('ShiftLeft')||input.keys.has('ShiftRight');
    const speed=(spec.speed??4)*(sprint?(spec.sprint??2):1);
    actor.rotation.y=input.yaw*(spec.turn??1);
    delta.clampLength(0,1).multiplyScalar(dt*speed).applyAxisAngle(Y,actor.rotation.y);
    center.copy(actor.position);center.y+=size.y/2;
    for(const axis of axes){
      box.setFromCenterAndSize(center,size);
      let d=delta[axis];
      const other=axis==='x'?'z':'x';
      for(const wall of obstacles){
        if(box.max.y<=wall.min.y||box.min.y>=wall.max.y||
           box.max[other]<=wall.min[other]||box.min[other]>=wall.max[other])continue;
        if(d>0&&box.max[axis]<=wall.min[axis]+1e-6)d=Math.min(d,wall.min[axis]-box.max[axis]);
        if(d<0&&box.min[axis]>=wall.max[axis]-1e-6)d=Math.max(d,wall.max[axis]-box.min[axis]);
      }
      center[axis]+=d;actor.position[axis]+=d;
    }
  };
}

export async function start(world){
  const canvas=document.querySelector('canvas');
  const renderer=new T.WebGLRenderer({canvas,antialias:false});
  renderer.autoClear=false;
  const scene=new T.Scene(),draw=compositor(renderer),input=controls(canvas);
  scene.background=new T.Color('#132441');
  scene.fog=new T.FogExp2('#132441',.022);
  const entries=type=>Object.entries(world).filter(([,s])=>s.type===type);
  const cameras=new Map(),feeds=new Map(),materials=new Map(),screens=[];
  for(const [id,spec] of entries('camera')){
    cameras.set(id,{id,spec,camera:new T.PerspectiveCamera(spec.fov??60,1,.05,2000)});
    if(spec.screen!==false)screens.push(id);
  }
  screens.sort((a,b)=>{
    const area=id=>{const r=world[id].view??[0,0,1,1];return r[2]*r[3]};
    return area(b)-area(a);
  });
  let active=screens[0];
  for(const [id,s] of entries('material')){
    if(s.feed){
      const w=world[s.feed].resolution??512;
      if(!feeds.has(s.feed))feeds.set(s.feed,new T.WebGLRenderTarget(w,Math.round(w*9/16)));
      materials.set(id,new T.MeshBasicMaterial({map:feeds.get(s.feed).texture}));
    }else materials.set(id,new T.MeshStandardMaterial({color:s.color??'#ffffff',
      emissive:s.emission??0,metalness:s.metalness??0,roughness:s.roughness??.7}));
  }
  for(const [,s] of entries('light')){
    const params=[s.color??'#ffffff',s.intensity??1];
    const lamp=s.kind==='point'?new T.PointLight(...params,s.range??0):
      s.kind==='directional'?new T.DirectionalLight(...params):new T.AmbientLight(...params);
    lamp.position.copy(V(s.position??[4,8,4]));scene.add(lamp);
  }
  const obstacles=[],models=new Map(),lods=[];
  async function mesh(s,far){
    const model=far?s.farModel:s.model,material=materials.get(s.material);
    if(!model)return new T.Mesh(shapes[(far?s.farShape:s.shape)??'box'],material);
    if(!models.has(model)){
      const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
      const gltf=await new GLTFLoader().loadAsync('./assets/models/'+model+'.glb');
      models.set(model,gltf.scene);
    }
    const root=models.get(model).clone(true);
    if(material)root.traverse(o=>{if(o.isMesh)o.material=material});
    return root;
  }
  for(const [id,s] of entries('mesh')){
    const node=new T.Group();
    node.name=id;
    node.position.copy(V(s.position??[0,0,0]));
    node.rotation.set(...(s.rotation??[0,0,0]).map(T.MathUtils.degToRad));
    node.scale.copy(V(s.size??[1,1,1]));
    const near=await mesh(s,false);node.add(near);scene.add(node);
    if(s.solid)obstacles.push(new T.Box3().setFromObject(node));
    if(s.lod){
      const far=await mesh(s,true);node.add(far);
      lods.push({id,node,near,far,threshold:s.lod});
    }
    // Feed cameras use layer zero only. This prevents recursive read/write feedback.
    if(world[s.material]?.feed)node.traverse(o=>o.layers.set(1));
  }
  const pilot=entries('player')[0]?.[1],actor=new T.Group();
  let move=()=>{};
  if(pilot){
    actor.position.copy(V(pilot.position??[0,0,0]));
    const body=new T.Mesh(shapes.box,materials.get(pilot.material));
    body.scale.copy(V(pilot.size??[.8,1.8,.8]));body.position.y=body.scale.y/2;
    actor.add(body);scene.add(actor);
    move=controller(pilot,actor,obstacles,input);
  }
  function pose({spec:s,camera:c}){
    const head=actor.position.clone();head.y+=(pilot?.size?.[1]??1.8)*.88;
    actor.visible=s.mode!=='first';
    if(s.mode==='first'){
      c.position.copy(head);c.rotation.set(input.pitch,actor.rotation.y,0,'YXZ');
    }else if(s.mode==='chase'){
      c.position.copy(V(s.position??[0,3,6])).sub(new T.Vector3(0,head.y-actor.position.y,0))
        .applyEuler(new T.Euler(-input.pitch,actor.rotation.y,0,'YXZ')).add(head);
      c.lookAt(head);
    }else{
      c.position.copy(V(s.position??[0,4,8]));c.lookAt(s.follow?head:V(s.target??[0,0,0]));
    }
    for(const {node,near,far,threshold} of lods){
      near.visible=node.position.distanceTo(c.position)<threshold;far.visible=!near.visible;
    }
  }
  const labels=[];
  for(const [id,s] of entries('ui')){
    const el=document.createElement(s.action?'button':'span');
    el.dataset.id=id;
    const [x,y]=s.at??[.5,.5];
    Object.assign(el.style,{left:x*100+'%',top:y*100+'%',color:s.color??'#ffffff'});
    el.textContent=s.text??s.action??'';
    if(s.action==='camera')el.onclick=()=>{active=s.camera};
    if(s.action==='pause')el.onclick=()=>{
      input.paused=!input.paused;el.textContent=input.paused?'▶':s.text??'pause';
    };
    if(s.action==='sprint'){
      el.onpointerdown=e=>{el.setPointerCapture(e.pointerId);input.run=true};
      el.onlostpointercapture=()=>{input.run=false};
    }
    if(s.binding)labels.push([el,s]);
    document.querySelector('#hud').append(el);
  }
  function resize(){
    const ratio=Math.min(devicePixelRatio,Math.sqrt(1200000/(innerWidth*innerHeight)));
    renderer.setSize(Math.max(1,Math.round(innerWidth*ratio)),Math.max(1,Math.round(innerHeight*ratio)),false);
  }
  resize();addEventListener('resize',resize);
  let previous=performance.now(),frames=0,stamp=previous,fps=0;
  // Read-only telemetry for tooling and browser smoke tests.
  window.carolWorld=()=>({active,paused:input.paused,position:actor.position.toArray(),
    screens:[active,...screens.slice(1)],feeds:[...feeds.keys()],fps});
  function frame(now){
    const dt=Math.min(.1,(now-previous)/1000);previous=now;
    if(!input.paused)move(dt);
    for(const [id,out] of feeds){
      const cam=cameras.get(id);pose(cam);cam.camera.layers.set(0);
      draw(scene,cam,[0,0,out.width,out.height],out);
    }
    renderer.setRenderTarget(null);renderer.setClearColor(0x060d19);renderer.clear();
    screens.forEach((id,i)=>{
      const cam=cameras.get(i===0?active:id);
      const [x,y,w,h]=world[id].view??[0,0,1,1];
      pose(cam);cam.camera.layers.enable(1);
      draw(scene,cam,[Math.round(x*canvas.width),Math.round((1-y-h)*canvas.height),
        Math.max(1,Math.round(w*canvas.width)),Math.max(1,Math.round(h*canvas.height))],null,i);
    });
    frames++;
    if(now-stamp>=500){
      fps=Math.round(frames*1000/(now-stamp));frames=0;stamp=now;
    }
    for(const [el,s] of labels){
      const value=s.binding==='fps'?fps:s.binding==='camera'?active:
        actor.position.toArray().map(n=>n.toFixed(1)).join(' ');
      const text=(s.text??'')+value;
      if(el.textContent!==text)el.textContent=text;
    }
    requestAnimationFrame(frame);
  }
  frame(previous);
}
