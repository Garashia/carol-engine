// Edit the ordered list or substitute a new GLSL pass for a single camera.
// Pass bodies get v (UV), c (linear RGB), source, stepUV, time and the camera settings.
export const bloom = `
  if(bloom>0.) for(int i=1;i<=12;i++){
    float t=float(i);
    vec2 p=v+vec2(cos(2.4*t),sin(2.4*t))*stepUV*t;
    c+=max(texture2D(source,p).rgb-.58,0.)*bloom/12.;
  }`;
export const grade = `
  c=mix(c,vec3(dot(c,vec3(.2126,.7152,.0722))),mono);
  c*=exposure*(1.-vignette*dot(v-.5,v-.5)*2.);`;

export function passes(id,spec){
  // Adjacent snippets can be fused into a single pass to save a draw.
  // Two separate passes: return [bloom, grade];
  // Camera-specific pass: if(id==='watch') return [grade, 'c*=0.8+0.2*sin(v.y*400.);'];
  return [bloom+grade];
}
