'use strict';
const $=id=>document.getElementById(id), O=globalThis.Oto, M=globalThis.OtoMaster, sr=44100;
const defaultMaster=()=>({rate:1,match:false});
let mastering=defaultMaster();const levelCache=new Map();
let ctx, clips=[], sources=new Map(), raw=new Map(), peaks=new Map(), active=0, seq=0, history=[];
let fadeBands=null;
let pos=0, mixPos=0, draft=null, ideas=[], playState=null, running=false, raf=0, playbackRequest=0, repeatPos=0, clipPos=0, playbackIntent=null;
const scrubbers={}, ended=new Set();
$('draftListen').onclick=()=>$('trimPreview').click();
const views={cut:["viewCut","cutPanel"],join:["viewJoin","joinPanel"],repeat:["viewRepeat","repeat"]};
let deskView="cut";
function setDeskView(view){
 if(deskView!==view){
  if(draft){notice("繰り返す範囲を反映するか、範囲選びをやめてから切り替えられます。");$("applyExact").focus({preventScroll:true});return;}
  stop();
  notice();
  $("finish").open=false;
 }
 deskView=view; paintDeskView(); draw();
}
function paintDeskView(){
 $("editor").dataset.view=deskView;
 for(const [view,[btn,panel]] of Object.entries(views)){
  $(btn).setAttribute("aria-pressed",String(view===deskView));
  $(panel).hidden=view!==deskView;
 }
 $("rangeKeys").hidden=deskView!=="cut"&&!draft;
}
for(const [view,[btn]] of Object.entries(views)) $(btn).onclick=()=>setDeskView(view);
for(const id of ["finish","projectMenu","speedMenu"]){
 document.addEventListener("click",e=>{const d=$(id);if(d.open&&!d.contains(e.target))d.open=false;});
 document.addEventListener("keydown",e=>{const d=$(id);if(e.key==="Escape"&&d.open){d.open=false;d.querySelector("summary").focus();}});
}
const tformat=(s)=>{s=Math.max(0,s); const k=Math.round(s*10);return Math.floor(k/600)+':'+String(Math.floor(k/10)%60).padStart(2,'0')+'.'+k%10;};
const stampMs=(s)=>{const ms=Math.round(Math.max(0,s)*1000);return Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0');};
const clone=v=>JSON.parse(JSON.stringify(v)), num=(id)=>$(id).valueAsNumber, val=(x)=>Number(x.toFixed(3));
const current=()=>clips[active];
const dur=(c=current())=>sources.get(c.id).duration;
const mix=(list=clips)=>O.plan(list,sources);
function masterModel(){
 const m=mix();const rate=mastering.rate, sourceDuration=m.duration;
 if(mastering.match&&clips.length>1){
  const entries=clips.map(c=>{
   const src=sources.get(c.id), edges=O.fadeEdges(c,src.duration);
   const key=[c.id,edges.a,edges.b].join('|');
   if(!levelCache.has(key)){
    if(levelCache.size>=80)levelCache.delete(levelCache.keys().next().value);
    levelCache.set(key,M.level(src,edges.a,edges.b));
   }
   return levelCache.get(key);
  });
  const values=M.matchedGains(entries),gains=new Map(clips.map((c,i)=>[c.id,values[i]]));
  for(const part of m.parts)part.masterGain=gains.get(part.id);
 }
 return {...m,rate,sourceDuration,duration:sourceDuration/rate};
}
function syncMaster(reset=false){
 const m=masterModel();
 setText('total','合計 '+tformat(m.duration));$('mixPos').max=m.duration;
 setMixPosition(reset?0:O.clamp(mixPos,0,m.duration));
 $('mixSpeed').value=String(mastering.rate);
 setText('speedText',mastering.rate===1?'速さ':'速さ '+Math.round(mastering.rate*100)+'%');
 $('matchVolume').setAttribute('aria-pressed',String(mastering.match));
 setText('matchVolumeHint',mastering.match?'オン：つなぎ目の試聴・完成版に反映':'それぞれの曲の普段の音量を近づけます。');
 $('matchVolumeWrap').hidden=clips.length<2;
 $('joinHelp').hidden=clips.length>1;
}
function notice(message=''){const el=$('alert'); el.hidden=!message;el.textContent=message;}
const setText=(id,value)=>{$(id).textContent=value;};
function node(tag,text,cls,fn){const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;if(fn){n.type='button';n.addEventListener('click',fn);}return n;}
const button=(text,fn,style='plain')=>node('button',text,'button '+style+' compact',fn);
async function audio(){if(!ctx){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw Error('このブラウザーでは再生できません。ChromeまたはEdgeでお試しください。');ctx=new AC({sampleRate:sr});}await ctx.resume();return ctx;}
function remember(){history.push({clips:clone(clips),active,mastering:{...mastering}});if(history.length>35)history.shift();}
function changed(fn){remember();stop();mixPos=0;repeatPos=0;clipPos=0;fn();update();}
function switchTo(i){stop();repeatPos=0;clipPos=0;active=i;draft=null;ideas=[];pos=current()?.a||0;update();}
function add(buf,blob,name){const id='c'+(++seq);sources.set(id,buf);raw.set(id,blob);clips.push({id,name,a:0,b:buf.duration,fadeIn:0,fadeOut:0,fadeMode:'outer',join:'cut',overlap:.7,gap:2});if(clips.length===1)active=0;}
async function readFiles(files){if(!files.length||running)return;running=true; notice();let errors=[];const prev=clips.length;try{await audio();remember();for(const f of files){try{add(await ctx.decodeAudioData(await f.arrayBuffer()),f,f.name.replace(/\.[^.]+$/,''));}catch{errors.push(f.name);}}if(clips.length>prev){switchTo(prev);if(prev===0)history=[];}else history.pop();}catch(e){notice(e.message);}finally{running=false;$('files').value='';if(errors.length)notice('読み込めなかった音源：'+errors.join('、')+'。MP3かWAVをお試しください。');}}
$('files').onchange=e=>readFiles(Array.from(e.target.files));
$('add').onclick=()=>{if(!running)$('files').click();};
const scope=$('dropScope');
scope.ondragover=e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();scope.classList.add('dropReady');}};
scope.ondragleave=e=>{if(!scope.contains(e.relatedTarget))scope.classList.remove('dropReady');};
scope.ondrop=e=>{e.preventDefault();scope.classList.remove('dropReady');readFiles(Array.from(e.dataTransfer.files));};
$('undo').onclick=()=>{const h=history.pop();if(!h)return;clips=h.clips;mastering=h.mastering??defaultMaster();switchTo(h.active);};
$('new').onclick=()=>{if(running)return;if(!current()||!confirm('今の編集を閉じて、新しく作りますか？'))return;stop();repeatPos=0;clips=[];sources.clear();raw.clear();peaks.clear();levelCache.clear();mastering=defaultMaster();history=[];draft=null;ideas=[];pos=0;mixPos=0;notice();deskView='cut';update();$('add').focus({preventScroll:true});};
function waveValues(c){
 if(peaks.has(c.id))return peaks.get(c.id);
 const src=sources.get(c.id), l=src.getChannelData(0),r=src.numberOfChannels>1?src.getChannelData(1):l;
 const bins=Math.min(1500,l.length), peak=new Float32Array(bins), rms=new Float32Array(bins);
 for(let k=0;k<bins;k++){
  const lo=Math.floor(k*l.length/bins), hi=Math.floor((k+1)*l.length/bins),step=Math.max(1,Math.floor((hi-lo)/220));
  let top=0,sum=0,n=0;
  for(let j=lo;j<hi;j+=step){top=Math.max(top,Math.abs(l[j]),Math.abs(r[j]));sum+=(l[j]*l[j]+r[j]*r[j])/2;n++;}
  peak[k]=top;rms[k]=Math.sqrt(sum/Math.max(1,n));
 }
 const ordered=rms.slice().sort(), scale=Math.max(.055,ordered[Math.floor((bins-1)*.96)]||0);
 const data={peak,rms,scale};peaks.set(c.id,data);return data;
}
function draw(){
 const c=current();if(!c)return;
 const canvas=$('wave'), rect=canvas.getBoundingClientRect(), w=rect.width,h=rect.height;
 if(!w||!h)return;
 const dpr=Math.min(devicePixelRatio||1,2); const W=Math.round(w*dpr),H=Math.round(h*dpr);
 if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;}
 const brush=canvas.getContext('2d');brush.setTransform(dpr,0,0,dpr,0,0);
 brush.clearRect(0,0,w,h);const d=dur(), a=draft?.s??c.a,b=draft?.e??c.b;
 const X=t=>t*w/d;
 brush.fillStyle=draft?'#492e48':'#3b3856';brush.fillRect(X(a),0,X(b)-X(a),h);
 brush.lineWidth=1; brush.strokeStyle='#645774';brush.beginPath();
 for(let i=1;i<8;i++){brush.moveTo(w*i/8,0);brush.lineTo(w*i/8,h);}brush.moveTo(0,h/2);brush.lineTo(w,h/2);brush.stroke();
 if(draft?.wide){
  const band=(t,span,color,edge)=>{
   const x=X(Math.max(c.a,t-span)),y=X(Math.min(c.b,t+span)),width=Math.max(1,y-x);
   brush.fillStyle=color;brush.fillRect(x,0,width,h);
   brush.fillStyle=edge;brush.fillRect(x,0,width,4);brush.fillRect(x,h-3,width,3);
  };
  band(a,draft.wide.start,'#f0af3b66','#f6be57');band(b,draft.wide.end,'#eb86be66','#f3a4ca');
 }
 if(!draft&&fadeBands){
  const [first,last]=fadeBands;
  const fadeBand=(s,e,color)=>{brush.fillStyle=color;brush.fillRect(X(s),0,X(e)-X(s),h);};
  fadeBand(first.a,first.a+first.ins,'#aa783b55');fadeBand(last.b-last.outs,last.b,'#b6675755');
 }
 const data=waveValues(c);const count=Math.floor(w/3);
 for(let i=0;i<count;i++){
  const x=(i+.5)/count*w, k=Math.floor(i/count*data.rms.length), selected=x>=X(a)&&x<=X(b);
  const peak=Math.max(1,Math.sqrt(Math.min(1,data.peak[k]))*h*.36);
  const body=Math.max(1,Math.pow(Math.min(1,data.rms[k]/(1.28*data.scale)),1.55)*h*.30);
  brush.fillStyle=selected?'#986f5e':'#514765';brush.fillRect(x-1,h/2-peak,2,2*peak);
  brush.fillStyle=selected?'#ffd58a':'#b1a3c4';brush.fillRect(x-1,h/2-body,2,2*body);
 }
 const pair=draft?.picked;
 brush.font='bold 10px monospace';
 function mark(t,label,color,right){
  const x=O.clamp(X(t),1,w-2),y=14,ww=Math.ceil(brush.measureText(label).width)+10;
  brush.fillStyle=color;brush.fillRect(x-1,0,2,h);
  const lx=O.clamp(right?x-ww-2:x+2,2,Math.max(2,w-ww-2));
  brush.fillRect(lx,y-10,ww,14);brush.fillStyle='#282443';brush.fillText(label,lx+5,y);
 }
 if(pair){
  brush.fillStyle='#c3e9cd29';brush.fillRect(X(pair.s),0,Math.max(1,X(pair.e)-X(pair.s)),h);
  if(pair.period&&X(4*pair.period)>9){
   const gap=4*pair.period;
   brush.save();brush.setLineDash([3,4]);brush.lineWidth=1;
   for(const [t,col] of [[pair.s,'#83f0cbbb'],[pair.e,'#ffc1e8bb']]){
    brush.strokeStyle=col;
    for(const k of [-2,-1,1,2]){const v=t+k*gap;if(v<c.a||v>c.b)continue;
     const x=X(v);brush.beginPath();brush.moveTo(x,20);brush.lineTo(x,h);brush.stroke();}
   }
   brush.restore();
  }
  mark(pair.s,'戻る','#8cf3d5',true);mark(pair.e,'切る','#ffc1e8',false);
 }else{mark(a,'IN','#ffd78b',false);mark(b,'OUT','#ffc5a2',true);}
 brush.fillStyle='#fff';brush.fillRect(O.clamp(X(pos),0,w-2),0,2,h);
 setText('position',tformat(pos));
}
function updateFade(c){
 const d=dur(c), e=O.fadeEdges(c,d), outer=O.fadeMode(c)==='outer', on=Boolean(c.fadeIn||c.fadeOut);
 const preview=on?mix([{...c,overlap:0}]):null;
 fadeBands=preview?[preview.parts[0],preview.parts.at(-1)]:null;
 $('fadeSide').value=outer?'outer':'inner';
 $('fadeSideWrap').hidden=$('fadeNote').hidden=!on;$('fadeEmpty').hidden=on;
 const notes=[];
 if(outer){
  if(e.fi<c.fadeIn-.0001)notes.push(e.fi>0?'曲の先頭までの '+val(e.fi)+' 秒でフェードイン。':'曲の先頭より前に音がないため、フェードインはかかりません。');
  if(e.fo<c.fadeOut-.0001)notes.push(e.fo>0?'曲の末尾までの '+val(e.fo)+' 秒でフェードアウト。':'曲の末尾より後ろに音がないため、フェードアウトはかかりません。');
 }
 setText('fadeNote',(outer?'「ここから」の前に入り、「ここまで」の後に消えます。':'「ここから」徐々に鳴らし、「ここまで」で音が消えます。')+(notes.length?' '+notes.join(' '):'')+(clips.length>1?' 曲同士が重なる箇所では、つなぎのフェードが優先されます。':''));
}
new ResizeObserver(draw).observe($('wave'));
function stop(invalidate=true){
 if(invalidate)playbackRequest++;playbackIntent=null;cancelAnimationFrame(raf);
 if(playState){for(const n of playState.nodes){try{n.stop();n.disconnect();}catch{}}playState=null;}
 setText('play','▶ 原曲を聴く');setText('previewAll','▶ 完成版を聴く');setText('trimPreview',trimLabel());setText('draftListen','選んだ範囲を聴く');setText('splitHear','▶ 原曲でこの範囲を聴く');setText('repeatPlay','▶ 繰り返しを入れた曲を再生');
}
function trimLabel(){return draft?'繰り返す範囲を聴く':'仕上がりを聴く';}
function tick(){
 if(!playState)return;
 const p=playState, passed=O.clamp(ctx.currentTime-p.at,0,p.length);
 if(p.kind==='source'||p.kind==='trim'){pos=p.from+passed; draw();}
 const scrub=scrubbers[p.kind], at=p.from+passed;
 if(scrub&&!scrub.pending()){
  scrub.show(at);
  if(p.kind!=='mix')showWavePosition(p.parts,at);
 }
 if(passed>=p.length){if(scrub&&!scrub.pending())ended.add(p.kind);stop(false);return;}
 raf=requestAnimationFrame(tick);
}
async function listen(parts,from,length,kind){
 if(!parts.length||length<.015)return;
 stop();playbackIntent=kind;const request=playbackRequest;
 let at,nodes;
 try{await audio();if(request!==playbackRequest)return;at=ctx.currentTime+.025;nodes=O.schedule(ctx,parts,sources,from,length,at);}
 catch(err){if(request===playbackRequest){stop();throw err;}return;}
 notice();playState={nodes,at,length,from,kind,parts};if(kind==='source')setText('play','■ 止める');if(kind==='splitPreview')setText('splitHear','■ 止める');if(kind==='mix')setText('previewAll','■ 止める');if(kind==='trim'||kind==='clip')setText('trimPreview','■ 止める');if(kind==='trim')setText('draftListen','■ 止める');if(kind==='repeat')setText('repeatPlay','■ 止める');
 tick();
}
function attempt(fn){Promise.resolve().then(fn).catch(e=>notice(e.message||'操作できませんでした。'));}
function sourcePlay(at,end,kind){return listen([{id:current().id,a:0,b:dur(),t:0}],at,end-at,kind);}
$('play').onclick=()=>playState?.kind==='source'?stop():attempt(()=>sourcePlay(pos>=dur()-.02?0:pos,dur(),'source'));
function showWavePosition(parts,at){
 const part=parts.findLast(z=>z.t<=at+1e-8);
 if(part){pos=Math.min(part.b,part.a+at-part.t);draw();}
}
function startPreview(m,kind,from,show){
 const natural=ended.delete(kind);
 const at=O.previewStart(m.duration,from,natural);
 show(at);attempt(()=>listen(m.parts,at,m.duration-at,kind));
}
// Leave the native slider value alone during a gesture so it can deliver its
// final change event. Pointer release is a fallback for cancelled/lost changes.
function bindPreviewSeek(id,kind,show,restart,locate){
 const el=$(id);let gesture=null;
 const commit=()=>{
  if(!gesture)return;
  const s=gesture;gesture=null;
  if(!s.moved)return;
  const at=el.valueAsNumber;
  ended.delete(kind);show(at);
  if(locate)locate(at);
  if(s.play && playbackRequest===s.request)restart(at);
 };
 el.onpointerdown=e=>{if(e.button===0)gesture={pointer:e.pointerId,play:playbackIntent===kind,request:playbackRequest,moved:false};};
 el.oninput=()=>{
  gesture??={play:playbackIntent===kind,request:playbackRequest,moved:false};
  gesture.moved=true;show(el.valueAsNumber,false);
  if(gesture.pointer===undefined)commit();
 };
 el.onchange=commit;
 window.addEventListener('pointerup',e=>{if(gesture?.pointer===e.pointerId){const g=gesture;setTimeout(()=>{if(gesture===g)commit();},0);}});
 window.addEventListener('pointercancel',e=>{if(gesture?.pointer===e.pointerId)commit();});
 scrubbers[kind]={show,pending:()=>Boolean(gesture),cancel:()=>{gesture=null;ended.delete(kind);}};
}
function paintSeek(id,at,write){
 const bar=$(id), max=Number(bar.max);
 if(write)bar.value=at;
 bar.style.setProperty('--played',max>0?O.clamp(at/max*100,0,100)+'%':'0%');
}
function clipModel(){return mix([{...current(),overlap:0}]);}
function setClipPosition(at,write=true){
 clipPos=at;paintSeek('clipPos',at,write);setText('clipNow',tformat(at));
}
function updateClipPreview(){
 scrubbers.clip?.cancel();
 const {duration,parts}=clipModel();
 $('clipScrub').hidden=Boolean(draft);$('clipFadeEnd').hidden=Boolean(draft)||!parts.at(-1)?.outs;
 $('clipPos').max=duration;setClipPosition(O.clamp(clipPos,0,duration));
 setText('clipLength',tformat(duration));
}
function playClip(from=clipPos){startPreview(clipModel(),'clip',from,setClipPosition);}
bindPreviewSeek('clipPos','clip',setClipPosition,playClip,at=>showWavePosition(clipModel().parts,at));
$('clipRestart').onclick=()=>{scrubbers.clip.cancel();playClip(0);};
$('clipFadeEnd').onclick=()=>{
 const m=clipModel(), fade=m.parts.at(-1)?.outs;
 if(!fade)return;
 ended.delete('clip');
 playClip(Math.max(0,m.duration-fade-1));
};
$('trimPreview').onclick=()=>{
 if(['trim','clip'].includes(playbackIntent)){stop();return;}
 const c=current();if(!c)return;
 if(draft){const {s,e}=draft;attempt(()=>listen([{id:c.id,a:0,b:dur(),t:0}],s,e-s,'trim'));return;}
 // Use the same audio as export, but only for the selected track.
 playClip();
};
function seekSource(at){
 const was=playbackIntent;pos=O.clamp(at,0,dur());
 if(!draft){
  const m=clipModel(), target=O.sourceToPreview(m.parts,pos,clipPos);
  ended.delete('clip');setClipPosition(target);draw();
  if(was==='clip'){playClip(target);return;}
 }
 stop();draw();
 if(was==='source'&&pos<dur()-.02)attempt(()=>sourcePlay(pos,dur(),'source'));
}
$('wave').onpointerup=e=>{if(!current())return;const r=$('wave').getBoundingClientRect();seekSource((e.clientX-r.left)/r.width*dur());};
$('waveHome').onclick=$('sourceHome').onclick=()=>{if(current())seekSource(0);};
$('sourceBack').onclick=()=>seekSource(pos-5);
$('chorusLead').onclick=()=>{if(draft)seekSource(draft.s-2);};
function setBounds(key,v,typing=false,manual=false){
 if(!Number.isFinite(v)){if(!typing)update();return;}
 const c=current(), max=dur();
 if(draft){
  const before=key==='a'?draft.s:draft.e;
  if(key==='a')draft.s=O.clamp(v,c.a,Math.max(c.a,draft.e-.25));else draft.e=O.clamp(v,Math.min(c.b,draft.s+.25),c.b);
  const now=key==='a'?draft.s:draft.e;
  if(manual&&!playbackIntent)pos=now;
  syncRepeatControls(typing?(key==='a'?'ra':'rb'):'');
  if(Math.abs(before-now)>1e-8){
   if(playbackIntent==='seam')stop();
   ideas=[];draft.picked=null;
   if(draft.wide){draft.wide.results=null;draft.wide.dirty=true;}
   optRows();
  }
  draw();
  return;
 }
 const a=key==='a'?O.clamp(v,0,Math.max(0,c.b-.10)):c.a;
 const b=key==='b'?O.clamp(v,Math.min(max,c.a+.10),max):c.b;
 if (Math.abs(c.a-a)<.0001 && Math.abs(c.b-b)<.0001)return;
 if(playState?.kind==='source'){remember();clipPos=0;c.a=a;c.b=b;if(c.repeat&&(c.repeat.s<a||c.repeat.e>b))delete c.repeat;update();}
 else changed(()=>{c.a=a;c.b=b;if(c.repeat&&(c.repeat.s<a||c.repeat.e>b))delete c.repeat;});
}
$('in').onclick=()=>setBounds('a',pos);$('out').onclick=()=>setBounds('b',pos);
$('a').onchange=()=>setBounds('a',num('a'));$('b').onchange=()=>setBounds('b',num('b'));
for(const id of ['a','b']) $(id).onkeydown=e=>{if(e.key==='Enter')$(id).blur();};
function syncRepeatControls(keep=''){
 const c=current();if(!draft||!c)return;
 for(const [id,at] of [['ra',draft.s],['rb',draft.e]]){
  const input=$(id),bar=$(id+'Bar');
  input.min=bar.min=c.a;input.max=bar.max=c.b;
  if(keep!==id)input.value=val(at);
  bar.value=at;bar.style.setProperty('--played',100*(at-c.a)/(c.b-c.a)+'%');
 }
}
for(const [id,key] of [['ra','a'],['rb','b']]){
 const input=$(id),bar=$(id+'Bar'), point=()=>key==='a'?draft.s:draft.e;
 const step=delta=>{if(draft)setBounds(key,val(point()+delta),false,true);};
 input.oninput=()=>{if(draft)setBounds(key,num(id),true,true);};
 input.onblur=()=>{if(draft)input.value=val(point());};
 input.onkeydown=e=>{
  if(e.key==='Enter')input.blur();
  if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();step(e.key==='ArrowUp'?.01:-.01);}
 };
 bar.oninput=()=>{if(draft)setBounds(key,val(bar.valueAsNumber),false,true);};
 $(id+'Less').onclick=()=>step(-.01);
 $(id+'More').onclick=()=>step(.01);
}
$('clearTrim').onclick=()=>{const c=current();changed(()=>{c.a=0;c.b=dur();});};
$('fadeSide').onchange=()=>changed(()=>current().fadeMode=$('fadeSide').value);
for(const k of ['fi','fo']){
 const prop=k==='fi'?'fadeIn':'fadeOut';
 $(k).onchange=()=>changed(()=>{const c=current();c.fadeMode=O.fadeMode(c);c[prop]=$(k).value==='1'?(num(k+'Time')||1):0;});
 const input=$(k+'Time');let recorded=false;
 input.onfocus=()=>{recorded=false;};
 input.oninput=()=>{
  const v=Math.round(input.valueAsNumber*100)/100,c=current();
  if(!c||!Number.isFinite(v)||v<.01||v>30||c[prop]===v)return;
  if(!recorded){remember();recorded=true;$('undo').disabled=false;}
  stop();mixPos=0;c[prop]=v;updateFade(c);updateClipPreview();if(c.repeat&&!draft){const r=repeatModel();$('repeatPos').max=r.duration;setRepeatPosition(0);setText('repeatDuration','この曲の長さ '+tformat(r.duration));}syncMaster(true);draw();
 };
 input.onblur=()=>{if(current()?.[prop])input.value=current()[prop];recorded=false;};
}
$('markRepeat').onclick=()=>{
 const c=current();if(c.b-c.a<.35){notice('繰り返す範囲を選ぶには、先に曲を0.35秒以上残してください。');return;}
 stop();ideas=[];draft={s:c.repeat?.s??c.a,e:c.repeat?.e??c.b,n:c.repeat?.n||2};update();
 $('in').focus({preventScroll:true});
};
$('cancelRepeat').onclick=()=>{stop();notice();draft=null;ideas=[];update();};
$('count').onchange=()=>{if(draft)draft.n=Number($('count').value);};
$('smart').onclick=()=>{
 if(!draft)return;
 stop();notice();const c=current();
 const exact={s:draft.s,e:draft.e,crossfade:0,kind:'exact'};
 ideas=globalThis.OtoRhythm.wideSeams(sources.get(c.id),draft.s,draft.e,c.a,c.b,3,3,{editorChoices:true});
 if(!ideas.length)ideas=[exact];
 if(draft.wide){draft.savedWide={start:draft.wide.start,end:draft.wide.end};delete draft.wide;}
 draft.picked=ideas[0];
 update();
 $('candidates').scrollIntoView({block:'nearest',behavior:'instant'});
 $('candidates').querySelector('button')?.focus({preventScroll:true});
};
function miniListen(x){
 const c=current(), n=draft?.n||2;
 const temp={...c,overlap:0,repeat:{s:x.s,e:x.e,n,crossfade:x.crossfade}};
 const model=mix([temp]), next=model.parts[1];if(!next)return;
 const from=Math.max(0,next.t-2.5);
 return listen(model.parts,from,Math.min(model.duration-from,next.t-from+2.5),'seam');
}
function applyRepeat(x){
 const c=current();if(!c||!draft)return;
 const n=draft.n;
 if(x.s<c.a||x.e>c.b||x.e-x.s<.25-1e-8){notice('繰り返す範囲を0.25秒以上選んでください。');return;}
 changed(()=>{c.repeat={s:x.s,e:x.e,n,crossfade:x.crossfade??c.repeat?.crossfade};draft=null;ideas=[];});
 notice();
 $('repeatApplied').scrollIntoView({block:'nearest'});
 $('repeatJump').focus({preventScroll:true});
}
$('applyExact').onclick=()=>{if(draft)applyRepeat({s:draft.s,e:draft.e});};
$('wideToggle').onclick=()=>{
 if(!draft)return;
 stop();
 if(draft.wide){
  draft.savedWide={start:draft.wide.start,end:draft.wide.end};
  delete draft.wide;draft.picked=ideas[0]||null;
  optRows();draw();$('wideToggle').focus({preventScroll:true});return;
 }
 draft.wide={start:3,end:3,...draft.savedWide};
 searchWide();$('wideBox').scrollIntoView({block:'nearest',behavior:'instant'});
 $('wideSearch').focus({preventScroll:true});
};
function searchWide(){
 if(!draft?.wide)return;
 stop();notice();
 const c=current(), w=draft.wide;
 w.results=globalThis.OtoRhythm.wideSeams(sources.get(c.id),draft.s,draft.e,c.a,c.b,w.start,w.end,{editorChoices:true,includeVoice:true});
 draft.picked=w.results[0]||null;w.dirty=false;
 optRows();draw();
}
$('wideSearch').onclick=searchWide;
for(const [id,key] of [['wideStart','start'],['wideEnd','end']]) $(id).onchange=()=>{
 if(!draft?.wide)return;
 stop();draft.wide[key]=Number($(id).value);draft.wide.results=null;draft.wide.dirty=true;draft.picked=null;
 optRows();draw();
};
const seamLabels={near:'指定に近い',flow:'拍の流れを優先',exact:'指定どおり',voice:'歌声の切れ目（推定）'};
function paintSeamSelection(){
 const pair=draft?.picked, legend=$('seamLegend');
 legend.hidden=!pair;$('sourceLength').hidden=Boolean(pair);
 if(pair)legend.textContent='切る '+stampMs(pair.e)+' → 戻る '+stampMs(pair.s);
 for(const btn of document.querySelectorAll('.seamPick')){
  btn.setAttribute('aria-pressed',String(btn.seam===pair));
 }
}
function selectSeam(x){if(!draft)return;draft.picked=x;paintSeamSelection();draw();}
function renderCandidates(dest,items){
 for(const x of items){
  const row=node('div','','option seamOption');row.dataset.kind=x.kind;
  const label=button(seamLabels[x.kind],()=>{if(playbackIntent==='seam')stop();selectSeam(x);});label.classList.add('seamPick');label.seam=x;
  const times=node('span',stampMs(x.e)+' → '+stampMs(x.s),'seamTimes');
  const hear=button('つなぎ目を聴く',()=>{selectSeam(x);attempt(()=>miniListen(x));});
  const use=button('この案を使う',()=>applyRepeat(x),x.kind==='near'?'coral':'plain');
  label.setAttribute('aria-label',seamLabels[x.kind]+'を波形に表示');
  hear.setAttribute('aria-label',seamLabels[x.kind]+'のつなぎ目を聴く');use.setAttribute('aria-label',seamLabels[x.kind]+'を使う');
  row.append(label,times,hear,use);
  if(x.kind==='voice')row.append(node('small','声が弱まる位置の目安です。歌詞は判定しません。','sub voiceCaution'));
  dest.append(row);
 }
}
function optRows(){
 const dest=$('candidates'),w=draft?.wide,wide=$('wideResults');
 dest.replaceChildren();wide.replaceChildren();dest.hidden=!draft||!ideas.length||!!w;
 $('wideToggle').hidden=!draft;
 $('wideBox').hidden=!w;
 $('wideToggle').setAttribute('aria-expanded',String(!!w));
 setText('wideToggle',w?'広く探す設定を閉じる':'もう少し広く探す');
 if(!dest.hidden){
  const lead=node('p',ideas[0].kind!=='exact'?'前後3秒から検索。案を押すと、波形に「切る」「戻る」が出ます。':'近くで拍がそろう候補を見つけられませんでした。指定どおりの音を試聴できます。','sub');
  dest.append(lead);renderCandidates(dest,ideas);
 }
 if(w){
  $('wideStart').value=String(w.start);$('wideEnd').value=String(w.end);
  const result=w.results;
  setText('wideStatus',w.dirty?'範囲を変えました。「この幅で探す」で候補を出し直せます。':result?.length
   ?result.length+'件。案を押すと波形に表示。点線は4拍ごとの間隔の目安です。'
   :'この幅では拍の合う候補を見つけられませんでした。幅を変えるか、指定どおりの範囲を使えます。');
  if(result?.length)renderCandidates(wide,result);
 }
 paintSeamSelection();
}
function queue(){
 const box=$('queue');box.replaceChildren();
 clips.forEach((c,i)=>{
  if(i){
   const j=node('div','','joint');j.dataset.track=String(i+1);
   const label=node('label','つなぎ方 '), select=node('select','');
   select.setAttribute('aria-label','曲'+i+'と'+(i+1)+'のつなぎ方');
   const modes=[['cut','そのまま'],['cross','重ねる（クロス）'],['gap','間をあける（無音）']];
   modes.forEach(([value,text])=>{const o=node('option',text);o.value=value;select.append(o);});
   select.value=c.join??(c.overlap>0?'cross':'cut');
   const length=node('label',''), inp=node('input',''), unit=document.createTextNode(' 秒');inp.type='number';inp.min='0';inp.max='30';inp.step='.1';length.append(inp,unit);
   const actual=node('span','','sub');actual.setAttribute('role','status');
   const state=()=>{const mode=select.value;length.hidden=mode==='cut';inp.value=mode==='gap'?c.gap??2:c.overlap??.7;
    inp.setAttribute('aria-label','曲'+i+'と'+(i+1)+(mode==='gap'?'の無音':'の重なり')+'の秒数');};
   function report(){
    const part=mix().parts.find(p=>p.id===c.id);const chosen=Number(inp.value);
    actual.textContent=select.value==='cross'&&part&&part.x<chosen-.001?'この曲では '+val(part.x)+' 秒まで重ねられます。':'';
   }
   state();report();
   select.onchange=()=>changed(()=>{
    c.join=select.value;
    if(c.join==='cross'&&!c.overlap)c.overlap=.7;
    if(c.join==='gap'&&c.gap==null)c.gap=2;
   });
   let touched=false;
   inp.oninput=()=>{if(!Number.isFinite(inp.valueAsNumber))return;
    if(!touched){remember();$('undo').disabled=false;touched=true;}
    stop();c[select.value==='gap'?'gap':'overlap']=val(O.clamp(inp.valueAsNumber,0,30));scrubbers.mix.cancel();syncMaster(true);report();};
   inp.onblur=()=>{state();touched=false;report();};
   inp.onkeydown=e=>{if(e.key==='Enter')inp.blur();};
   label.append(select);
   j.append(label,length,button('▶ つなぎ目を聴く',()=>attempt(()=>{
     const m=masterModel(), ix=m.parts.findIndex(p=>p.id===c.id), p=m.parts[ix], prev=m.parts[ix-1];
     const before=Math.min(p.t,prev.t+prev.b-prev.a);
     const from=Math.max(0,before-1.7)/m.rate, to=(p.t+(p.x||0)+1.8)/m.rate;
     return listenMaster(m,from,Math.min(m.duration,to)-from,'seam');
   })),actual);box.append(j);
  }
  const row=node('div','','track');
  row.append(node('span',String(i+1).padStart(2,'0'),'sub'),node('strong',c.name),
   node('span',tformat(c.b-c.a)+(c.repeat?' / 繰り返し×'+c.repeat.n:''),'sub'),
   button('編集',()=>{switchTo(i);setDeskView('cut');$('viewCut').focus({preventScroll:true});}));
  if(i>0)row.append(button('↑',()=>changed(()=>{[clips[i-1],clips[i]]=[clips[i],clips[i-1]];active=clips.findIndex(k=>k.id===c.id);draft=null;ideas=[];pos=c.a;})));
  if(i<clips.length-1)row.append(button('↓',()=>changed(()=>{[clips[i+1],clips[i]]=[clips[i],clips[i+1]];active=clips.findIndex(k=>k.id===c.id);draft=null;ideas=[];pos=c.a;})));
  if(clips.length>1)row.append(button('外す',()=>changed(()=>{clips.splice(i,1);active=Math.min(active,clips.length-1);draft=null;ideas=[];pos=current().a;})));
  box.append(row);
 });
}
function finishReady(){
 if(!draft)return true;
 notice('まだ繰り返しを反映していません。範囲か候補を反映してから、完成版を聴く・保存することができます。');
 $('applyExact').focus({preventScroll:true});return false;
}
function setMixPosition(at,write=true){mixPos=at;paintSeek('mixPos',at,write);setText('mixNow',tformat(at));}
async function renderFinished(m,start,length){
 const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
 if(!Offline)throw Error('このブラウザーで音の仕上げができません。ChromeまたはEdgeでお試しください。');
 const rate=m.rate;
 const sourceLength=Math.round(m.sourceDuration*sr);
 const {offset,end}=rate===1?{offset:start,end:start+length}:M.windowFor(start,length,rate,sr,sourceLength);
 const count=Math.max(1,end-offset), stage=new Offline(2,count,sr);
 O.schedule(stage,m.parts,sources,offset/sr,count/sr,0);
 const buf=await stage.startRendering(), L=buf.getChannelData(0),R=buf.getChannelData(1);
 if(rate===1)return [L,R];
 return M.stretch({L,R,offset,sourceLength,start,length,rate,sr});
}
async function listenMaster(m,from,length,kind){
 if(m.rate===1)return listen(m.parts,from,length,kind);
 if(length<.015)return;
 stop();playbackIntent=kind;const token=playbackRequest;
 if(kind==='mix')setText('previewAll','■ 試聴を止める');
 try{
  await audio();
  if(token!==playbackRequest)return;
  const start=Math.round(from*sr), end=Math.min(Math.round(m.duration*sr),Math.round((from+length)*sr)), chunk=sr*4;
  let cursor=start,at=0,timer=null,closed=false;const nodes=new Set();
  const make=async()=>{const n=Math.min(chunk,end-cursor),channels=await renderFinished(m,cursor,n);
   if(token!==playbackRequest||closed)return null;
   const b=ctx.createBuffer(2,n,sr);b.copyToChannel(channels[0],0);b.copyToChannel(channels[1],1);return b;};
  const enqueue=b=>{const n=ctx.createBufferSource();
   n.buffer=b;n.connect(ctx.destination);
   const planned=at+(cursor-start)/sr;
   if(planned<ctx.currentTime-.035){n.disconnect();throw Error('処理が再生に追いつきませんでした。もう一度お試しください。');}
   n.start(Math.max(ctx.currentTime,planned));nodes.add(n);
   n.onended=()=>{nodes.delete(n);n.disconnect();};
   cursor+=b.length;};
  const first=await make();if(!first)return;
  at=ctx.currentTime+.085;enqueue(first);
  const handle={stop(){closed=true;clearTimeout(timer);for(const n of nodes){try{n.stop();}catch{}n.disconnect();}nodes.clear();},disconnect(){}};
  notice();playState={nodes:[handle],at,length:(end-start)/sr,from:start/sr,kind,parts:m.parts};
  function more(){
   if(closed||token!==playbackRequest||cursor>=end)return;
   const ahead=at+(cursor-start)/sr-ctx.currentTime;
   if(ahead>5){timer=setTimeout(more,Math.min(1000,(ahead-4.5)*1000));return;}
   make().then(b=>{if(!b)return;enqueue(b);more();}).catch(e=>{if(!closed&&token===playbackRequest){stop();notice(e.message||'試聴を準備できませんでした。');}});
  }
  tick();more();
 }catch(e){if(token===playbackRequest){stop();throw e;}}
}
function playFinished(from=mixPos){
 if(!finishReady())return;
 const m=masterModel(),at=O.previewStart(m.duration,from,ended.delete('mix'));
 setMixPosition(at);attempt(()=>listenMaster(m,at,m.duration-at,'mix'));
}
$('mixSpeed').onchange=()=>{
 const rate=M.speed($('mixSpeed').value);
 if(rate===mastering.rate)return;
 const original=mixPos*mastering.rate;
 changed(()=>{mastering.rate=rate;mixPos=original/rate;});$('speedMenu').open=false;$('speedText').focus({preventScroll:true});
};
$('matchVolume').onclick=()=>{if(clips.length>=2)changed(()=>{mastering.match=!mastering.match;});};
$('previewAll').onclick=()=>{if(playbackIntent==='mix')stop();else playFinished();};
bindPreviewSeek('mixPos','mix',setMixPosition,playFinished);
function repeatModel(){return clipModel();}
function setRepeatPosition(at,write=true){repeatPos=at;paintSeek('repeatPos',at,write);setText('repeatNow',tformat(at));}
function playRepeat(from=repeatPos){startPreview(repeatModel(),'repeat',from,setRepeatPosition);}
$('repeatPlay').onclick=()=>{if(playbackIntent==='repeat')stop();else playRepeat();};
bindPreviewSeek('repeatPos','repeat',setRepeatPosition,playRepeat,at=>showWavePosition(repeatModel().parts,at));
function beforeRepeat(next){return next?Math.max(0,next.t-Math.min(1.5,next.t*.5)):0;}
$('repeatJump').onclick=()=>{
 const {parts}=repeatModel(), next=parts[1];if(!next)return;
 const at=beforeRepeat(next);ended.delete('repeat');
 if(playbackIntent==='repeat')playRepeat(at);else setRepeatPosition(at);
};
function paintRepeatDetail(c,m){
 const r=c?.repeat;
 if(!r){$('repeatDetail').open=false;return;}
 const side=sources.get(c.id).numberOfChannels>1,mode=r.detail||'off';
 $('detailMode').options[1].disabled=!side;
 $('detailMode').value=mode;
 $('detailWidth').value=String(r.detailSeconds||.10);
 $('detailWidthWrap').hidden=mode==='off';
 $('backingPickWrap').hidden=mode!=='backing';
 setText('backingName',r.backingId&&sources.has(r.backingId)?r.backingName||'伴奏を読み込み済み':'まだ選ばれていません');
 const available=m.parts.some(p=>p.seamDetail);
 $('detailHearWrap').hidden=!available;
 setText('detailNote',mode==='off'?'通常のつなぎのままです。'
  :mode==='side'?'中央の音は重ねません。左右に広がる音だけをなじませます（歌声の完全分離ではありません）。'
  :'元の曲と同じ始まり・長さの伴奏を選びます。アプリ内で自動分離はしません。');
 if(mode!=='off'&&!available&&!(mode==='backing'&&!r.backingId))
  $('detailNote').textContent+=' つなぎの前後に余裕がない場合や、通常のクロスフェードがオンの場合は適用されません。';
}
$('detailMode').onchange=()=>{
 const r=current()?.repeat, mode=$('detailMode').value;if(!r)return;
 changed(()=>{r.detail=mode;if(mode!=='off')r.crossfade=0;});
};
$('detailWidth').onchange=()=>{
 const r=current()?.repeat;if(r)changed(()=>{r.detailSeconds=Number($('detailWidth').value);r.crossfade=0;});
};
$('backingPick').onclick=()=>$('backingFile').click();
$('backingFile').onchange=async()=>{
 const el=$('backingFile'), f=el.files[0],c=current(),r=c?.repeat;el.value='';
 if(!f||!r||running)return;
 running=true;
 try{
  const ac=await audio(), buffer=await ac.decodeAudioData(await f.arrayBuffer());
  if(current()?.repeat!==r)return;
  if(Math.abs(buffer.duration-dur(c))>.04)throw Error('元の曲と同じ長さ・同じ頭から始まる伴奏ファイルを選んでください。');
  const id='back'+(++seq);
  sources.set(id,buffer);raw.set(id,f);
  changed(()=>{r.backingId=id;r.backingName=f.name;r.detail='backing';r.crossfade=0;});
  notice();
 }catch(e){notice(e.message||'伴奏ファイルを読み込めませんでした。');}
 finally{running=false;}
};
for(const [id,wet] of [['detailDryHear',false],['detailWetHear',true]]) $(id).onclick=()=>attempt(()=>{
 const c=current(),r=c?.repeat;if(!r)return;
 const m=mix([{...c,repeat:{...r,detail:wet?r.detail:'off',crossfade:0}}]);
 const next=m.parts[1];if(!next)return;
 const from=Math.max(0,next.t-2.5);
 return listen(m.parts,from,Math.min(m.duration-from,next.t-from+2.5),'seam');
});
$('repeatDry').onclick=()=>{
 const r=current()?.repeat;if(!r)return;
 changed(()=>{r.crossfade=0;});
 playRepeat(beforeRepeat(repeatModel().parts[1]));
};
$('repeatBlend').onchange=()=>{
 const r=current()?.repeat, v=num('repeatBlend');if(!r)return;
 if(!Number.isFinite(v)){$('repeatBlend').value=O.repeatBlend(r);return;}
 const next=val(O.clamp(v,0,O.repeatBlendMax));
 if(next===O.repeatBlend(r)){$('repeatBlend').value=next;return;}
 const wasPlaying=playState?.kind==='repeat';
 changed(()=>{r.crossfade=next;if(next>0)r.detail='off';});
 const at=beforeRepeat(repeatModel().parts[1]);
 if(wasPlaying)playRepeat(at);else setRepeatPosition(at);
};
$('removeRepeat').onclick=()=>changed(()=>delete current().repeat);
let hasSaved=false;
function refreshResume(){ $('resumeDesk').hidden=Boolean(current())||!hasSaved; }
function update(){
 const c=current(), empty=!c, tablist=$('tabs');
 $('editor').dataset.empty=String(empty);document.body.classList.add('isEditing');
 for(const id of ['sourceControls','modeStrip','modeWell','finishedPlayer'])$(id).inert=empty;
 $('emptyWave').hidden=!empty;tablist.hidden=empty;tablist.replaceChildren();
 $('undo').disabled=empty||!history.length;$('openSplit').disabled=$('new').disabled=$('waveHome').disabled=empty;
 $('add').classList.toggle('blue',empty);$('add').classList.toggle('plain',!empty);
 setText('add',empty?'＋ 曲をえらぶ':'＋ 曲を追加');refreshResume();paintDeskView();
 if(empty){
  setText('trackName','音源が入っていません');$('trackName').removeAttribute('title');
  setText('position','0:00.0');setText('sourceLength','');setText('modeLabel','音源を選択');paintSeamSelection();
  $('ruler').replaceChildren();$('wave').width=$('wave').width;$('finish').open=$('speedMenu').open=$('projectMenu').open=false;
  return;
 }
 clips.forEach((x,i)=>{const b=button(x.name,()=>switchTo(i),'tab plain');b.setAttribute('aria-pressed',i===active?'true':'false');tablist.append(b);});
 setText('trackName',c.name);$('trackName').title=c.name;setText('sourceLength','元の曲 '+tformat(dur()));
 paintDeskView();
 setText('modeLabel',draft?'繰り返す範囲を選択中':'曲を編集中');
 setText('in',draft?'▸ くりかえり範囲の始まり':'▸ ここから');setText('out',draft?'くりかえり範囲の終わり ◂':'ここまで ◂');
 $('a').value=val(c.a);$('b').value=val(c.b);for(const k of ['a','b','ra','rb'])$(k).max=dur();
 for(const k of ['aLabel','bLabel','clearTrim'])$(k).hidden=Boolean(draft);setText('trimPreview',trimLabel());
 $('fi').value=c.fadeIn?'1':'0';$('fo').value=c.fadeOut?'1':'0';
 $('fis').hidden=!c.fadeIn;$('fos').hidden=!c.fadeOut;
 if(c.fadeIn)$('fiTime').value=c.fadeIn;if(c.fadeOut)$('foTime').value=c.fadeOut;updateFade(c);updateClipPreview();
 $('ruler').replaceChildren(...Array.from({length:5},(_,i)=>node('span',tformat(dur()*i/4))));
 for(const k of ['countWrap','smart','cancelRepeat','repeatInControl','repeatOutControl','chorusSeek','draftListen','applyExact','repeatPending'])$(k).hidden=!draft;
 $('markRepeat').hidden=Boolean(draft);setText('markRepeat',c.repeat?'繰り返す範囲を選び直す':'繰り返す範囲を選ぶ');
 $('repeat').classList.toggle('isMarking',Boolean(draft));
 if(draft){syncRepeatControls();$('count').value=draft.n;}
 optRows();$('repeatApplied').hidden=!c.repeat||Boolean(draft);scrubbers.repeat.cancel();scrubbers.mix.cancel();
 if(c.repeat&&!draft){
  const r=c.repeat,m=repeatModel();
  setText('repeatStatus','反映済み：'+r.n+'回（'+tformat(r.s)+'〜'+tformat(r.e)+'）');
  $('repeatJump').disabled=m.parts.length<2;
  const blend=O.repeatBlend(r), actual=m.parts[1]?.x??0;
  $('repeatBlend').value=blend;
  $('repeatDry').hidden=blend===0;
  setText('repeatBlendNote',actual<blend-.0005?'繰り返す範囲が短いため、実際は約 '+val(actual)+' 秒重ねます。':blend===0?'音は重ねず、切り替わる瞬間だけ短くならします。':'音が重なって膨らむときは「重ねずに聴く」を試せます。');
  $('repeatPos').max=m.duration;setRepeatPosition(O.clamp(repeatPos,0,m.duration));
  setText('repeatDuration','この曲の長さ '+tformat(m.duration));
  paintRepeatDetail(c,m);
 }else paintRepeatDetail(null,null);
 queue();syncMaster();
 draw();
}
function download(parts,type,name){
 const url=URL.createObjectURL(new Blob(parts,{type})), a=node('a','');
 a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),180000);
}
async function exportAudio(format){
 if(running)return;
 if(!current()||!finishReady())return;
 const m=masterModel();if(!m.duration)return;
 notice();stop();running=true;$('mp3').disabled=$('wav').disabled=true;
 const clock=()=>new Promise(resolve=>setTimeout(resolve,0));
 try{
  const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
  if(!Offline)throw Error('このブラウザーでは書き出せません。ChromeまたはEdgeでお試しください。');
  const n=Math.round(m.duration*sr), block=sr*8, pcmFrame=1152;
  if(format==='wav'&&n*4>=4294967200)throw Error('WAV形式で保存できる容量を超えました。曲を分けるか、MP3で保存してください。');
  const enc=format==='mp3'?new lamejs.Mp3Encoder(2,sr,192):null;
  const parts=enc?[]:[O.wavHeader(n,sr)], pendL=new Int16Array(pcmFrame),pendR=new Int16Array(pcmFrame);let fill=0;
  function mp3push(buf){if(buf.length)parts.push(buf);}
  setText('progress','書き出し中…');await clock();
  for(let start=0;start<n;start+=block){
   const samples=Math.min(block,n-start), [L,R]=await renderFinished(m,start,samples);
   if(enc){for(let i=0;i<samples;i++){pendL[fill]=O.pcm(L[i]);pendR[fill]=O.pcm(R[i]);if(++fill===pcmFrame){mp3push(enc.encodeBuffer(pendL,pendR));fill=0;}}}
   else{const word=new DataView(new ArrayBuffer(samples*4));for(let i=0;i<samples;i++){word.setInt16(i*4,O.pcm(L[i]),true);word.setInt16(i*4+2,O.pcm(R[i]),true);}parts.push(word.buffer);}
   setText('progress','書き出し中… '+Math.floor((start+samples)/n*100)+'%');await clock();
  }
  if(enc){if(fill)mp3push(enc.encodeBuffer(pendL.subarray(0,fill),pendR.subarray(0,fill)));mp3push(enc.flush());}
  const name=clips.length===1?clips[0].name:'おとデッキ';
  download(parts,enc?'audio/mpeg':'audio/wav',name+'_編集済み.'+format);
  setText('progress',format.toUpperCase()+'を書き出しました。ブラウザーのダウンロードをご確認ください。');
 }catch(e){setText('progress','');notice('音声を書き出せませんでした。'+(e.message||''));}
 finally{running=false;$('mp3').disabled=$('wav').disabled=false;}
}
$('wav').onclick=()=>exportAudio('wav');$('mp3').onclick=()=>exportAudio('mp3');
function dbAction(mode,fn){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('otodeck',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('project');
  req.onerror=()=>reject(req.error);
  req.onsuccess=()=>{
   const db=req.result;let tx,r;
   try{tx=db.transaction('project',mode);r=fn(tx.objectStore('project'));}
   catch(e){db.close();reject(e);return;}
   tx.oncomplete=()=>{db.close();resolve(r.result);};
   tx.onabort=tx.onerror=()=>{db.close();reject(tx.error);};
  };
 });
}
$('saveProject').onclick=async()=>{if(running)return; try{await dbAction('readwrite',s=>s.put({clips:clone(clips),mastering:{...mastering},assets:[...new Set(clips.flatMap(c=>[c.id,c.repeat?.backingId].filter(Boolean)))].map(id=>[id,raw.get(id)]),seq},'last'));hasSaved=true;refreshResume();setText('progress','この端末に作業を保存しました。');}catch{notice('作業を保存できませんでした。ブラウザーの空き容量やプライベートモードをご確認ください。');}};
$('resumeDesk').onclick=$('loadProject').onclick=async()=>{
 if(running)return;running=true;
 try{
  const p=await dbAction('readonly',s=>s.get('last'));if(!p){notice('この端末に保存された作業はありません。');return;}
  if(clips.length&&!confirm('今の編集を閉じて、保存した作業を開きますか？'))return;
  await audio();const decoded=new Map();for(const[id,blob]of p.assets){decoded.set(id,blob?await ctx.decodeAudioData(await blob.arrayBuffer()):(p.clips.find(c=>c.id===id)?.demoVersion===2?O.makeDemo(ctx):O.makeLegacyDemo(ctx)));}
  sources=decoded;raw=new Map(p.assets);clips=p.clips;seq=p.seq;history=[];peaks.clear();levelCache.clear();mastering={rate:M.speed(p.mastering?.rate),match:Boolean(p.mastering?.match)};notice();switchTo(0);setText('progress','保存した作業を開きました。');
 }catch{notice('保存した作業を開けませんでした。');}finally{running=false;}
};
// On-demand separation. No source bytes leave this origin or this device.
let splitter=null, splitJob=null, splitResult=null, splitUrls=[];
const splitAvailable=()=>location.protocol!=='file:'&&typeof Worker==='function'&&window.isSecureContext;
function resetSplitResult(){
 for(const key of ['splitInstAudio','splitVoiceAudio']){
  $(key).pause();$(key).removeAttribute('src');$(key).load();
 }
 for(const u of splitUrls)URL.revokeObjectURL(u);
 splitUrls=[];splitResult=null;$('splitResults').hidden=true;
}
const splitSeconds=12;
function splitWindow(length,at){
 const from=O.clamp(Number.isFinite(at)?at:0,0,Math.max(0,length-splitSeconds));
 return {from,to:Math.min(length,from+splitSeconds)};
}
function splitSelection(){
 return splitWindow(dur(),num('splitFrom'));
}
function paintSplitSelection(){
 const {from,to}=splitSelection();
 setText('splitRange',tformat(from)+'〜'+tformat(to));
 $('splitFrom').setAttribute('aria-valuetext',tformat(from));
 setText('splitTry',dur()<splitSeconds?'この範囲を分ける':'ここから12秒だけ分ける');
}
function splitBusy(on){
 $('splitHear').disabled=on;$('splitFrom').disabled=on||dur()<=splitSeconds;
 $('splitAll').disabled=$('splitTry').disabled=on;$('splitStop').hidden=!on;
}
function splitProgress(msg,value){
 $('splitProgress').hidden=false;setText('splitStatus',msg);
 $('splitMeter').hidden=value===false;
 if(Number.isFinite(value))$('splitMeter').value=value;else $('splitMeter').removeAttribute('value');
}
function cancelSplit(){
 if(!splitJob)return;
 splitter?.terminate();splitter=null;splitJob=null;splitBusy(false);
 splitProgress('中止しました。原曲と作業はそのままです。',false);
}
function splitOpen(){
 if(!current())return;
 stop();setText('splitTrack',current().name);
 const available=splitAvailable(),length=dur();
 $('splitOffline').hidden=available;$('splitActions').hidden=!available;$('splitInfo').hidden=!available;$('splitPreviewRange').hidden=!available;
 $('splitFrom').max=Math.max(0,length-splitSeconds);
 $('splitFrom').value=splitWindow(length,pos).from;
 splitBusy(false);paintSplitSelection();
 if(splitResult?.clip!==current())resetSplitResult();
 $('splitCredits').hidden=!available;$('splitCredits').open=false;
 $('splitProgress').hidden=true;
 $('splitDialog').showModal();
}
$('openSplit').onclick=splitOpen;
$('splitClose').onclick=()=>$('splitDialog').close();
$('splitDialog').addEventListener('close',()=>{
 cancelSplit();
 if(playbackIntent==='splitPreview')stop();
 $('splitInstAudio').pause();$('splitVoiceAudio').pause();
 $('openSplit').focus({preventScroll:true});
});
$('splitStop').onclick=cancelSplit;
$('splitFrom').oninput=()=>{
 if(playbackIntent==='splitPreview')stop();
 paintSplitSelection();
};
$('splitHear').onclick=()=>{
 if(playbackIntent==='splitPreview'){stop();return;}
 if(!current()||splitJob)return;
 $('splitInstAudio').pause();$('splitVoiceAudio').pause();
 const {from,to}=splitSelection();
 attempt(()=>sourcePlay(from,to,'splitPreview'));
};
function renderSplit(job,result){
 resetSplitResult();splitResult={clip:job.clip,full:job.full,blob:result.instrumental};
 for(const [part,tag,ending] of [['instrumental','Inst','伴奏'],['vocals','Voice','歌声']]){
  const url=URL.createObjectURL(result[part]);splitUrls.push(url);
  $('split'+tag+'Audio').src=url;
  const link=$('split'+tag+'Save');link.href=url;link.download=job.clip.name+'_'+ending+(job.full?'':'_おためし')+'.wav';
 }
 setText('splitSpan',job.full?'曲全体を分けました。':'おためし範囲：'+tformat(job.from)+'〜'+tformat(job.to));
 $('splitUse').hidden=!job.full||!job.clip.repeat||Boolean(draft);
 $('splitResults').hidden=false;
}
for(const [a,b] of [['Inst','Voice'],['Voice','Inst']])
 $('split'+a+'Audio').addEventListener('play',()=>{if(playbackIntent==='splitPreview')stop();$('split'+b+'Audio').pause();});
