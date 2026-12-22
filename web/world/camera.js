import * as T from 'three';

export function camera(spec){
  return new T.PerspectiveCamera(spec.fov??60,1,.05,2000);
}

export function layout(world,screens){
  const area=id=>{const r=world[id].view??[0,0,1,1];return r[2]*r[3]};
  screens.sort((a,b)=>area(b)-area(a));
}

export function viewport(spec,canvas){
  const [x,y,w,h]=spec.view??[0,0,1,1];
  return [Math.round(x*canvas.width),Math.round((1-y-h)*canvas.height),
    Math.max(1,Math.round(w*canvas.width)),Math.max(1,Math.round(h*canvas.height))];
}

export function pose({actor,pilot,input},{spec:s,camera:c}){
  const head=actor.position.clone();
  head.y+=(pilot?.size?.[1]??1.8)*.88;
  actor.visible=s.mode!=='first';
  if(s.mode==='first'){
    c.position.copy(head);
    c.rotation.set(input.pitch,actor.rotation.y,0,'YXZ');
  }else if(s.mode==='chase'){
    c.position.set(...(s.position??[0,3,6]));
    c.position.y-=head.y-actor.position.y;
    c.position.applyEuler(new T.Euler(-input.pitch,actor.rotation.y,0,'YXZ')).add(head);
    c.lookAt(head);
  }else{
    c.position.set(...(s.position??[0,4,8]));
    c.lookAt(s.follow?head:new T.Vector3(...(s.target??[0,0,0])));
  }
}

export function selectLOD({node,threshold},camera){
  return node.position.distanceTo(camera.position)<threshold;
}
