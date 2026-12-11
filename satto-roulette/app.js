'use strict';
const E=globalThis.Roulette;
const el=id=>document.getElementById(id);
const canvas=el('wheel'),ctx=canvas.getContext('2d');
const settings=el('settings'),spin=el('spin'),skip=el('skip'),count=el('count'),result=el('result');
const storage='satto-roulette-v1';
const make=(n,from=[])=>Array.from({length:n},(_,id)=>({id,label:from[id]?.label??'',deadline:from[id]?.deadline??0,excluded:from[id]?.excluded??false,weight:from[id]?.weight??1}));
const rewardNames=Object.freeze([
  '黒板貸し出し権','おかわり優先権','俺ここに座りたい権','この本読みたい権','好きな音楽流します権',
  'ご褒美イラストお願い権','給食盛り上げて権','めっちゃほめてくれる権','みんな遊び決める権','こんな授業を受けたい権'
]);
const rewardRows=()=>make(rewardNames.length,rewardNames.map(label=>({label})));
const isBlankSetup=rows=>rows.length===2&&rows.every(r=>!r.label.trim()&&!r.deadline&&!r.excluded&&r.weight===1);
let bingo=false,bingoMax=E.BINGO_MAX,bingoRounds={},history=[],bingoTimer=0;
let bingoDraws=[];
const bingoOption=el('bingoMax');
let numberCount=8, customRows=rewardRows(), customOn=false, customOnce=false;
let entries=make(8),done=0,seen=new Set(),angle=0,draft=[],audio=null,frame=0,job=null,projection=false,sound=false,once=false,segments=[];
function cleanRows(rows){
  return make(Math.min(E.MAX,rows.length),rows.map(row=>({
    label:typeof row?.label==='string'?row.label.slice(0,32):'',
    deadline:Number(row?.deadline)||0,excluded:row?.excluded===true,
    weight:E.bound(Math.trunc(Number(row?.weight))||1,1,E.TICKET_MAX)
  })));
}
try{
  const x=JSON.parse(localStorage.getItem(storage));
  if(x){
    sound=x.sound===true;bingo=x.bingo===true;
    bingoMax=E.BINGO_RANGES.includes(x.bingoMax)?x.bingoMax:E.BINGO_MAX;
    for(const max of E.BINGO_RANGES){
      const draws=x.bingoRounds?.[max]??(max===E.BINGO_MAX?x.bingoDraws:null);
      bingoRounds[max]=Array.isArray(draws)?[...new Set(draws.filter(n=>Number.isInteger(n)&&n>=1&&n<=max))]:[];
    }
    bingoDraws=bingoRounds[bingoMax];
    history=Array.isArray(x.history)?x.history.filter(n=>Number.isInteger(n)&&n>=0&&n<E.MAX).slice(-200):[];
    if(Array.isArray(x.customRows)){
      numberCount=E.bound(Math.trunc(Number(x.numberCount))||8,E.MIN,E.MAX);
      const rows=cleanRows(x.customRows);
      if(rows.length===0)customRows=[];
      else if(!E.validate(rows)&&(!isBlankSetup(rows)||x.customOn===true||x.customOnce===true))customRows=rows;
      customOn=x.customOn===true&&customRows.length>=E.MIN;customOnce=x.customOnce===true&&customRows.length>0;
    }else if(Array.isArray(x.entries)){
      const rows=cleanRows(x.entries);
      if(!E.validate(rows)){
        numberCount=rows.length;
        customOn=rows.some(row=>row.label.trim()||row.deadline||row.excluded||row.weight!==1);
        if(customOn)customRows=rows;
        // Keep older no-repeat sessions working as a custom setting.
        if(x.once===true){customRows=rows;customOn=true;customOnce=true;}
      }
    }
    entries=customOn?customRows:make(numberCount);
    once=customOn&&customOnce;history=history.filter(id=>id<entries.length);
    if(Number.isSafeInteger(x.done)&&x.done>=0&&Array.isArray(x.seen)){
      const candidate=new Set(x.seen.filter(id=>Number.isInteger(id)&&id>=0&&id<entries.length));
      if(E.eligible(entries,x.done,candidate).length){done=x.done;seen=candidate;}
    }
  }
}catch{}
function save(){bingoRounds[bingoMax]=bingoDraws;try{localStorage.setItem(storage,JSON.stringify({numberCount,customRows,customOn,customOnce,done,seen:[...seen],sound,bingo,bingoMax,bingoRounds,history}));}catch{}}
const presetStorage='satto-roulette-presets-v1';
let presets=[], pendingPreset=null, draftBaseline='';
try{
  const stored=JSON.parse(localStorage.getItem(presetStorage));
  if(Array.isArray(stored))presets=stored.slice(0,100).flatMap(item=>{
    if(typeof item?.name!=='string'||!item.name.trim()||!Array.isArray(item.rows))return [];
    const rows=cleanRows(item.rows);
    return E.validate(rows)?[]:[{name:item.name.slice(0,40),rows,once:item.once===true}];
  });
}catch{}
const snapshot=()=>({rows:draft.map(row=>({...row,label:row.label.trim()})),once:el('once').checked});
function refreshPresets(name){
  const select=el('presetList'), holder=document.createElement('option');
  holder.value='';holder.textContent=presets.length?'設定を選ぶ':'保存した設定はありません';holder.disabled=true;
  select.replaceChildren(holder);
  presets.forEach((preset,index)=>{
    const option=document.createElement('option');option.value=String(index);option.textContent=preset.name;select.append(option);
  });
  const selected=presets.findIndex(preset=>preset.name===name);
  select.value=selected<0?'':String(selected);select.disabled=!presets.length;
  el('loadPreset').disabled=el('deletePreset').disabled=selected<0;
}
function getPreset(){
  const selected=el('presetList').value;
  return selected===''?undefined:presets[Number(selected)];
}
function closePresetConfirm(){
  const previous=pendingPreset;pendingPreset=null;el('presetConfirm').hidden=true;return previous;
}
function confirmPreset(message,verb,source,action){
  pendingPreset={action,source};el('presetWarning').textContent=message;el('presetProceed').textContent=verb;
  el('presetConfirm').hidden=false;el('presetCancel').focus();
}
function storePresets(next,name,status){
  try{localStorage.setItem(presetStorage,JSON.stringify(next));}
  catch{el('presetStatus').textContent='このブラウザーに保存できませんでした。ブラウザーの保存設定を確認してください。';return false;}
  presets=next;refreshPresets(name);el('presetStatus').textContent=status;
  return true;
}
function useConfig(config){
  customRows=make(config.rows.length,config.rows);
  customOnce=config.once;customOn=true;resetWheel();settings.close();
}
el('presetList').addEventListener('change',()=>{
  closePresetConfirm();const selected=getPreset();
  el('loadPreset').disabled=el('deletePreset').disabled=!selected;
  el('presetStatus').textContent='';
});
el('savePreset').addEventListener('click',()=>{
  closePresetConfirm();
  const name=el('presetName').value.trim();
  const config=snapshot(), error=E.validate(config.rows);
  if(!name){el('presetStatus').textContent='保存する設定の名前を入力してください。';el('presetName').focus();return;}
  if(error){el('presetStatus').textContent=error;return;}
  const index=presets.findIndex(p=>p.name===name);
  if(index<0&&presets.length>=100){el('presetStatus').textContent='保存は100件までです。使わない設定を削除してください。';return;}
  const commit=()=>{
    const next=presets.slice(), value={name,...config};
    if(index<0)next.push(value);else next[index]=value;
    if(storePresets(next,name,'「'+name+'」を保存しました。'))draftBaseline=JSON.stringify(config);
  };
  if(index>=0)confirmPreset('「'+name+'」を今の設定で上書きしますか？','上書きする','savePreset',commit);else commit();
});
el('presetName').addEventListener('keydown',e=>{
  if(e.key==='Enter'&&!e.isComposing){e.preventDefault();el('savePreset').click();}
});
el('loadPreset').addEventListener('click',()=>{
  closePresetConfirm();const selected=getPreset();if(!selected)return;
  if(JSON.stringify(snapshot())!==draftBaseline){
    confirmPreset('編集中の変更を保存せずに「'+selected.name+'」を呼び出しますか？','呼び出す','loadPreset',()=>useConfig(selected));
  }else useConfig(selected);
});
el('deletePreset').addEventListener('click',()=>{
  closePresetConfirm();const selected=getPreset();if(!selected)return;
  confirmPreset('保存した「'+selected.name+'」を削除しますか？','削除する','deletePreset',()=>{
    storePresets(presets.filter(p=>p!==selected),undefined,'「'+selected.name+'」を削除しました。');
  });
});
el('presetCancel').addEventListener('click',()=>{
  const previous=closePresetConfirm();if(previous)el(previous.source).focus();
});
el('presetProceed').addEventListener('click',()=>{
  const previous=closePresetConfirm();if(previous){previous.action();if(settings.open)(el(previous.source).disabled?el('presetName'):el(previous.source)).focus();}
});
const nameOf=row=>row.label.trim()||String(row.id+1);
const stage=document.querySelector('.stage'), needle=stage.querySelector('.needle');
const palette=[
  ['#ad3f44','#74292f','#ffbfa9'], ['#186762','#11433f','#8bddd0'],
  ['#87521c','#603910','#f2cc81'], ['#326485','#223e63','#b1dff1'],
  ['#a74e75','#71334e','#ffc7df'], ['#517c4a','#2d5339','#d3e4a9'],
  ['#c36638','#8d462c','#ffd2a4'], ['#5d5684','#40395f','#d3c5ed']
];
const graphemes=typeof Intl.Segmenter==='function'?new Intl.Segmenter('ja',{granularity:'grapheme'}):null;
let lit=-1;
function draw(){
  const side=Math.min(1600,Math.round(Math.max(220,canvas.clientWidth)*(devicePixelRatio||1)));
  canvas.width=canvas.height=side;
  const c=side/2,tau=Math.PI*2;
  segments=E.sections(entries);
  ctx.translate(c,c);ctx.rotate(-Math.PI/2);
  const ring=(r,start=0,end=tau)=>{ctx.beginPath();ctx.arc(0,0,c*r,start,end);};
  const wedge=(r,start,end)=>{ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,c*r,start,end);ctx.closePath();};
  entries.forEach((entry,i)=>{
    const start=segments[i].start*Math.PI/180,end=segments[i].end*Math.PI/180,step=end-start,mid=(start+end)/2;
    ctx.save();
    const ci=(i===entries.length-1&&i%palette.length===0)?1:i%palette.length;
    const [bright,shade,trim]=palette[ci], win=i===lit;
    if(once&&seen.has(entry.id)&&!win)ctx.globalAlpha=.43;
    const gradient=ctx.createRadialGradient(0,0,c*.13,0,0,c*.96);
    gradient.addColorStop(0,shade);
    gradient.addColorStop(.43,win?'#f8da85':bright);
    gradient.addColorStop(.78,win?'#ffe9a4':bright);
    gradient.addColorStop(1,win?'#cb8d38':shade);
    wedge(.953,start,end);ctx.fillStyle=gradient;ctx.fill();
    ctx.strokeStyle='rgba(255,236,175,.73)';ctx.lineWidth=Math.max(1.05,side*.0021);ctx.stroke();
    const inset=Math.min(.018,step*.09);
    ring(.885,start+inset,end-inset);
    ctx.strokeStyle=win?'#fff6d0':trim;ctx.lineWidth=c*(win?.034:.016);ctx.stroke();
    ring(.21,start+inset,end-inset);
    const alpha=ctx.globalAlpha;ctx.globalAlpha*=.66;ctx.lineWidth=c*.011;ctx.stroke();ctx.globalAlpha=alpha;
    ctx.save();ctx.rotate(mid);
    const full=nameOf(entry), numeric=/^[0-9０-９]+$/.test(full);
    const chars=graphemes?Array.from(graphemes.segment(full),part=>part.segment):Array.from(full);
    const outer=c*(numeric?.75:.78), inner=c*.255;
    const size=Math.max(side*.014,Math.min(side*(numeric?.080:.060),outer*step*.48));
    ctx.font='850 '+Math.round(size)+'px system-ui,sans-serif';
    ctx.textAlign='center';ctx.textBaseline='middle';
    const dark=win;
    ctx.fillStyle=dark?'#231605':'#fffaf0';
    ctx.shadowColor=dark?'transparent':'#160e0c99';ctx.shadowBlur=side*.004;ctx.shadowOffsetY=side*.002;
    const print=(glyph,r,maxWidth,sideways=false)=>{
      ctx.save();ctx.translate(r,0);ctx.rotate(Math.PI/2);
      if(sideways)ctx.rotate(Math.PI/2);
      ctx.fillText(glyph,0,0,maxWidth);ctx.restore();
    };
    if(numeric){
      print(full,outer,Math.max(1,2*outer*Math.sin(Math.min(step*.40,.85))));
    }else{
      const spacing=size*1.04;
      const capacity=Math.max(1,Math.floor((outer-inner)/spacing)+1);
      const line=chars.length>capacity?[...chars.slice(0,capacity-1),'⋮']:chars;
      for(let j=0;j<line.length;j++){
        const glyph=line[j], radius=outer-j*spacing;
        const width=Math.max(1,Math.min(size*1.15,2*radius*Math.sin(Math.min(step*.44,1.1))));
        print(glyph,radius,width,/^[ー―－–—〜～…（）「」『』【】〈〉《》［］]$/.test(glyph));
      }
    }
    ctx.restore();ctx.restore();
  });
  ring(.951);ctx.lineWidth=c*.019;ctx.strokeStyle='#472c19';ctx.stroke();
  ring(.968);ctx.lineWidth=c*.022;ctx.strokeStyle='#f5d891';ctx.stroke();
  ring(.989);ctx.lineWidth=c*.018;ctx.strokeStyle='#573718';ctx.stroke();
}
function setAngle(a){canvas.style.transform='rotate('+a+'deg)';}
function setResult(state,label,value){
  stage.dataset.phase=state;
  if(state!=='done'&&lit!==-1){lit=-1;draw();}
  result.dataset.state=state;el('resultLabel').textContent=label;
  const target=el('resultValue');target.textContent=value;
  const len=[...value].length;
  target.classList.toggle('long',len>8);
  target.classList.toggle('medium',len>3&&len<=8);
  target.classList.toggle('extra-long',len>20);
  target.classList.toggle('number-only',/^[0-9]{1,3}$/.test(value));
}
const remaining=()=>entries.filter(row=>!row.excluded&&!seen.has(row.id)).length;
function renderHistory(){
  const board=el('bingoBoard'), list=el('rouletteHistory');
  el('history').hidden=!bingo&&!history.length;
  stage.dataset.history=String(history.length>0);
  board.hidden=!bingo;list.hidden=bingo;
  el('historyTitle').textContent=bingo?'ビンゴ一覧':'これまでの結果';
  el('historyCount').textContent=bingo?bingoDraws.length+' / '+bingoMax:done+'回';
  if(bingo){
    const hit=new Set(bingoDraws), latest=bingoDraws.at(-1);
    if(board.children.length!==bingoMax){
      board.replaceChildren();
      board.style.setProperty('--bingo-cols',bingoMax===75?8:bingoMax===30?6:10);
      for(let i=1;i<=bingoMax;i++){
      const item=document.createElement('span');item.setAttribute('role','listitem');item.textContent=i;board.append(item);
      }
    }
    for(const [i,item] of Array.from(board.children).entries()){
      item.classList.toggle('drawn',hit.has(i+1));item.classList.toggle('latest',latest===i+1);
      item.setAttribute('aria-label',i+1+(hit.has(i+1)?'：抽選済み':'：未抽選'));
    }
  }else{
    const nodes=history.slice().reverse().map((id,i)=>{
      const item=document.createElement('li');item.value=done-i;
      const label=document.createElement('span');label.textContent=nameOf(entries[id]);item.append(label);return item;
    });
    list.replaceChildren(...nodes);list.scrollTop=0;
  }
}
function refreshMode(){
  stage.dataset.mode=bingo?'bingo':'roulette';
  stage.setAttribute('aria-label',bingo?'ビンゴ':'ルーレット');
  el('bingoMode').textContent=bingo?'ルーレットに戻る':'ビンゴモード';
  el('bingoMode').setAttribute('aria-pressed',String(bingo));
  if(bingo){
    const last=bingoDraws.at(-1);
    setResult(last?'done':'ready',last?'今回の数字':'ビンゴ',last?String(last):'1〜'+bingoMax);
  }else{
    const last=history.at(-1);
    if(last===undefined)setResult('ready','ルーレット','');
    else {
      const segment=E.sections(entries)[last];angle=E.normalized(-(segment.start+segment.end)/2);
      setAngle(angle);lit=last;setResult('done','結果',nameOf(entries[last]));draw();
    }
  }
  spin.textContent=bingo?'数字を引く':history.length?'もう一度回す':'回す';
  renderHistory();update();
}
function update(){
  count.value=numberCount;
  el('numberSetup').hidden=customOn||bingo;
  el('bingoMode').disabled=Boolean(job);
  el('bingoOptions').hidden=!bingo;bingoOption.disabled=Boolean(job);bingoOption.value=String(bingoMax);
  el('rouletteReset').hidden=bingo||!history.length;el('rouletteReset').disabled=Boolean(job);
  el('bingoReset').hidden=!bingo||!bingoDraws.length;el('bingoReset').disabled=Boolean(job);
  el('useCustom').checked=customOn;el('useCustom').disabled=Boolean(job);
  el('sound').textContent=sound?'音：オン':'音：オフ';el('sound').setAttribute('aria-pressed',String(sound));
  spin.disabled=Boolean(job)||(bingo&&bingoDraws.length>=bingoMax);skip.hidden=!job;
  const left=remaining(), roundStatus=el('roundStatus');
  roundStatus.hidden=!once||result.dataset.state==='spinning'||(left>0&&entries.some(row=>row.excluded));
  roundStatus.textContent=once?(left?'あと '+left+' 項目':'一巡しました'):'';
  if(bingo){
    roundStatus.hidden=Boolean(job)||!bingoDraws.length;
    roundStatus.textContent=bingoDraws.length===bingoMax?'すべての数字が出ました':'残り '+(bingoMax-bingoDraws.length)+' 個';
    spin.textContent=bingoDraws.length===bingoMax?'抽選終了':'数字を引く';
  }else if(once&&!left&&!job)spin.textContent='最初から回す';
  count.disabled=el('openSettings').disabled=Boolean(job);
  el('less').disabled=Boolean(job)||numberCount<=E.MIN;el('more').disabled=Boolean(job)||numberCount>=E.MAX;
}
function resetWheel(){
  entries=customOn?customRows:make(numberCount);
  once=customOn&&customOnce;
  done=0;seen.clear();history=[];angle=0;setAngle(0);
  spin.textContent='回す';setResult('ready','ルーレット','');
  save();renderHistory();update();draw();
}
function setCount(n){
  if(job||customOn)return;
  n=E.bound(Math.trunc(n)||numberCount,E.MIN,E.MAX);
  if(n===numberCount){update();return;}
  numberCount=n;resetWheel();
}
function play(freq,decay=.065,volume=.062){
  if(!sound||!audio||audio.state!=='running')return;
  const t=audio.currentTime,o=audio.createOscillator(),g=audio.createGain();
  o.type='triangle';o.frequency.value=freq;g.gain.setValueAtTime(volume,t);g.gain.exponentialRampToValueAtTime(.001,t+decay);
  o.connect(g);g.connect(audio.destination);o.start(t);o.stop(t+decay+.006);
}
function enableAudio(){
  if(!sound)return;
  try{audio??=new (window.AudioContext||window.webkitAudioContext)();audio.resume().catch(()=>{});}catch{}
}
function begin(){
  if(job||settings.open)return;
  enableAudio();
  if(bingo){
    const n=E.bingoPick(bingoDraws,E.randomIndex,bingoMax);
    if(n===undefined)return;
    job={bingoNumber:n};setResult('spinning','ビンゴ','抽選中…');update();
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)finish();
    else {play(490,.18);skip.focus({preventScroll:true});bingoTimer=setTimeout(finish,2180);}
    return;
  }
  if(once&&remaining()===0){
    done=0;seen.clear();history=[];save();renderHistory();draw();spin.textContent='回す';
  }
  const winner=E.select(entries,done,seen,E.randomIndex,once);
  if(!winner)return;
  const target=E.weightedTarget(angle,segments[winner.id],4,(E.randomIndex(31)-15)/100);
  const started=performance.now();
  job={winner,target,from:angle,started,previous:E.segmentAt(angle,segments).id,lastTick:-Infinity};
  setResult('spinning','ルーレット','回転中…');update();
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){finish();return;}
  skip.focus({preventScroll:true});frame=requestAnimationFrame(animate);
}
function animate(now){
  if(!job)return;
  const p=Math.max(0,Math.min(1,(now-job.started)/4400)), eased=1-Math.pow(1-p,3.3);
  const a=job.from+(job.target-job.from)*eased;
  setAngle(a);
  const index=E.segmentAt(a,segments).id;
  if(index!==job.previous){
    job.previous=index;
    if(now-job.lastTick>68){
      play(450+(index%5)*34,.035,.045);
      job.lastTick=now;
    }
  }
  const speed=(job.target-job.from)*3.3/4.4*Math.pow(1-p,2.3);
  needle.style.transform='rotate('+E.weightedPointer(a,segments,speed).toFixed(2)+'deg)';
  if(p===1){finish();return;}
  frame=requestAnimationFrame(animate);
}
function finish(){
  if(!job)return;
  if(job.bingoNumber!==undefined){
    const n=job.bingoNumber;job=null;clearTimeout(bingoTimer);
    bingoDraws.push(n);save();setResult('done','今回の数字',String(n));renderHistory();update();
    play(660,.17);setTimeout(()=>play(880,.27),85);
    (spin.disabled?el('bingoReset'):spin).focus({preventScroll:true});return;
  }
  const {winner,target}=job;job=null;cancelAnimationFrame(frame);needle.style.transform='';
  angle=E.normalized(target);setAngle(angle);
  done++;seen.add(winner.id);history.push(winner.id);if(history.length>200)history.shift();save();renderHistory();
  spin.textContent='もう一度回す';
  lit=winner.id;draw();
  setResult('done','結果',nameOf(winner));update();
  play(660,.17);setTimeout(()=>play(880,.27),85);
  spin.focus({preventScroll:true});
}
function refreshOdds(){
  if(!draft.length){el('ticketTotal').textContent='';return;}
  const valid=!E.validate(draft);
  const {counts,total}=valid?E.ticketOdds(draft,0,new Set(),el('once').checked):{counts:new Map(),total:0};
  const frameTotal=draft.every(row=>Number.isInteger(row.weight)&&row.weight>=1&&row.weight<=E.TICKET_MAX)
    ? draft.reduce((sum,row)=>sum+row.weight,0):null;
  el('ticketTotal').textContent=frameTotal===null?'枠数は1〜'+E.TICKET_MAX+'の整数で入力してください。':'盤面：全 '+frameTotal+' 枠'+(valid?'':'（出し方を確認すると初回確率を表示します）');
  Array.from(el('entries').children).forEach((wrap,i)=>{
    const odds=wrap.querySelector('.ticket-odds'), n=counts.get(i)||0;
    const percent=total?100*n/total:0;
    const str=!valid?'—':!n?'0%':n===total?'100%':percent<.1?'0.1%未満':percent>99.9?'99.9%超':percent.toFixed(1).replace(/\.0$/,'')+'%';
    odds.textContent=str;odds.setAttribute('aria-label',(i+1)+'番の初回の確率 '+str);
  });
}
function redrawSettings(){
  el('addEntry').disabled=draft.length>=E.MAX;
  el('clearEntries').disabled=!draft.length;
  el('emptyEntries').hidden=Boolean(draft.length);
  el('applyCustom').textContent=draft.length?'保存してカスタムを使う':'保存して数字ルーレットに戻る';
  const box=el('entries');box.replaceChildren();
  draft.forEach((row,i)=>{
    const wrap=document.createElement('div');wrap.className='entry';
    const input=document.createElement('input');input.type='text';input.maxLength=32;input.value=row.label;input.placeholder=String(i+1);input.setAttribute('aria-label',`${i+1}番 項目名`);
    input.addEventListener('input',()=>row.label=input.value);
    const mode=document.createElement('select');mode.setAttribute('aria-label',`${i+1}番 出し方`);
    for(const [value,label] of [['normal','通常'],['deadline','○回以内に出す'],['exclude','出さない']]){
      const op=document.createElement('option');op.value=value;op.textContent=label;mode.append(op);
    }
    mode.value=row.excluded?'exclude':row.deadline?'deadline':'normal';
    const deadline=document.createElement('input');deadline.type='number';deadline.min=1;deadline.max=60;deadline.step=1;deadline.inputMode='numeric';deadline.value=row.deadline||3;deadline.setAttribute('aria-label',`${i+1}番 何回以内`);
    const weight=document.createElement('input');weight.className='ticket-input';weight.type='number';weight.inputMode='numeric';
    weight.setAttribute('aria-label',`${i+1}番 枠数`);
    weight.min=1;weight.max=E.TICKET_MAX;weight.step=1;weight.value=row.weight;
    weight.addEventListener('input',()=>{row.weight=weight.valueAsNumber;refreshOdds();});
    const odds=document.createElement('output');odds.className='ticket-odds';
    deadline.className='deadline-input';
    const record=()=>{row.excluded=mode.value==='exclude';row.deadline=mode.value==='deadline'?(Number(deadline.value)||-1):0;
      deadline.hidden=mode.value!=='deadline';};
    mode.addEventListener('change',()=>{record();refreshOdds();});
    deadline.addEventListener('input',()=>{record();refreshOdds();});record();
    const modeField=document.createElement('div');modeField.className='draw-rule';
    const deadlineField=document.createElement('label');deadlineField.className='deadline-field';
    deadlineField.append(deadline,' 回以内');
    const syncDeadline=()=>{deadlineField.hidden=deadline.hidden;};
    mode.addEventListener('change',syncDeadline);syncDeadline();
    modeField.append(mode,deadlineField);
    const remove=document.createElement('button');remove.type='button';remove.className='minor remove-entry';
    remove.textContent='×';
    remove.setAttribute('aria-label',`${i+1}番の項目を削除`);
    remove.addEventListener('click',()=>{
      draft.splice(i,1);draft.forEach((item,j)=>item.id=j);
      el('error').textContent='';redrawSettings();
      // Keep repeated deletions on the remove buttons, not the text fields.
      const nextRemove=box.children[Math.min(i,draft.length-1)]?.querySelector('.remove-entry:not(:disabled)');
      (nextRemove||el('addEntry')).focus({preventScroll:true});
    });
    wrap.append(input,weight,modeField,odds,remove);box.append(wrap);
  });
  refreshOdds();
}
el('less').addEventListener('click',()=>setCount(numberCount-1));
el('more').addEventListener('click',()=>setCount(numberCount+1));
count.addEventListener('change',()=>setCount(Number(count.value)));
count.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();setCount(Number(count.value));spin.focus();}});
el('useCustom').addEventListener('change',()=>{
  if(job)return;
  if(el('useCustom').checked&&customRows.length<E.MIN){
    el('useCustom').checked=false;el('openSettings').click();return;
  }
  customOn=el('useCustom').checked;resetWheel();
});
el('bingoMode').addEventListener('click',()=>{if(!job&&!settings.open){bingo=!bingo;save();refreshMode();}});
bingoOption.addEventListener('change',()=>{
  const max=Number(bingoOption.value);
  if(!bingo||job||!E.BINGO_RANGES.includes(max))return;
  bingoRounds[bingoMax]=bingoDraws;
  bingoMax=max;bingoDraws=bingoRounds[max]??[];
  save();refreshMode();
});
el('rouletteReset').addEventListener('click',()=>{
  if(bingo||job||!history.length||!window.confirm('これまでの抽選結果を消して、最初から回しますか？ 項目や出し方の設定は残ります。'))return;
  resetWheel();spin.focus({preventScroll:true});
});
el('bingoReset').addEventListener('click',()=>{
  if(!bingo||job||!bingoDraws.length||!window.confirm('この範囲で出た数字を消して、ビンゴを最初から始めますか？'))return;
  bingoDraws=[];save();refreshMode();spin.focus({preventScroll:true});
});
spin.addEventListener('click',begin);skip.addEventListener('click',finish);
el('sound').addEventListener('click',()=>{sound=!sound;enableAudio();if(sound)play(660);save();update();});
function showProjection(on){
  projection=on;document.body.classList.toggle('projection',on);
  el('projection').textContent=on?'投影を終了':'投影モード';
  el('projection').setAttribute('aria-pressed',String(on));
  if(!on&&document.fullscreenElement)document.exitFullscreen?.().catch(()=>{});
  if(on&&!document.fullscreenElement)document.documentElement.requestFullscreen?.().catch(()=>{});
  draw(); 
}
el('projection').addEventListener('click',()=>showProjection(!projection));
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&projection)showProjection(false);});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&projection&&!document.fullscreenElement)showProjection(false);});
el('openSettings').addEventListener('click',()=>{
  if(job||projection)return;
  draft=make(customRows.length,customRows);el('once').checked=customOnce;
  draftBaseline=JSON.stringify(snapshot());closePresetConfirm();el('presetName').value='';
  el('presetStatus').textContent='';refreshPresets();el('presetPanel').open=false;el('error').textContent='';redrawSettings();settings.showModal();
});
el('addEntry').addEventListener('click',()=>{
  if(draft.length>=E.MAX)return;
  draft.push({id:draft.length,label:'',deadline:0,excluded:false,weight:1});
  el('error').textContent='';redrawSettings();
});
el('addRewardExamples').addEventListener('click',()=>{
  if(draft.length&&!isBlankSetup(draft)&&!window.confirm('編集中の項目を、ご褒美10選に入れ替えますか？ 名前を付けて保存した設定は残ります。'))return;
  draft=rewardRows();el('once').checked=false;el('error').textContent='';redrawSettings();
});
el('clearEntries').addEventListener('click',()=>{
  if(!draft.length||!window.confirm('編集中の項目をすべて消しますか？ 名前を付けて保存した設定は残ります。'))return;
  draft=[];el('once').checked=false;el('error').textContent='';redrawSettings();el('addEntry').focus({preventScroll:true});
});
el('once').addEventListener('change',refreshOdds);
el('closeSettings').addEventListener('click',()=>settings.close());
el('clearRules').addEventListener('click',()=>{draft.forEach(e=>{e.deadline=0;e.excluded=false;});el('error').textContent='';redrawSettings();});
el('form').addEventListener('submit',e=>{
  e.preventDefault();
  if(!draft.length){
    const wasCustom=customOn;customRows=[];customOn=false;customOnce=false;
    if(wasCustom)resetWheel();else{save();update();}
    settings.close();return;
  }
  const message=E.validate(draft);
  if(message){el('error').textContent=message;return;}
  useConfig(snapshot());
});
const watch=new ResizeObserver(draw);watch.observe(canvas);
refreshMode();draw();
