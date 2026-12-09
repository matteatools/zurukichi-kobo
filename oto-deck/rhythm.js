/* Local rhythmic seam suggestions, not chorus or downbeat detection. */
(function(g){
'use strict';
const H=.01, N=512, F=11025, bounds=[35,80,150,300,600,1200,2400,5100];
const clamp=(x,l,h)=>Math.min(h,Math.max(l,x)), mod=(x,y)=>((x%y)+y)%y;
const fftWindow=Float64Array.from({length:N},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/N));
const bitRev=Uint16Array.from({length:N},(_,i)=>{let n=0;for(let j=1;j<N;j*=2){n=n*2+(i&1);i>>=1;}return n;});
const cos=Float64Array.from({length:N/2},(_,i)=>Math.cos(-2*Math.PI*i/N));
const sin=Float64Array.from({length:N/2},(_,i)=>Math.sin(-2*Math.PI*i/N));
const binBand=Array.from({length:N/2},(_,i)=>bounds.findIndex((v,b)=>b>0&&i*F/N>=bounds[b-1]&&i*F/N<v)-1);
const lerp=(a,x)=>{const i=Math.floor(x);return i<0||i+1>=a.length?0:a[i]+(a[i+1]-a[i])*(x-i);};
function feature(buf,from,to){
 const sr=buf.sampleRate,L=buf.getChannelData(0),R=buf.numberOfChannels>1?buf.getChannelData(1):L;
 const hop=sr/F, frameCount=Math.ceil((to-from)/H)+1, data=new Float32Array(Math.ceil((to-from)*F)+N+4);
 const first=from*sr-N/2*hop, di=Math.max(1,Math.floor(hop));
 for(let i=0;i<data.length;i++){
  const at=Math.round(first+i*hop);let v=0;
  for(let j=0;j<di;j++)v+=(L[at+j]||0)+(R[at+j]||0);
  data[i]=v/(2*di);
 }
 const bands=bounds.slice(1).map(()=>new Float64Array(frameCount));
 const re=new Float64Array(N),im=new Float64Array(N),p=new Float64Array(bands.length), prev=new Float64Array(bands.length);
 let energy=0;
 for(let f=0;f<frameCount;f++){
  const off=Math.round(f*H*F);p.fill(0);
  for(let j=0;j<N;j++){re[bitRev[j]]=(data[off+j]||0)*fftWindow[j];im[j]=0;}
  for(let len=2;len<=N;len*=2){
   const half=len/2, stride=N/len;
   for(let j=0;j<N;j+=len)for(let k=0;k<half;k++){
    const a=j+k,b=a+half,w=k*stride, x=re[b]*cos[w]-im[b]*sin[w],y=re[b]*sin[w]+im[b]*cos[w];
    re[b]=re[a]-x;im[b]=im[a]-y;re[a]+=x;im[a]+=y;
   }
  }
  for(let j=1;j<N/2;j++){const b=binBand[j];if(b>=0)p[b]+=re[j]**2+im[j]**2;}
  for(let b=0;b<bands.length;b++){
   const v=Math.log1p(Math.sqrt(p[b])*.38);
   if(f)bands[b][f]=Math.max(0,v-prev[b]);prev[b]=v;
   if(b<4)energy+=p[b];
  }
 }
 if(energy/frameCount<.01)return null;
 for(const row of bands){
  const scale=Math.max(.009,row.reduce((a,b)=>a+b,0)/frameCount);
  for(let i=0;i<row.length;i++)row[i]=Math.min(7,row[i]/scale);
 }
 const weight=[1.25,1.4,1.1,1,1,.9,.75];
 const pulse=Float64Array.from({length:frameCount},(_,i)=>bands.reduce((n,b,j)=>n+weight[j]*b[i],0)/weight.length);
 return {from,pulse,bands};
}
function periods(f){
 const a=f.pulse,mean=a.reduce((n,x)=>n+x,0)/a.length;
 const ac=new Float64Array(342);
 for(let k=24;k<ac.length;k++){
  let xy=0,xx=0,yy=0;
  for(let i=3;i<a.length-k-3;i++){
   const x=a[i]-mean,y=a[i+k]-mean;xy+=x*y;xx+=x*x;yy+=y*y;
  }
  ac[k]=xx&&yy?xy/Math.sqrt(xx*yy):0;
 }
 return ac;
}
function pickPeriod(ac,bc){
 // Several lags suppress isolated off-beat peaks; prefer the fundamental over its double.
 const score=t=>{
  function s(q){return .64*lerp(q,t)+.23*lerp(q,2*t)+.13*lerp(q,3*t);}
  const u=s(ac),v=s(bc);
  return .5*(u+v)-.2*Math.abs(u-v);
 };
 let best=0,t=0;
 for(let k=33;k<=78;k+=.25){const sc=score(k)-.00055*(k-33);if(sc>best){best=sc;t=k;}}
 if(!t||best<.13||lerp(ac,t)<.10||lerp(bc,t)<.10)return null;
 // Refine using the longer recurring lags without snapping to the hop grid.
 let fine=t, hi=-Infinity;
 for(let k=t-.7;k<t+.7;k+=.025){const v=score(k);if(v>hi){hi=v;fine=k;}}
 return {period:fine*H,confidence:best};
}
function profile(f,center,period){
 const bins=64, rows=f.bands.map(()=>new Float64Array(bins)), norm=new Float64Array(bins);
 for(let i=3;i<f.pulse.length-4;i++){
  const t=f.from+i*H, w=Math.max(.08,1-Math.abs(t-center)/8);
  const x=mod((t-center)/period,1)*bins;
  const j=Math.floor(x),r=x-j,k=(j+1)%bins;
  norm[j]+=w*(1-r);norm[k]+=w*r;
  f.bands.forEach((b,c)=>{rows[c][j]+=w*(1-r)*b[i];rows[c][k]+=w*r*b[i];});
 }
 return rows.map(row=>{
  const smooth=row.map((_,i)=>[-3,-2,-1,0,1,2,3].reduce((s,k)=>{const j=mod(i+k,bins);return s+(4-Math.abs(k))*row[j]/Math.max(.0001,norm[j]);},0)/16);
  const av=smooth.reduce((n,x)=>n+x,0)/bins;
  return smooth.map(x=>x-av);
 });
}
// Pitch-class trends help break ties when adjacent beat matches sound different.
const cn=2048, cRate=5500, tones=Array.from({length:48},(_,i)=>2*Math.cos(2*Math.PI*440*2**((i+45-69)/12)/cRate));
const hann=Float64Array.from({length:cn},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/cn));
function chromaAt(buf,t){
 const L=buf.getChannelData(0),R=buf.numberOfChannels>1?buf.getChannelData(1):L, ratio=buf.sampleRate/cRate;
 const f=new Float64Array(cn),c=new Float64Array(12);
 for(let k=0;k<cn;k++){const i=Math.round(t*buf.sampleRate+(k-cn/2)*ratio);f[k]=((L[i]||0)+(R[i]||0))*hann[k];}
 for(let n=0;n<tones.length;n++){
  const z=tones[n];let a=0,b=0;
  for(let k=0;k<cn;k++){const now=f[k]+z*a-b;b=a;a=now;}
  c[(n+45)%12]+=Math.sqrt(Math.max(0,a*a+b*b-z*a*b));
 }
 const norm=Math.hypot(...c)||1;return c.map(x=>x/norm);
}
function harmonicAgreement(buf,s,e,period){
 let mean=0,n=0;
 for(let j=-1.8;j<1.81;j+=.27){
  const a=chromaAt(buf,s+j*period), b=chromaAt(buf,e+j*period);
  mean+=a.reduce((v,x,i)=>v+x*b[i],0);n++;
 }
 return mean/n;
}
function rhythmSeams(buf,s,e,a,b,report){
 if(e-s<1.2)return [];
 const ra=feature(buf,Math.max(0,s-7),Math.min(buf.duration,s+7));
 const rb=feature(buf,Math.max(0,e-7),Math.min(buf.duration,e+7));
 if(!ra||!rb)return [];
 const info=pickPeriod(periods(ra),periods(rb));if(!info)return [];
 const {period}=info;
 const pa=profile(ra,s,period),pb=profile(rb,e,period),w=[1.25,1.1,1,1,.8,.7,.65];
 let sim=-1,lag=0;
 for(let k=-32;k<32;k++){
  let xy=0,xx=0,yy=0;
  pa.forEach((p,i)=>{for(let j=0;j<64;j++){
   const x=p[j], y=pb[i][mod(j+k,64)];xy+=w[i]*x*y;xx+=w[i]*x*x;yy+=w[i]*y*y;
  }});
  const cor=xx&&yy?xy/Math.sqrt(xx*yy):0;
  if(cor>sim){sim=cor;lag=k/64*period;}
 }
 if(report)report({...info,sim,lag,wholeBeatDelta:Math.round((e-s)/period)*period-(e-s)});
 if(sim<.23)return [];
 const radius=Math.min(.78,period*1.30), near=Math.max(.25,period*.65);
 const lookup=(f,t)=>lerp(f.pulse,(t-f.from)/H);
 const onset=(f,t)=>{
  const k=(t-f.from)/H;
  function power(j){return .65*lerp(f.bands[0],j)+.9*lerp(f.bands[1],j)+.30*lerp(f.bands[2],j)+.27*lerp(f.pulse,j);}
  const wide=Math.max(lookup(f,t+.012),lookup(f,t+.022),lookup(f,t+.032));
  return wide*.70+Math.max(power(k+1.2),power(k+2.2),power(k+3.2))*.30;
 };
 let best=null,score=-Infinity;const diagnostics=[];
 for(let k=-1;k<=1;k++){
  const phaseDelta=lag+k*period;
  const beats=Math.round((e-s+phaseDelta)/period);
  const implied=beats*period-(e-s);
  const delta=Math.abs(phaseDelta-implied)<.08?phaseDelta*.82+implied*.18:phaseDelta;
  if(Math.abs(delta)>Math.min(.71,period*1.14))continue;
  const length=e-s+delta;
  const harmony=harmonicAgreement(buf,s-delta/2,e+delta/2,period);
  for(let move=-radius;move<=radius;move+=.005){
   const x=s+move,y=x+length;
   if(x<a||y>b||Math.abs(y-e)>radius+.07)continue;
   const u=onset(ra,x),v=onset(rb,y);
   // An accent match is preferred; moving a whole-bar-sized cycle is only a soft tie-break.
   const phaseBass=(f,t)=>[-2,-1,0,1,2].reduce((total,d)=>total+onset(f,t+d*period),0)/5;
   const z=.38*Math.min(u,v)+.07*Math.max(u,v)+.22*Math.min(phaseBass(ra,x),phaseBass(rb,y))
     -.43*(Math.abs(move)+Math.abs(y-e))/near
     +3.5*harmony+(beats%4===0?.52:0);
   diagnostics.push({x,y,k,beats,harmony,z});
   if(z>score){score=z;best={s:x,e:y};}
  }
 }
 if(report)report([...new Set(diagnostics.map(x=>x.k))].map(k=>diagnostics.filter(x=>x.k===k).sort((a,b)=>b.z-a.z)[0]));
 if(!best)return [];
 // If one matching beat later scores almost as well and stays near the request,
 // present it first; the earlier version is then a directly comparable lead-in.
 const later=diagnostics.filter(q=>Math.abs(q.x-best.s-period)<.035&&Math.abs(q.y-best.e-period)<.035)
  .sort((a,b)=>b.z-a.z)[0];
 const displacement=(x,y)=>Math.max(Math.abs(x-s),Math.abs(y-e));
 if(later&&(later.z>score-.52 || (later.z>score-1.36 &&
   displacement(later.x,later.y)<.35&&displacement(best.s,best.e)>.30&&
   displacement(later.x,later.y)<displacement(best.s,best.e)-.045)))best={s:later.x,e:later.y};
 // Keep the leading edge of the attack, and shift both sides by the same amount.
 const lead=Math.min(.021,Math.max(0,best.s-a));best={s:best.s-lead,e:best.e-lead};
 const make=(x,y,kind)=>({s:x,e:y,kind,crossfade:0});
 const result=[make(best.s,best.e,'beat')];
 const before={s:best.s-period,e:best.e-period};
 // The other option moves both points together, never changes the loop length.
 if(before.s>=a&&before.e<=b&&Math.max(Math.abs(before.s-s),Math.abs(before.e-e))<=1.32)result.push(make(before.s,before.e,'early'));
 return result;
}
// A local hint, not lyric recognition: look for a dip in centered, voiced energy.
function voiceTrace(buf,s,e){
 const rate=buf.sampleRate, step=Math.max(1,Math.round(rate/5500)), hz=rate/step, hop=.02;
 const L=buf.getChannelData(0),R=buf.numberOfChannels>1?buf.getChannelData(1):L;
 const source=new Float32Array(Math.ceil((e-s+.35)*hz));
 const highs=Float32Array.from(source), sides=Float32Array.from(source);
 const base=Math.floor((s-.17)*rate);
 let slow=0,mid=0,z=0,slowSide=0,side=0;
 for(let i=0;i<source.length;i++){
  const at=base+i*step;let a=0,b=0;
  for(let j=0;j<step;j++){a+=(L[at+j]||0)/step;b+=(R[at+j]||0)/step;}
  const m=(a+b)*.5,d=(a-b)*.5;
  slow+=.18*(m-slow);mid+=.80*((m-slow)-mid);z+=.36*(mid-z);
  slowSide+=.18*(d-slowSide);side+=.80*((d-slowSide)-side);
  source[i]=mid;highs[i]=mid-z;sides[i]=side;
 }
 const vals=[];
 for(let t=s;t<=e+.0001;t+=hop){
  const p=Math.round((t-s+.17)*hz), n=Math.round(.05*hz), l=Math.max(0,p-(n>>1));
  let power=0,side=0,high=0;
  for(let i=l;i<l+n;i++){power+=source[i]**2;side+=sides[i]**2;high+=highs[i]**2;}
  let periodic=0;
  if(power/n>2e-6)for(let lag=Math.floor(hz/650);lag<=Math.ceil(hz/115);lag++){
   let xy=0,aa=0,bb=0;
   for(let j=l;j<l+n;j+=2){const a=source[j],b=source[j-lag]||0;xy+=a*b;aa+=a*a;bb+=b*b;}
   if(aa&&bb)periodic=Math.max(periodic,xy/Math.sqrt(aa*bb));
  }
  const central=power/(power+side*.9+1e-9);
  vals.push(Math.sqrt(power/n)*central**1.3*(.16+.84*periodic**2)+.21*Math.sqrt(high/n)*central);
 }
 const rank=vals.slice().sort((a,b)=>a-b);
 const ref=Math.max(.002,rank[Math.floor(rank.length*.87)]||0);
 return {ref,at:t=>lerp(vals,(t-s)/hop)/ref};
}
function vocalChoice(buf,rows,s,e,ls,hs,le,he,excluded){
 const A=voiceTrace(buf,ls-.16,hs+.20), B=voiceTrace(buf,le-.16,he+.20);
 if(Math.max(A.ref,B.ref)<.004)return null;
 // Evaluate the cut itself and the short buffer on the parts being kept.
 const seam=q=>{
  const out=.54*B.at(q.e)+.25*B.at(q.e-.06)+.21*B.at(q.e+.05);
  const into=.54*A.at(q.s)+.29*A.at(q.s-.04)+.17*A.at(q.s+.025);
  return .6*Math.max(out,into)+.4*(out+into)/2;
 };
 const distinct=q=>excluded.every(x=>Math.max(Math.abs(q.s-x.s),Math.abs(q.e-x.e))>.085);
 const near=excluded.length?Math.min(...excluded.map(seam)):seam({s,e});
 const byScore=rows.filter(distinct).map(q=>({q,v:seam(q)}))
  .filter(x=>x.v<.70&&x.v<=near-.11)
  .sort((x,y)=>(y.q.rhythmic*.24-1.8*y.v-.18*y.q.dist)-(x.q.rhythmic*.24-1.8*x.v-.18*x.q.dist));
 const best=byScore[0];
 return best?{s:best.q.s,e:best.q.e,crossfade:0,kind:'voice'}:null;
}
// Expanded search is opt-in. Leave the original, narrow suggestions intact.
function wideSeams(buf,s,e,a,b,startWidth=3,endWidth=3,options={}){
 if(e-s<1.2)return [];
 const width=x=>clamp(Number.isFinite(x)?x:3,.7,10);
 const ls=Math.max(a,s-width(startWidth)),hs=Math.min(b,s+width(startWidth));
 const le=Math.max(a,e-width(endWidth)),he=Math.min(b,e+width(endWidth));
 const ra=feature(buf,Math.max(a,ls-4),Math.min(b,hs+4));
 const rb=feature(buf,Math.max(a,le-4),Math.min(b,he+4));
 if(!ra||!rb)return [];
 const info=pickPeriod(periods(ra),periods(rb));if(!info)return [];
 const {period}=info, pa=profile(ra,s,period),pb=profile(rb,e,period);
 let sim=-1,lag=0;
 for(let k=-32;k<32;k++){
  let xy=0,xx=0,yy=0;
  pa.forEach((row,i)=>{for(let j=0;j<64;j++){
   const x=row[j],y=pb[i][mod(j+k,64)],w=i<2?1.25:1;
   xy+=w*x*y;xx+=w*x*x;yy+=w*y*y;
  }});
  const q=xx&&yy?xy/Math.sqrt(xx*yy):0;
  if(q>sim){sim=q;lag=k*period/64;}
 }
 if(sim<.23)return [];
 const onset=(f,t)=>[.012,.022,.032].reduce((x,h)=>Math.max(x,lerp(f.pulse,(t+h-f.from)/H)),0);
 const rows=[];
 for(let k=Math.ceil((le-hs-(e-s)-lag)/period);k<=Math.floor((he-ls-(e-s)-lag)/period);k++){
  const len=e-s+lag+k*period;if(len<1.2)continue;
  const lo=Math.max(ls,le-len),hi=Math.min(hs,he-len),offset=.02;
  // Keep one peak per neighborhood instead of scoring dozens of nearly identical cuts.
  let cellBest=null,cell=-1;
  for(let x=lo;x<=hi+1e-8;x+=.01){
   const y=x+len;
   const u=onset(ra,x),v=onset(rb,y);
   if(Math.min(u,v)<.48)continue;
   const dist=Math.abs(x-s)+Math.abs(y-e);
   const beats=Math.round(len/period);
   const rhythmic=.55*Math.min(u,v)+.12*Math.max(u,v)-.1*Math.abs(u-v)+(beats%4===0?.30:0);
   const sx=Math.max(ls,le-len,x-offset),sy=sx+len;
   const candidate={s:sx,e:sy,dist,rhythmic,k};
   const next=Math.floor((x-lo)/(period*.6));
   if(next!==cell){if(cellBest)rows.push(cellBest);cell=next;cellBest=null;}
   if(!cellBest||rhythmic>cellBest.rhythmic)cellBest=candidate;
  }
  if(cellBest)rows.push(cellBest);
 }
 if(!rows.length)return [];
 if(options.voiceOnly){
  const voice=vocalChoice(buf,rows,s,e,ls,hs,le,he,options.excluded||[]);
  return voice?[voice]:[];
 }
 const shortlist=new Set();
 for(const penalty of [1.12,.28]){
  const scored=rows.slice().sort((x,y)=>(y.rhythmic-penalty*y.dist)-(x.rhythmic-penalty*x.dist));
  for(const q of scored.slice(0,22))shortlist.add(q);
 }
 for(const q of new Map(rows.slice().sort((x,y)=>x.rhythmic-.45*x.dist-y.rhythmic+.45*y.dist).map(q=>[q.k,q])).values())shortlist.add(q);
 const cache=new Map();
 const chroma=t=>{
  const key=Math.round(t*20);
  if(!cache.has(key))cache.set(key,chromaAt(buf,key/20));
  return cache.get(key);
 };
 function phrase(q){
  let h=0,w=0,g=0,d=0;
  for(const j of [-4,-3.5,-3,-2.5,-2,-1.5,-1,-.5,.5,1,1.5,2,2.5,3,3.5,4]){
   const weight=1/(1+.36*Math.abs(j)),off=j*period;
   const u=q.s+off,v=q.e+off;
   if(u<a||v>b||v<a||u>b)continue;
   const A=chroma(u),B=chroma(v);
   h+=weight*A.reduce((n,m,i)=>n+m*B[i],0);w+=weight;
   const ru=onset(ra,u),rv=onset(rb,v);g+=weight*Math.abs(ru-rv);d+=weight*(ru+rv);
  }
  return (w?h/w:0)*6.3-(d?g/d:0)*1.25;
 }
 function score(q,penalty){return q.rhythmic+q.phrase-penalty*q.dist;}
 for(const q of shortlist)q.phrase=phrase(q);
 const ranked=Array.from(shortlist).sort((x,y)=>score(y,.95)-score(x,.95));
 const main=ranked[0], result=[];
 const distinct=(x,y)=>Math.max(Math.abs(x.s-y.s),Math.abs(x.e-y.e))>=period*.56;
 const make=(q,kind)=>({s:q.s,e:q.e,crossfade:0,kind,...(options.editorChoices?{period}:{})});
 if(options.editorChoices){
  const beats=q=>Math.round((q.e-q.s)/period);
  const grouped=ranked.filter(q=>distinct(q,main)&&beats(q)%4===0);
  const flowScore=q=>q.phrase+.52*q.rhythmic-.31*q.dist;
  const alternate=(grouped.length?grouped:ranked.filter(q=>distinct(q,main)))
   .sort((x,y)=>flowScore(y)-flowScore(x))[0];
  const editor=[make(main,'near')];
  if(alternate)editor.push(make(alternate,'flow'));
  if(options.includeVoice){
   const choice=vocalChoice(buf,rows,s,e,ls,hs,le,he,editor);
   if(choice)editor.push({...choice,period});
  }
  return editor;
 }
 result.push(make(main,'near'));
 const flowing=ranked.filter(q=>distinct(q,main)&&q.phrase>main.phrase+.12)
   .sort((x,y)=>(y.phrase+.32*y.rhythmic-.20*y.dist)-(x.phrase+.32*x.rhythmic-.20*x.dist))[0];
 if(flowing)result.push(make(flowing,'flow'));
 const early=rows.filter(q=>Math.abs(q.s-main.s+period)<.13&&Math.abs(q.e-main.e+period)<.13)
   .filter(q=>result.every(v=>distinct(q,v))).map(q=>({...q,phrase:phrase(q)}))
   .sort((x,y)=>score(y,.28)-score(x,.28))[0];
 if(early&&early.phrase>=main.phrase-.8&&early.rhythmic>=main.rhythmic-1.2)result.push(make(early,'early'));
 const voice=vocalChoice(buf,rows,s,e,ls,hs,le,he,result);
 if(voice)result.splice(1,0,voice);
 if(result.length>3)result.length=3;
 return result;
}
g.OtoRhythm={seams:rhythmSeams,wideSeams};
})(globalThis);
