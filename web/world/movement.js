import * as T from 'three';
const V=a=>new T.Vector3(...a);
const Y=new T.Vector3(0,1,0);

export function controls(canvas){
  const keys=new Set();
  const input={keys,yaw:0,pitch:0,x:0,z:0,run:false,paused:false};
  let stick,look;
  addEventListener("keydown",e=>keys.add(e.code));
  addEventListener('keyup',e=>keys.delete(e.code));
  input.reset=()=>{
    keys.clear();stick=look=null;input.x=input.z=0;input.run=false;
  };
  input.look=(dx,dy)=>{
    input.yaw-=dx*.005;
    input.pitch=T.MathUtils.clamp(input.pitch-dy*.004,-1.1,1.1);
  };
  addEventListener('blur',input.reset);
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
      input.look(e.clientX-look.clientX,e.clientY-look.clientY);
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
export function controller(spec,actor,obstacles,input){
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
