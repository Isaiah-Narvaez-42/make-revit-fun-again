import { drops, gridFor } from "./support-v1.js?v=2";

// Game units per cell. Weight, stiffness, compression, bending and shear.
// Generic, masonry, timber, metal, concrete, glazing, partitions.
const properties = [
  [1,1,190,650,105],[1.4,1.1,260,420,95],[.65,.75,160,820,100],
  [1.6,3,600,2400,320],[1.8,2,480,1350,225],[.4,.25,45,90,24],[.35,.28,55,110,25]
];
const Y=65536;
const dx=[0,-1,1,0,0,0], dz=[0,0,0,-1,1,0];
const clamp=x=>Math.max(-.22,Math.min(.22,x));

// Route weight along successively shorter paths to grade. The reverse pass
// conserves load at every split. Moments are signed in cell-weight units.
// This is a gameplay approximation, not an elastic frame analysis.
export function analyse(keys,ground,types,load=1,layout=gridFor(keys)) {
  const {address,lookup,sx,sy}=layout;
  const steps=[-sy,-sx,sx,-1,1,sy];
  const n=keys.length, order=new Int32Array(n), depth=new Int32Array(n);
  const links=new Int32Array(6*n).fill(-1), parent=new Int32Array(n).fill(-1);
  const force=new Float64Array(n), mx=new Float64Array(n), mz=new Float64Array(n);
  const shear=new Float64Array(n), length=new Uint16Array(n);
  // Per brick: utilization, weight, reaction, dominant support, x/y/z displacement,
  // controlling action (1 axial, 2 bending, 3 shear, 4 instability), route direction.
  const values=new Float32Array(n*9);
  let tail=0, total=0, reaction=0, peak=0, maxForce=0, maxReaction=0, maxDrift=0, critical=-1;
  for(let i=0;i<n;i++){

    force[i]=load*properties[types[i]][0];
    if(Math.floor(keys[i]/Y)%Y-32768<=ground){
      order[tail++]=i;
      depth[i]=1;
    }
  }
  for(let h=0;h<tail;h++){
    const i=order[h];
    total+=force[i];
    for(let d=0;d<6;d++){
      const j=lookup(address[i]+steps[d]);
      if(j<0) continue;
      links[6*i+d]=j;
      if(!depth[j]){
        depth[j]=depth[i]+1;
        order[tail++]=j;
      }
    }
  }
  const weights=new Float64Array(6);
  for(let h=tail-1;h>=0;h--){
    const i=order[h], p=9*i;
    values[p+1]=force[i];
    maxForce=Math.max(maxForce,force[i]);
    if(depth[i]===1){
      reaction+=force[i];
      maxReaction=Math.max(maxReaction,force[i]);
      values[p+2]=force[i];
      values[p+3]=i;
      continue;
    }
    let sum=0,best=0;
    for(let d=0;d<6;d++){
      const j=links[6*i+d];
      const w=j>=0 && depth[j]===depth[i]-1 ?
        properties[types[j]][1]*(d===0?12:d===5?.25:1) : 0;
      weights[d]=w;
      sum+=w;
      if(w>best){best=w;parent[i]=j;values[p+8]=d;}
    }
    for(let d=0;d<6;d++){
      if(!weights[d]) continue;
      const j=links[6*i+d], fraction=weights[d]/sum, share=force[i]*fraction;
      force[j]+=share;
      mx[j]+=((d===0?.35:1)*mx[i]-dx[d]*force[i])*fraction;
      mz[j]+=((d===0?.35:1)*mz[i]-dz[d]*force[i])*fraction;
      if(dx[d] || dz[d]){ shear[j]+=share; shear[i]+=share; }
    }
  }
  const failures=[];
  for(let h=0;h<tail;h++){
    const i=order[h], p=9*i, j=parent[i], q=9*j;
    if(j<0) continue;
    values[p+3]=values[q+3];
    const [,k,c,b,s]=properties[types[i]];
    const free=links[6*i+1]<0 && links[6*i+2]<0 && links[6*i+3]<0 && links[6*i+4]<0;
    length[i]=free && links[6*i]===j ? length[j]+1 : 0;
    const slender=(length[i]/22)**2;
    const axial=force[i]/c/6*(1+slender);
    const bend=Math.hypot(mx[i],mz[i])/b/10, cut=shear[i]/s/12;
    const ratio=Math.max(axial+bend,cut);
    values[p]=ratio;
    values[p+7]=cut>axial+bend?3:bend>axial?2:slender>.5?4:1;
    if(ratio>peak){peak=ratio;critical=i;}
    if(ratio>1) failures.push(i);
    // Accumulate shortening, rotation and lateral drift from the dominant
    // support. Magnify eccentric drift as the unbraced stack approaches failure.
    const lateral=links[6*i]!==j && links[6*i+5]!==j;
    const drift=.0025/k*(1+Math.min(4,slender*axial));
    const sag=(.0006*axial+(lateral?.005*(bend+cut+Math.hypot(mx[j],mz[j])/b/10):0))/k;
    values[p+4]=clamp(values[q+4]+drift*(mx[i]/b/10+(slender>.5?.05*axial:0)));
    values[p+5]=clamp(values[q+5]-sag);
    values[p+6]=clamp(values[q+6]+drift*mz[i]/b/10);
    maxDrift=Math.max(maxDrift,Math.hypot(values[p+4],values[p+5],values[p+6]));
  }
  for(let i=0;i<n;i++) if(!depth[i]) values[9*i]=-1;
  failures.sort((a,b)=>values[b*9]-values[a*9]);
  // Resolve large groups of simultaneous overloads in bounded batches.
  // Leave marginal paths in place to pick up redistributed loads next pass.
  const batch=failures.length<=100 ? 8 : Math.min(512,Math.ceil(failures.length/8));
  return {values,total,reaction,peak,maxForce,maxReaction,maxDrift,critical,unsupported:n-tail,
    overloaded:failures.length,failures:failures.slice(0,batch)};
}

if(typeof self!=="undefined" && typeof document==="undefined"){
  self.onmessage=({data:{keys,ground,types,load,gravity}})=>{
    const layout=gridFor(keys);
    const moves=gravity?drops(keys,ground,layout):new Float64Array();
    if(moves.length) self.postMessage({moves},[moves.buffer]);
    else {
      const result=analyse(keys,ground,types,load,layout);
      self.postMessage(result,[result.values.buffer]);
    }
  };
}
