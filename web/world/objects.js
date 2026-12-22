import * as T from 'three';

const shapes={
  box:new T.BoxGeometry(),
  sphere:new T.SphereGeometry(.5,24,16),
  cylinder:new T.CylinderGeometry(.5,.5,1,24)
};

export function material(s,{world,feeds}){
  if(s.feed){
    const w=world[s.feed].resolution??512;
    if(!feeds.has(s.feed))feeds.set(s.feed,new T.WebGLRenderTarget(w,Math.round(w*9/16)));
    return new T.MeshBasicMaterial({map:feeds.get(s.feed).texture});
  }
  return new T.MeshStandardMaterial({color:s.color??'#ffffff',emissive:s.emission??0,
    metalness:s.metalness??0,roughness:s.roughness??.7});
}

export function light(s){
  const params=[s.color??'#ffffff',s.intensity??1];
  const lamp=s.kind==='point'?new T.PointLight(...params,s.range??0):
    s.kind==='directional'?new T.DirectionalLight(...params):new T.AmbientLight(...params);
  lamp.position.set(...(s.position??[4,8,4]));
  return lamp;
}

export async function mesh(s,far,{models,materials}){
  const model=far?s.farModel:s.model,mat=materials.get(s.material);
  if(!model)return new T.Mesh(shapes[(far?s.farShape:s.shape)??'box'],mat);
  if(!models.has(model)){
    const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
    const gltf=await new GLTFLoader().loadAsync('./assets/models/'+model+'.glb');
    models.set(model,gltf.scene);
  }
  const root=models.get(model).clone(true);
  if(mat)root.traverse(o=>{if(o.isMesh)o.material=mat});
  return root;
}

export function collider(id,node){
  const bounds=new T.Box3().setFromObject(node);
  bounds.id=id;
  return bounds;
}

export async function place(id,s,state){
  const node=new T.Group();
  node.name=id;
  node.position.set(...(s.position??[0,0,0]));
  node.rotation.set(...(s.rotation??[0,0,0]).map(T.MathUtils.degToRad));
  node.scale.set(...(s.size??[1,1,1]));
  const near=await mesh(s,false,state);
  node.add(near);
  state.scene.add(node);
  if(s.solid)state.obstacles.push(collider(id,node));
  if(s.lod){
    const far=await mesh(s,true,state);
    node.add(far);
    state.lods.push({id,node,near,far,threshold:s.lod});
  }
  // Exclude displays from feed cameras to prevent recursive sampling.
  if(state.world[s.material]?.feed)node.traverse(o=>o.layers.set(1));
  return node;
}

export function player({actor,playerId,pilot,materials,world,scene}){
  actor.position.set(...(pilot.position??[0,0,0]));
  const body=new T.Mesh(shapes.box,materials.get(pilot.material));
  body.scale.set(...(pilot.size??[.8,1.8,.8]));
  body.position.y=body.scale.y/2;
  actor.name=playerId;
  if(world[pilot.material]?.feed)body.layers.set(1);
  actor.add(body);
  scene.add(actor);
}
