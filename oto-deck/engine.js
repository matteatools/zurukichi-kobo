(function(g){
'use strict';
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const repeatBlendMax=3;
// Repeats default to a time-preserving splice rather than mixing two musical phrases.
const repeatBlend=r=>Number.isFinite(r?.crossfade)?clamp(r.crossfade,0,repeatBlendMax):0;
const seamFade=.005;
const seg=(id,a,b)=>({id,a,b,x:0,ins:0,outs:0,level:1});
// Find a nearby zero crossing, preferring a crossing quiet in both stereo channels.
function zeroCross(buffer,t,lo,hi){
 const sr=buffer.sampleRate;if(!Number.isFinite(sr)||hi<lo)return t;
 const l=buffer.getChannelData(0), r=buffer.numberOfChannels>1?buffer.getChannelData(1):l;
 const window=.006, start=Math.max(1,Math.ceil(Math.max(lo,t-window)*sr));
 const last=Math.min(l.length-1,Math.floor(Math.min(hi,t+window)*sr));
 let best=t,score=Infinity;
 for(let i=start;i<=last;i++){
  const prev=l[i-1]+r[i-1], now=l[i]+r[i];
  if((prev>0&&now>0)||(prev<0&&now<0))continue;
  const frac=prev===now?1:clamp(prev/(prev-now),0,1);
  const at=(i-1+frac)/sr;if(at<lo||at>hi||Math.abs(at-t)>window)continue;
  const lv=l[i-1]+(l[i]-l[i-1])*frac,rv=r[i-1]+(r[i]-r[i-1])*frac;
  const merit=Math.abs(at-t)/window*.15+Math.max(Math.abs(lv),Math.abs(rv));
  if(merit<score){score=merit;best=at;}
 }
 return best;
}
// Keep the marked boundaries separate from the actual playback range.
const fadeMode=c=>c.fadeMode==='inner'||c.fadeMode==='outer'?c.fadeMode:
 (c.fadeIn||c.fadeOut?'inner':'outer'); // Saved edits from older versions keep their sound.
function fadeEdges(c,d){
 const a=clamp(c.a,0,d),b=clamp(c.b,a,d),outer=fadeMode(c)==='outer';
 const fi=clamp(c.fadeIn||0,0,30),fo=clamp(c.fadeOut||0,0,30);
 return outer
  ?{a:Math.max(0,a-fi),b:Math.min(d,b+fo),fi:Math.min(a,fi),fo:Math.min(d-b,fo)}
  :{a,b,fi,fo};
}
function previewStart(duration,from,naturalEnd=false){
 if(naturalEnd)return 0;
 const at=clamp(from,0,duration);
 return duration-at<.015?Math.max(0,duration-.25):at;
}
function sourceToPreview(parts,sourceAt,near){
 let distance=Infinity, timelineDistance=Infinity, result=0;
 for(const p of parts){
  const source=clamp(sourceAt,p.a,p.b), at=p.t+source-p.a;
  const d=Math.abs(sourceAt-source), t=Math.abs(near-at);
  if(d<distance-1e-8||(Math.abs(d-distance)<1e-8&&t<timelineDistance)){
   distance=d;timelineDistance=t;result=at;
  }
 }
 return result;
}
function plan(clips,sources){
 const out=[];
 for(const c of clips){
  const first=out.length, source=sources.get(c.id), d=source.duration;
  const edges=fadeEdges(c,d), {a,b}=edges, outer=fadeMode(c)==='outer';
  const r=c.repeat;
  if(r && r.s>=c.a && r.e<=c.b && r.e-r.s>=.25-1e-8){
   const manual=repeatBlend(r);
   const s=manual?zeroCross(source,r.s,c.a,Math.max(c.a,r.e-.25)):r.s;
   const e=manual?zeroCross(source,r.e,Math.min(c.b,s+.25),c.b):r.e;
   const edge=Math.min(manual,(e-s)/4);
   // Manual overlap retains its preroll behavior. A zero-length overlap keeps the exact beat spacing.
   const head=edge?zeroCross(source,Math.max(c.a,s-edge),c.a,s):s;
   out.push(seg(c.id,a,e));
   for(let i=1;i<r.n;i++){
    const last=i===r.n-1;
    const z=seg(c.id,head,last?b:e);
    z.x=edge;
    if(edge){
     z.level=clamp(r.level||1,.85,1.15);
     z.relax=z.level!==1?Math.min(.25,(z.b-z.a)/3):0;
    }else{
     const prev=out.at(-1);
     prev.seamOut=Math.min(seamFade,(prev.b-prev.a)/4);
     z.seamIn=Math.min(seamFade,(z.b-z.a)/4);
     const mode=r.detail;
     if(mode==='side'&&source.numberOfChannels>1||mode==='backing'&&sources.has(r.backingId)){
      const stem=mode==='backing'?sources.get(r.backingId):source;
      const w=Math.min(clamp(Number(r.detailSeconds)||.10,.02,.50)/2,s-c.a,c.b-e,stem.duration-e,(prev.b-prev.a)/4,(z.b-z.a)/4);
      if(w>=.004)z.seamDetail={mode,w,backingId:mode==='backing'?r.backingId:c.id,left:e,right:s,out:prev.seamOut,in:z.seamIn};
     }
    }
    out.push(z);
   }
  } else out.push(seg(c.id,a,b));
  // Older work stored only the overlap. Preserve that sound on load.
  const join=c.join==='gap'||c.join==='cut'||c.join==='cross'?c.join:(c.overlap>0?'cross':'cut');
  const overlap=join==='cross'?clamp(Number(c.overlap)||0,0,30):0;
  if(first&&overlap>0){
   const prev=out[first-1], next=out[first], prevSource=sources.get(prev.id);
   const prevRoom=Math.min(.006,(prev.b-prev.a)*.12), nextRoom=Math.min(.006,(next.b-next.a)*.12);
   prev.b=zeroCross(prevSource,prev.b,prev.b-prevRoom,prev.b);
   next.a=zeroCross(source,next.a,next.a,next.a+nextRoom);
  }
  out[first].x=first?Math.min(overlap,(out[first].b-out[first].a)*.48,(out[first-1].b-out[first-1].a)*.48):0;
  out[first].gap=first&&join==='gap'?clamp(Number(c.gap)||0,0,30):0;
  const start=out[first], last=out.at(-1);
  start.ins=start.x?0:(outer?Math.max(0,c.a-start.a):Math.min(edges.fi,(start.b-start.a)*.48));
  last.outs=outer?Math.max(0,last.b-c.b):Math.min(edges.fo,(last.b-last.a)*.48);
 }
 let end=0;
 out.forEach((p,i)=>{
  p.t=end-p.x+(p.gap||0); end=p.t+p.b-p.a;
  if(p.x){out[i-1].xf=p.x;out[i-1].outs=0;}
 });
 return {parts:out,duration:end};
}
function features(data,rate,origin,hop=.012){
 return function(t){
  const idx=Math.round((origin+t)*rate), N=Math.round(rate*hop), step=Math.max(1,Math.floor(rate/6000));
  let rms=0,hf=0,slow=0,last=0,count=0;
  for(let i=Math.max(0,idx-N);i<Math.min(data.length,idx+N);i+=step){
   const v=data[i]; rms+=v*v; hf+=(v-last)**2; slow+=(v+(data[i-step]||0))**2; last=v; count++;
  }
  return count?[Math.sqrt(rms/count),Math.sqrt(hf/count),Math.sqrt(slow/count)]:[0,0,0];
 };
}
function candidates(buffer,s,e,a,b){
 const f=features(buffer.getChannelData(0),buffer.sampleRate,0), opts=[], cache=new Map(), hop=.012;
 const F=t=>{const k=Math.round(t/hop);if(!cache.has(k))cache.set(k,f(k*hop));return cache.get(k);};
 const interval=.31;
 // Compare energy and high-frequency contours across the seam, not just loud peaks.
 for(let i=-21;i<=21;i++)for(let j=-21;j<=21;j++){
  const p=s+i*hop,q=e+j*hop;
  if(p<a || q>b || q-p<.30)continue;
  let flux=0,match=0,weight=0,energyP=0,energyQ=0;
  for(let z=-20;z<=20;z++){
   if(p+(z-1)*hop<a||q+(z-1)*hop<a||p+z*hop>b||q+z*hop>b)continue;
   const P=F(p+z*hop),Q=F(q+z*hop),P0=F(p+(z-1)*hop),Q0=F(q+(z-1)*hop);
   const w=1-Math.abs(z)/28;
   match+=w*(.65*Math.abs(Math.log((.022+P[0])/(.022+Q[0])))+.25*Math.abs(Math.log((.014+P[1])/(.014+Q[1]))));
   flux+=w*Math.abs(Math.log((.02+P[1])/(.02+P0[1]))-Math.log((.02+Q[1])/(.02+Q0[1])));
   energyP+=w*P[0];energyQ+=w*Q[0];weight+=w;
  }
  if(weight<2)continue;
  const local=(F(p-.024)[0]+F(q-.024)[0])/2;
  const score=(match+.82*flux)/weight+.30*(Math.abs(p-s)+Math.abs(q-e))/interval+.15*local;
  opts.push({s:p,e:q,score,blend:local>.18?.032:.075,level:clamp((energyQ+.1)/(energyP+.1),.90,1.10)});
 }
 opts.sort((a,b)=>a.score-b.score);
 const result=[];
 for(const o of opts){if(result.every(p=>Math.abs(p.s-o.s)+Math.abs(p.e-o.e)>=.072))result.push(o);if(result.length>=3)break;}
 return result.length?result:[{s,e,blend:0,level:1}];
}
// Rebuild only the backing component around a repeat seam. It is added as a small
// correction to the ordinary splice; the rest and the seam timestamp stay untouched.
function seamCorrection(detail,buffer,L,R,sr,first=0){
 const {w,mode,left,right}=detail, size=Math.max(1,Math.round(w*2*sr));
 const f=buffer.sampleRate, l=buffer.getChannelData(0),r=buffer.numberOfChannels>1?buffer.getChannelData(1):l;
 const get=(a,t)=>{const x=t*f,i=Math.floor(x),b=a[i]||0;return b+((a[i+1]||0)-b)*(x-i);};
 for(let i=0;i<L.length&&first+i<size;i++){
  const dt=(first+i)/sr-w, frac=clamp((dt+w)/(2*w),0,1), mix=frac*frac*(3-2*frac);
  const prior=dt<0, base=prior?clamp(-dt/detail.out,0,1):clamp(dt/detail.in,0,1);
  const l1=get(l,left+dt),r1=get(r,left+dt),l2=get(l,right+dt),r2=get(r,right+dt);
  if(mode==='side'){
   const a=(l1-r1)*.5,b=(l2-r2)*.5,delta=a+(b-a)*mix-(prior?a:b)*base;
   L[i]=delta;R[i]=-delta;
  }else{
   L[i]=l1+(l2-l1)*mix-(prior?l1:l2)*base;
   R[i]=r1+(r2-r1)*mix-(prior?r1:r2)*base;
  }
 }
}
function schedule(ctx,parts,source,from,length,when=ctx.currentTime+.04){
 const until=from+length, nodes=[];
 const ceiling=v=>Math.max(0,v);
 for(const p of parts){
  if(p.seamDetail){
   const detail=p.seamDetail,stem=source.get(detail.backingId),rate=ctx.sampleRate,origin=p.t-detail.w;
   const first=Math.max(0,Math.ceil((from-origin)*rate-1e-7));
   const last=Math.min(Math.round(detail.w*2*rate),Math.floor((until-origin)*rate+1e-7));
   if(stem&&last>first){
    const buffer=ctx.createBuffer(2,last-first,rate);
    seamCorrection(detail,stem,buffer.getChannelData(0),buffer.getChannelData(1),rate,first);
    const node=ctx.createBufferSource(),gain=ctx.createGain();node.buffer=buffer;
    gain.gain.value=Number.isFinite(p.masterGain)?p.masterGain:1;
    node.connect(gain);gain.connect(ctx.destination);node.start(when+Math.max(0,origin+first/rate-from));nodes.push(node);
   }
  }
  const d=p.b-p.a, st=Math.max(p.t,from), en=Math.min(p.t+d,until);
  if(en-st<1/ctx.sampleRate)continue;
  const at=when+st-from;
  const n=ctx.createBufferSource(), gain=ctx.createGain();n.buffer=source.get(p.id);
  const local=st-p.t, finish=en-p.t;
  // Raw source and trim previews omit gain metadata; play them at unity gain.
  const level=Number.isFinite(p.level)?p.level:1;
  const fi=p.x||p.ins||p.seamIn||0, fo=p.xf||p.outs||p.seamOut||0;
  const amp=t=>{
   const w=(fi?clamp(t/fi,0,1):1)*(fo?clamp((d-t)/fo,0,1):1);
   return w*(Number.isFinite(p.masterGain)?p.masterGain:1)*(p.relax?1+(level-1)*clamp(1-t/p.relax,0,1):level);
  };
  gain.gain.setValueAtTime(amp(local),at);
  const ramps=[fi,d-fo,p.relax||0,finish];
  // The short automatic correction can overlap the crossfade; sample intermediate ramps.
  if(p.relax) for(let x=.01;x<p.relax;x+=.01)ramps.push(x);
  ramps.sort((a,b)=>a-b);
  let prev=local;
  for(const t of ramps)if(t>prev+1e-8&&t<=finish){gain.gain.linearRampToValueAtTime(amp(t),at+ceiling(t-local));prev=t;}
  n.connect(gain);gain.connect(ctx.destination);n.start(at,p.a+local,en-st);nodes.push(n);
 }
 return nodes;
}
function wavHeader(n,sr,channels=2){
 const bytes=n*channels*2, v=new DataView(new ArrayBuffer(44));
 const str=(at,x)=>[...x].forEach((k,i)=>v.setUint8(i+at,k.charCodeAt(0)));
 str(0,'RIFF');v.setUint32(4,36+bytes,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,channels,true);v.setUint32(24,sr,true);v.setUint32(28,sr*channels*2,true);v.setUint16(32,channels*2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,bytes,true);return v.buffer;
}
function pcm(x){return Math.round(clamp(x,-1,1)*(x<0?32768:32767));}
function makeLegacyDemo(ctx){
 const sr=ctx.sampleRate, d=24, buf=ctx.createBuffer(2,sr*d,sr);
 const pitches=[261.63,293.66,329.63,392,440,392,329.63,293.66];
 for(let ch=0;ch<2;ch++){
  const out=buf.getChannelData(ch);
  for(let i=0;i<out.length;i++){
   const t=i/sr, u=t%.5, k=Math.floor(t/.5), group=Math.floor(k/16), hz=pitches[(k+(group===2?2:0))%8], amp=Math.min(1,u/.024)*Math.min(1,(.5-u)/.095);
   const wobble=.9+.1*Math.sin(t*6);
   const beat=Math.sin(2*Math.PI*(52*u+3.5*(1-Math.exp(-u*55))))*Math.exp(-u*20)*.17;
   out[i]=(Math.sin(2*Math.PI*hz*u+ch*.2)*.18+Math.sin(2*Math.PI*hz*2*u)*.04)*amp*wobble+beat;
  }
 }
 return buf;
}
// A new instrumental arrangement of the familiar public-domain melody.
const demoChorus=Object.freeze({s:18,e:34});
function makeDemo(ctx){
 const sr=ctx.sampleRate, beat=.5, out=ctx.createBuffer(2,sr*38,sr);
 const channels=[out.getChannelData(0),out.getChannelData(1)], tau=2*Math.PI;
 function tone(b,beats,midi,amp,timbre,pan=0){
  const start=Math.round(b*beat*sr), length=Math.min(Math.floor(beats*beat*sr),out.length-start);
  const hz=440*2**((midi-69)/12);
  for(let i=0;i<length;i++){
   const t=i/sr, edge=Math.min(1,i/(.010*sr),(length-i)/(.045*sr));
   const phase=tau*hz*t, pure=Math.sin(phase);
   let v=0;
   if(timbre==='bell')v=(pure+.26*Math.sin(phase*2.01)*Math.exp(-7*t)+.12*Math.sin(phase*3.72)*Math.exp(-15*t))*Math.exp(-3.5*t);
   else if(timbre==='keys')v=(pure+.24*Math.sin(2*phase)+.075*Math.sin(3*phase))*Math.exp(-1.7*t);
   else v=(pure+.12*Math.sin(2*phase))*(.65+.35*Math.exp(-5*t));
   const x=amp*edge*v;channels[0][start+i]+=x*(1-pan*.25);channels[1][start+i]+=x*(1+pan*.25);
  }
 }
 function phrase(at,notes,timbre,amp){for(const [pitch,len] of notes){tone(at,len*(timbre==='bell'?.96:.92),pitch,amp,timbre);at+=len;}}
 const verse=[
  [[67,1],[64,1],[62,1],[60,1]],[[67,3],[67,1]],[[67,1],[64,1],[62,1],[60,1]],[[69,4]],
  [[69,1],[65,1],[64,1],[62,1]],[[71,4]],[[67,1],[67,1],[65,1],[62,1]],[[64,2],[60,2]]
 ];
 const hook=[
  [[64,1],[64,1],[64,2]],[[64,1],[64,1],[64,2]],[[64,1],[67,1],[60,1.5],[62,.5]],[[64,4]],
  [[65,1],[65,1],[65,1.5],[65,.5]],[[65,1],[64,1],[64,1],[64,.5],[64,.5]],[[67,1],[67,1],[65,1],[62,1]],[[60,4]]
 ];
 const chords={C:[48,55,60,64,67],F:[41,53,57,60,65],G:[43,55,59,62,67],D:[45,57,60,64,69]};
 const harmony=['C','C','C','C','F','G','G','G','C','C','C','C','C','F','C','G','C','C','C'];
 for(let bar=0;bar<19;bar++){
  const at=bar*4, big=bar>=9&&bar<17, chord=chords[harmony[bar]];
  for(let j=0;j<4;j++){
   tone(at+j,.78,j%2===0?chord[0]:chord[1],big?.105:.069,'bass',-.1);
   if(j%2===1)for(const p of chord.slice(2))tone(at+j,.7,p,big?.046:.025,'keys',-.75);
   if(big){tone(at+j+.5,.24,91,.025,'bell',.85);if(j%2===0)tone(at+j,.28,84,.037,'bell',-.8);}
  }
 }
 phrase(0,[[60,1],[64,1],[67,1],[72,1]],'keys',.21);
 verse.forEach((bar,i)=>phrase(4+i*4,bar,'keys',.23));
 hook.forEach((bar,i)=>{phrase(36+i*4,bar,'keys',.26);phrase(36+i*4,bar.map(([p,l])=>[p+12,l]),'bell',.14);});
 phrase(68,[[72,1],[67,1],[64,1],[60,3]],'keys',.24);
 for(const p of [60,64,67,72])tone(72,4,p,.05,'bell',.55);
 return out;
}
g.Oto={seamCorrection,clamp,zeroCross,previewStart,sourceToPreview,fadeMode,fadeEdges,repeatBlend,repeatBlendMax,plan,candidates,schedule,wavHeader,pcm,makeDemo,makeLegacyDemo,demoChorus};
})(globalThis);
