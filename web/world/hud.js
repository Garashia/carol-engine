export function element(id,s){
  const el=document.createElement(s.action?'button':'span');
  el.dataset.id=id;
  const [x,y]=s.at??[.5,.5];
  Object.assign(el.style,{left:x*100+'%',top:y*100+'%',color:s.color??'#ffffff'});
  el.textContent=s.text??s.action??'';
  return el;
}

export function bind(el,s,input,switchCamera){
  if(s.action==='camera')el.onclick=()=>switchCamera(s.camera);
  if(s.action==='pause')el.onclick=()=>{
    input.paused=!input.paused;
    el.textContent=input.paused?'▶':s.text??'pause';
  };
  if(s.action==='sprint'){
    el.onpointerdown=e=>{el.setPointerCapture(e.pointerId);input.run=true};
    el.onlostpointercapture=()=>{input.run=false};
  }
}

export function update(labels,{active,actor},fps){
  for(const [el,s] of labels){
    const value=s.binding==='fps'?fps:s.binding==='camera'?active:
      actor.position.toArray().map(n=>n.toFixed(1)).join(' ');
    const text=(s.text??'')+value;
    if(el.textContent!==text)el.textContent=text;
  }
}
