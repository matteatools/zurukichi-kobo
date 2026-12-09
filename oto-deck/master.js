/* Stereo, bounded-memory output finishing. */
(function(g){
'use strict';
const speed=v=>[.90,.95,1,1.05,1.10].includes(Number(v))?Number(v):1;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
// Estimate active (rather than silence-diluted) level on the retained source section.
function level(buf,a,b){
 const sr=buf.sampleRate,L=buf.getChannelData(0),R=buf.numberOfChannels>1?buf.getChannelData(1):L;
 const x=Math.max(0,Math.floor(a*sr)),y=Math.min(L.length,Math.ceil(b*sr)), n=y-x;
 if(n<sr*.07)return null;
 let peak=0;
 for(let i=x;i<y;i++)peak=Math.max(peak,Math.abs(L[i]),Math.abs(R[i]));
 const frame=Math.floor(sr*.16), stride=Math.max(1,Math.round(sr/4000)), jump=Math.max(frame,Math.ceil(n/420)), coeff=Math.exp(-2*Math.PI*72*stride/sr), energies=[];
 for(let start=x;start<y;start+=jump){
  let l=L[start],r=R[start],sum=0,ct=0;
  for(let i=start;i<Math.min(y,start+frame);i+=stride){
   l+=(1-coeff)*(L[i]-l);r+=(1-coeff)*(R[i]-r);
   sum+=((L[i]-l)**2+(R[i]-r)**2)*.5;ct++;
  }
  if(ct>=10)energies.push(sum/ct);
 }
 const max=Math.max(0,...energies), gate=Math.max(1e-6,max*.0126), active=energies.filter(v=>v>=gate);
 if(!active.length)return null;
 // Use the middle active window, not the loudest peak or a silence-diluted average.
 active.sort((l,r)=>l-r);
 const mid=(active.length-1)/2;
 return {rms:Math.sqrt((active[Math.floor(mid)]+active[Math.ceil(mid)])/2),peak};
}
function matchedGains(entries){
 const loud=entries.filter(e=>e&&e.rms>0);
 if(loud.length<2)return entries.map(()=>1);
 const db=loud.map(x=>Math.log(x.rms)).sort((a,b)=>a-b), i=(db.length-1)/2;
 const center=Math.exp((db[Math.floor(i)]+db[Math.ceil(i)])/2);
 // A peak in any track lowers the common target, not that track alone.
 // Bound boost to avoid amplifying a very faint recording excessively.
 const target=Math.min(center,...loud.map(e=>Math.min(e.rms*8,e.peak>0?.96*e.rms/e.peak:Infinity)));
 return entries.map(e=>e&&e.rms>0?target/e.rms:1);
}
// Windowed waveform overlap, stereo channels always use the same time offset.
function stretch({L,R,offset,sourceLength,start,length,rate,sr}){
 const out=[new Float32Array(length),new Float32Array(length)];
 const hop=Math.round(sr*.024), search=Math.round(sr*.008), stride=Math.max(1,Math.round(sr/5500)), reset=64;
 const i0=Math.floor(start/hop), last=Math.floor((start+length-1)/hop);
 const anchor=Math.floor(Math.max(0,i0-1)/reset)*reset;
 const get=(x,i)=>x[i-offset]||0;
 const mono=i=>(get(L,i)+get(R,i))*.5;
 const correlation=(p,q)=>{
  let xy=0,xx=0,yy=0;
  for(let j=0;j<hop;j+=stride*2){
   const x=mono(p+j),y=mono(q+j);xy+=x*y;xx+=x*x;yy+=y*y;
  }
  return xx*yy>1e-11?xy/Math.sqrt(xx*yy):0;
 };
 let previous=0;
 for(let grain=anchor;grain<=last;grain++){
  const at=grain*hop, expected=Math.round(at*rate);
  let source=expected;
  if(grain%reset!==0&&expected>search&&expected<sourceLength-hop-search){
   const target=previous+hop;let highest=correlation(target,expected);
   for(let d=-search;d<=search;d+=Math.max(2,stride)){
    const sc=correlation(target,expected+d)-.045*Math.abs(d)/search;
    if(sc>highest){highest=sc;source=expected+d;}
   }
  }
  const channels=[L,R];
  for(let ct=0;ct<2;ct++){
   const data=channels[ct], dst=out[ct];
   for(let j=Math.max(0,start-at);j<Math.min(hop,start+length-at);j++){
    const w=.5-.5*Math.cos(Math.PI*j/hop);
    const next=get(data,source+j), prior=grain?get(data,previous+hop+j):next;
    dst[at+j-start]=prior+(next-prior)*w;
   }
  }
  previous=source;
 }
 return out;
}
function windowFor(start,length,rate,sr,sourceLength){
 const hop=Math.round(sr*.024), reset=64, anchor=Math.floor(Math.max(0,Math.floor(start/hop)-1)/reset)*reset*hop;
 const offset=Math.max(0,Math.floor(anchor*rate-sr*.016));
 const end=Math.min(sourceLength,Math.ceil((start+length)*rate+sr*.09));
 return {offset,end};
}
g.OtoMaster={speed,level,matchedGains,stretch,windowFor};
})(globalThis);
