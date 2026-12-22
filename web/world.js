import * as T from 'three';
import {compositor} from './world/compositor.js';
import {controller,controls} from './world/movement.js';
import * as systems from './world/systems.js';

import * as objects from './world/objects.js';
import * as views from './world/camera.js';
import * as hud from './world/hud.js';

export async function start(world){
  const canvas=document.querySelector('canvas');
  const renderer=new T.WebGLRenderer({canvas,antialias:false});
  renderer.autoClear=false;
  const scene=new T.Scene(),draw=compositor(renderer),input=controls(canvas);
  scene.background=new T.Color('#132441');
  scene.fog=new T.FogExp2('#132441',.022);
  const entries=type=>Object.entries(world).filter(([,s])=>s.type===type);
  const cameras=new Map(),feeds=new Map(),materials=new Map(),screens=[];
  const [playerId,pilot]=entries('player')[0]??[],actor=new T.Group();
  const obstacles=[],lods=[];
  const state={world,scene,actor,pilot,playerId,obstacles,input,cameras,feeds,screens,materials,lods,renderer,
    models:new Map(),time:0,dt:0,frames:0,get active(){return active}};
  for(const [id,spec] of entries('camera')){
    cameras.set(id,{id,spec,camera:views.camera(spec)});
    if(spec.screen!==false)screens.push(id);
  }
  views.layout(world,screens);
  let active=screens[0];
  for(const [id,s] of entries('material'))materials.set(id,objects.material(s,state));
  for(const [id,s] of entries('light')){
    const lamp=objects.light(s);
    lamp.name=id;
    scene.add(lamp);
  }
  for(const [id,s] of entries('mesh'))await objects.place(id,s,state);
  let move=()=>{};
  if(pilot){
    objects.player(state);
    move=controller(pilot,actor,obstacles,input);
  }
  function pose(cam){
    views.pose(state,cam);
    systems.pose(state,cam.id,cam.camera);
    for(const lod of lods){
      lod.near.visible=views.selectLOD(lod,cam.camera);
      lod.far.visible=!lod.near.visible;
      if(monitor){
        lod.levels??=new Map();
        lod.levels.set(cam.id,lod.near.visible?'near':'far');
      }
    }
  }
  const labels=[],buttons=new Map();
  for(const [id,s] of entries('ui')){
    const el=hud.element(id,s);
    hud.bind(el,s,input,name=>{active=name});
    buttons.set(id,el);
    if(s.binding)labels.push([el,s]);
    document.querySelector('#hud').append(el);
  }
  function resize(){
    const ratio=Math.min(devicePixelRatio,Math.sqrt(1200000/(innerWidth*innerHeight)));
    renderer.setSize(Math.max(1,Math.round(innerWidth*ratio)),Math.max(1,Math.round(innerHeight*ratio)),false);
  }
  resize();addEventListener('resize',resize);
  const dev=window.__CAROL_DEV__;
  let monitor;
  if(dev){
    const {createTools}=await import('./world/tools.js');
    monitor=createTools(state,buttons,advance,!!dev.manual);
    renderer.info.autoReset=false;
  }
  let previous=performance.now(),frames=0,stamp=previous,fps=0;
  window.carolWorld=()=>({active,paused:input.paused,position:actor.position.toArray(),
    screens:[active,...screens.slice(1)],feeds:[...feeds.keys()],fps});
  function advance(count,dt,renderEach=false){
    const began=performance.now();
    for(let i=0;i<count;i++){
      if(!input.paused){
        state.dt=dt;state.time+=dt;state.frames++;
        move(dt);
        systems.update(state);
      }
      if(renderEach||i+1===count)render(performance.now());
    }
    if(!count)render(began);
    monitor?.elapsed(performance.now()-began);
    return window.carolWorld();
  }
  function render(now){
    if(monitor)renderer.info.reset();
    for(const [id,out] of feeds){
      const cam=cameras.get(id);pose(cam);cam.camera.layers.set(0);
      draw(scene,cam,state.time,[0,0,out.width,out.height],out);
    }
    renderer.setRenderTarget(null);renderer.setClearColor(0x060d19);renderer.clear();
    screens.forEach((id,i)=>{
      const cam=cameras.get(i===0?active:id);
      pose(cam);cam.camera.layers.enable(1);
      draw(scene,cam,state.time,views.viewport(world[id],canvas),null,i);
    });
    frames++;
    const end=performance.now();
    if(end-stamp>=500){
      fps=Math.round(frames*1000/(end-stamp));frames=0;stamp=end;
    }
    hud.update(labels,state,fps);
    monitor?.rendered(performance.now()-now);
  }
  function frame(now){
    const dt=Math.min(.1,Math.max(0,(now-previous)/1000));previous=now;
    advance(1,dt);
    requestAnimationFrame(frame);
  }
  systems.setup(state);
  advance(0,0);
  if(monitor)monitor.install();
  if(!dev?.manual)requestAnimationFrame(frame);
}