function splitStart(full){
 if(!splitAvailable()||splitJob||!current())return;
 const clip=current(),buf=sources.get(clip.id),cap=600;
 if(buf.duration<.1||full&&buf.duration>cap){
  splitProgress(buf.duration<.1?'0.1秒以上の音源を選んでください。':'曲全体は10分まで分けられます。12秒のおためしは使えます。',false);
  return;
 }
 if(playbackIntent==='splitPreview')stop();
 $('splitInstAudio').pause();$('splitVoiceAudio').pause();
 const {from,to}=full?{from:0,to:buf.duration}:splitSelection();
 const x=Math.round(from*buf.sampleRate),y=Math.round(to*buf.sampleRate),left=buf.getChannelData(0).slice(x,y);
 const right=buf.numberOfChannels>1?buf.getChannelData(1).slice(x,y):left.slice();
 splitJob={clip,full,from,to};splitBusy(true);splitProgress('分離エンジンを準備しています…');
 try{
  if(!splitter){
   splitter=new Worker(new URL('./separate/worker.mjs?v=20261209-vocal-split',location.href),{type:'module'});
   splitter.onerror=()=>{cancelSplit();splitProgress('分離エンジンを起動できませんでした。最新版のChrome / Edgeでお試しください。',false);};
   splitter.onmessage=({data:d})=>{
    if(!splitJob)return;
    if(d.type==='preparing')splitProgress('分離エンジンを準備しています…');
    if(d.type==='model')splitProgress('分離用データを読み込み中… '+d.percent+'%',d.percent);
    if(d.type==='progress')splitProgress('歌声と伴奏を分けています… '+d.percent+'%',d.percent);
    if(d.type==='error'){
     splitJob=null;splitBusy(false);splitProgress('分離できませんでした。'+d.message,false);
     splitter?.terminate();splitter=null;
    }
    if(d.type==='done'){
     const job=splitJob;splitJob=null;splitBusy(false);$('splitProgress').hidden=true;
     renderSplit(job,d);
    }
   };
  }
  splitter.postMessage({type:'separate',left,right},[left.buffer,right.buffer]);
 }catch(e){cancelSplit();splitProgress('分離エンジンを開けませんでした。',false);}
}
$('splitTry').onclick=()=>splitStart(false);$('splitAll').onclick=()=>splitStart(true);
$('splitUse').onclick=()=>attempt(async()=>{
 const c=current(),r=c?.repeat;
 if(!splitResult?.full||splitResult.clip!==c||!r||draft)return;
 const blob=splitResult.blob, ac=await audio(), aligned=await ac.decodeAudioData(await blob.arrayBuffer());
 if(current()!==c||c.repeat!==r)return;
 const id='back'+(++seq);sources.set(id,aligned);raw.set(id,blob);
 changed(()=>{r.backingId=id;r.backingName=c.name+'（分離した伴奏）';r.detail='backing';r.crossfade=0;});
 $('splitDialog').close();setDeskView('repeat');$('repeatDetail').open=true;
 $('repeatDetail').scrollIntoView({block:'nearest'});$('detailWetHear').focus({preventScroll:true});
});
$('offlineLink').hidden=location.protocol==='file:';
dbAction('readonly',s=>s.count('last')).then(n=>{hasSaved=Boolean(n);refreshResume();}).catch(()=>{});
update();
