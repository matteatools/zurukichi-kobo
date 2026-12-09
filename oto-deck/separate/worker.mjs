import {createSeparator} from './mdx.mjs';

const SR=44100, partition=24*SR, context=2*SR;
const sizes=[17000000,17000000,17000000,15759214];
const digest='ce74ef3b6a6024ce44211a07be9cf8bc6d87728cc852a68ab34eb8e58cde9c8b';
let model,total,offset,rateBusy=false;
const send=(type,args={})=>postMessage({type,...args});
async function getModel(){
 if(model)return model;
 const bytes=new Uint8Array(sizes.reduce((a,b)=>a+b,0));
 let at=0;
 for(const [i,size] of sizes.entries()){
  const req=await fetch(new URL('kim-'+i,import.meta.url),{cache:'force-cache'});
  if(!req.ok)throw Error('分離モデルを読み込めませんでした。通信を確認して、もう一度お試しください。');
  const part=new Uint8Array(await req.arrayBuffer());
  if(part.length!==size)throw Error('分離モデルの一部を読み込めませんでした。');
  bytes.set(part,at);at+=size;send('model',{percent:Math.round(100*at/bytes.length)});
 }
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
 if(hash!==digest)throw Error('分離モデルの確認に失敗しました。');
 const engine=createSeparator('Kim_Vocal_2',{
  common:{logLevel:'error',onProgress(p){if(p.stage==='demixing'&&total) send('progress',{percent:Math.min(99,Math.floor((offset+p.fraction*Math.min(partition,total-offset))*100/total))});}},
  mdx:{executionProviders:['wasm']}
 });
 engine.modelPath=bytes;
 await engine.loadModel();
 // The session owns the loaded weights after initialization.
 engine.modelPath=null;
 model=engine;return model;
}
function pcm(pair,a,b){
 const bytes=new Uint8Array((b-a)*4),v=new DataView(bytes.buffer);
 for(let i=a,k=0;i<b;i++)for(let ch=0;ch<2;ch++,k+=2){
  const z=Math.min(1,Math.max(-1,pair[ch][i]));
  v.setInt16(k,Math.round(z*(z<0?32768:32767)),true);
 }
 return bytes;
}
function wav(chunks,n){
 const h=new ArrayBuffer(44),v=new DataView(h),str=(at,s)=>[...s].forEach((c,i)=>v.setUint8(at+i,c.charCodeAt(0)));
 str(0,'RIFF');v.setUint32(4,36+n*4,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);
 v.setUint16(20,1,true);v.setUint16(22,2,true);v.setUint32(24,SR,true);v.setUint32(28,SR*4,true);v.setUint16(32,4,true);v.setUint16(34,16,true);
 str(36,'data');v.setUint32(40,n*4,true);return new Blob([h,...chunks],{type:'audio/wav'});
}
onmessage=async ({data})=>{
 if(data.type!=='separate'||rateBusy)return;
 rateBusy=true;
 try{
  const {left,right}=data;
  if(left.length!==right.length||left.length<4410||left.length>SR*600)throw Error('収録時間が0.1秒以上・10分以内の曲を使ってください。');
  total=left.length;offset=0;send('preparing');const engine=await getModel();
  const output=[[],[]];
  send('progress',{percent:0});
  for(offset=0;offset<total;offset+=partition){
   const end=Math.min(total,offset+partition);
   const a=Math.max(0,offset-context),b=Math.min(total,end+context);
   const separated=await engine.splitPCM([left.slice(a,b),right.slice(a,b)]);
   for(let k=0;k<2;k++)output[k].push(pcm(separated[k],offset-a,end-a));
  }
  send('done',{instrumental:wav(output[0],total),vocals:wav(output[1],total)});
 }catch(e){send('error',{message:e?.message||'音源を分けられませんでした。'});}
 finally{total=0;rateBusy=false;}
};
