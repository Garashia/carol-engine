import * as T from 'three';
import {passes} from './passes.js';

function material(code){
  if(typeof code!=='string')throw Error('Expected a GLSL pass body');
  return new T.ShaderMaterial({
    uniforms:{source:{value:null},stepUV:{value:new T.Vector2()},time:{value:0},
      bloom:{value:0},mono:{value:0},vignette:{value:0},exposure:{value:1}},
    depthWrite:false,depthTest:false,
    vertexShader:'varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
      varying vec2 v;
      uniform sampler2D source;
      uniform vec2 stepUV;
      uniform float time,bloom,mono,vignette,exposure;
      void main(){
        vec3 c=texture2D(source,v).rgb;
        ${code}
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  });
}

// Separate outputs own their postprocessed feed textures. Intermediate targets ping-pong.
export function compositor(renderer){
  const buffers=new Map(),chains=new Map(),shaders=new Map();
  const plane=new T.Mesh(new T.PlaneGeometry(2,2));
  plane.frustumCulled=false;
  const flat=new T.OrthographicCamera(-1,1,1,-1,0,1);
  function chain(id,spec){
    if(!chains.has(id)){
      const codes=passes(id,spec);
      if(!Array.isArray(codes))throw Error('Expected an ordered list of passes for '+id);
      chains.set(id,(codes.length?codes:['']).map(code=>{
        if(!shaders.has(code))shaders.set(code,material(code));
        return shaders.get(code);
      }));
    }
    return chains.get(id);
  }
  return function draw(scene,{id,camera,spec},time,rect,out=null,slot=out){
    const [x,y,w,h]=rect;
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
    if(!buffers.has(slot))buffers.set(slot,[new T.WebGLRenderTarget(w,h)]);
    const ping=buffers.get(slot);
    const stages=chain(id,spec);
    if(stages.length>1 && !ping[1])ping.push(new T.WebGLRenderTarget(w,h,{depthBuffer:false}));
    for(const target of ping)target.setSize(w,h);
    renderer.setRenderTarget(ping[0]);
    renderer.setViewport(0,0,w,h);
    renderer.clear();
    renderer.render(scene,camera);
    for(const [i,stage] of stages.entries()){
      plane.material=stage;
      const uniforms=stage.uniforms;
      uniforms.source.value=ping[i%2].texture;
      uniforms.stepUV.value.set(1/w,1/h);
      uniforms.time.value=time;
      for(const k of ['bloom','mono','vignette','exposure'])
        uniforms[k].value=spec[k]??(k==='exposure'?1:0);
      // A repeated pass can use the same material with a different source.
      stage.uniformsNeedUpdate=true;
      if(i===stages.length-1){
        renderer.setRenderTarget(out);
        renderer.setViewport(x,y,w,h);
      }else{
        renderer.setRenderTarget(ping[(i+1)%2]);
        renderer.setViewport(0,0,w,h);
      }
      renderer.render(plane,flat);
    }
  };
}
