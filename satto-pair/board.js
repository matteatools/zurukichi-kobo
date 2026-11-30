'use strict';
// Widths are expressed in em, measured in the actual rendered typeface.
function bestBoard(width,height,groups,cap=46,heading=28){
  const n=groups.length, gap=8, pad=20, rowGap=3;
  if(!n||width<1||height<1)return null;
  const longest=Math.max(...groups.map(g=>g.length));
  let best=null;
  for(let cols=1;cols<=Math.min(n,12);cols++){
    const rows=Math.ceil(n/cols), w=(width-(cols-1)*gap)/cols, h=(height-(rows-1)*gap)/rows;
    for(let across=1;across<=Math.min(longest,4);across++){
      const lineCount=Math.ceil(longest/across), cell=(w-pad-(across-1)*8)/across;
      const maxName=Math.max(...groups.flat());
      // Prefer using more available width and height over squeezing names.
      const font=Math.min(cap,(cell-3)/maxName, (h-heading-4-(lineCount-1)*rowGap)/(lineCount*1.23));
      // Once labels are large enough, avoid very tall, narrow cards full of blank space.
      const score=font - (cols*rows-n)*.17 - Math.max(0,across-2)*.32 - Math.max(0,w/h-4)*.15 - Math.max(0,h/w-2)*1.5;
      if(font>0&&(!best||score>best.score))best={cols,rows,across,font:Math.floor(font*10)/10,score};
    }
  }
  return best;
}
function fitBoard(board){
  const mq=matchMedia('(min-width: 760px) and (min-height: 420px) and (orientation: landscape)');
  const ctx=document.createElement('canvas').getContext('2d');
  let frame,groups=null;
  function layout(){
    if(!mq.matches||!board.childElementCount||!board.clientWidth||!board.clientHeight||!ctx)return;
    if(!groups){
      const first=board.querySelector('.member b'), fs=getComputedStyle(first);
      ctx.font=fs.fontWeight+' 100px '+fs.fontFamily;
      groups=[...board.querySelectorAll('.group')].map(g=>[...g.querySelectorAll('.member')].map(el=>ctx.measureText(el.querySelector('b').textContent).width/100));
    }
    const css=getComputedStyle(board), sides=keys=>keys.reduce((n,k)=>n+parseFloat(css[k]),0);
    const heading=(board.querySelector('.group p')?.offsetHeight||22)+6;
    const best=bestBoard(board.clientWidth-sides(['paddingLeft','paddingRight']),board.clientHeight-sides(['paddingTop','paddingBottom']),groups,board.classList.contains('number-board')?60:46,heading);
    if(!best)return;
    for(const [key,val] of Object.entries({'cols':best.cols,'rows':best.rows,'across':best.across,'name-size':best.font+'px'}))board.style.setProperty('--'+key,val);
  }
  const request=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(layout);};
  new ResizeObserver(request).observe(board);
  mq.addEventListener('change',request);
  document.fonts?.ready.then(()=>{groups=null;request();});
  return ()=>{groups=null;request();};
}
const LEVELS={small:[105,1120,0],large:[65,1750,0]};
function partyLevel(value){
  if(value===true||value==='medium')return 'small';
  return Object.hasOwn(LEVELS,value)?value:'off';
}
function revealDelay(index,count,level='small'){
  const [step,max,start]=LEVELS[partyLevel(level)]??[0,0,0];
  return Math.round(start+index*Math.min(step,max/Math.max(1,count-1)));
}
function badgeStyle(attendanceNumber){
  if(!Number.isInteger(attendanceNumber)||attendanceNumber<1||attendanceNumber>40)return null;
  const i=attendanceNumber-1;
  return {hue:i%10,pattern:Math.floor(i/10)};
}
const vortexRuns=new WeakMap();
const VORTEX_SPIN=1320,VORTEX_FLIGHT=510;
function vortexDuration(index,count){
  return VORTEX_SPIN+revealDelay(index,count,'large')+VORTEX_FLIGHT;
}
function vortexFrames(index,count,cx,cy,rx,ry,finish){
  const angle=index/count*Math.PI*2;
  const wait=revealDelay(index,count,'large'), duration=vortexDuration(index,count);
  const ease='cubic-bezier(.21,.65,.25,1)';
  const v=[];
  for(let k=0;k<=20;k++){
    const t=k/20,r=1-.78*(1-(1-t)**2),a=angle+t*Math.PI*4.5;
    v.push({offset:t*VORTEX_SPIN/duration,x:cx+Math.cos(a)*rx*r,y:cy+Math.sin(a)*ry*r,scale:1-.55*t,opacity:k===0?0:1});
  }
  const samples=Math.ceil(wait/67);
  for(let i=1;i<=samples;i++){
    const elapsed=i*wait/samples,a=angle+Math.PI*4.5+elapsed*Math.PI/360,r=.14+.08*Math.exp(-elapsed/190);
    v.push({offset:(VORTEX_SPIN+elapsed)/duration,x:cx+Math.cos(a)*rx*r,y:cy+Math.sin(a)*ry*r,scale:.45,opacity:1});
  }
  v.at(-1).easing=ease;
  v.push({offset:1,x:finish.x,y:finish.y,scale:1,opacity:1});
  return v;
}
function playVortex(board){
  const members=[...board.querySelectorAll('.member')], animations=[];
  if(!members.length||typeof members[0].animate!=='function')return;
  const layer=document.createElement('div');layer.className='vortex-layer';layer.setAttribute('aria-hidden','true');
  const core=document.createElement('div');core.className='vortex-core';layer.append(core);
  board.classList.add('is-vortex');
  let timer=0,done=false;
  const finish=()=>{
    if(done)return;done=true;clearTimeout(timer);window.removeEventListener('resize',finish);
    for(const a of animations)a.cancel();
    layer.remove();
    if(vortexRuns.get(board)===finish){board.classList.remove('is-vortex');vortexRuns.delete(board);}
  };
  vortexRuns.set(board,finish);
  window.addEventListener('resize',finish,{once:true});
  const runTime=vortexDuration(members.length-1,members.length);
  core.style.setProperty('--vortex-time',runTime+'ms');
  timer=setTimeout(finish,runTime+650);
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    if(done)return;
    if(!members[0].isConnected){finish();return;}
    board.append(layer);
    const rect=board.getBoundingClientRect(), width=board.clientWidth;
    const visible=Math.min(board.clientHeight,Math.max(190,innerHeight-rect.top));
    const cx=width/2,cy=visible/2,rx=Math.max(70,width*.39),ry=Math.max(56,visible*.37);
    core.style.left=cx+'px';core.style.top=cy+'px';
    const font=Math.max(13,Math.min(width/18,31));
    for(const [i,member] of members.entries()){
      const text=member.querySelector('b');
      const coords=text.getBoundingClientRect();
      const chip=document.createElement('b');chip.className='vortex-chip';
      chip.textContent=text.textContent;
      if(text.dataset.genderColor)chip.dataset.genderColor=text.dataset.genderColor;
      chip.style.fontSize=font+'px';
      if(member.dataset.hue!==undefined){
        chip.dataset.hue=member.dataset.hue;
        chip.dataset.pattern=member.dataset.pattern;
      }
      layer.append(chip);
      const target={x:coords.left+coords.width/2-rect.left,y:coords.top+coords.height/2-rect.top};
      const ratio=Math.min(1.85,Math.max(.7,parseFloat(getComputedStyle(text).fontSize)/font));
      const frames=vortexFrames(i,members.length,cx,cy,rx,ry,target).map(({offset,x,y,scale,opacity,easing})=>{
        return {offset,opacity,easing,transform:'translate('+x+'px,'+y+'px) translate(-50%,-50%) scale('+(offset===1?ratio:scale)+')'};
      });
      // The real label takes over on landing, so there is no text jump.
      const anim=chip.animate(frames,{duration:vortexDuration(i,members.length),fill:'both'});
      animations.push(anim);
      anim.finished.then(()=>{member.classList.add('vortex-landed');chip.hidden=true;},()=>{});
    }
    Promise.allSettled(animations.map(a=>a.finished)).then(finish);
  }));
}
function showBoard(board,groups,{numbers=false,party='off',genderColors=[],badgeNumbers=[]}={}){
  vortexRuns.get(board)?.();
  board.classList.toggle('number-board',numbers);
  const level=partyLevel(party);
  const animated=level!=='off'&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
  renderBoard(board,groups);
  const badgeIds=new Map(Array.isArray(badgeNumbers)?badgeNumbers.filter(row=>Array.isArray(row)&&row.length===2):[]);
  const colors=new Map(Array.isArray(genderColors)?genderColors.filter(row=>Array.isArray(row)&&row.length===2&&['boy','girl'].includes(row[1])):[]);
  for(const text of board.querySelectorAll('.member b')){
    const gender=colors.get(text.textContent);
    if(gender)text.dataset.genderColor=gender;
    const id=badgeIds.get(text.textContent)??(numbers?Number(text.textContent):0);
    const badge=badgeStyle(id);
    if(badge){
      const tag=text.parentElement;
      tag.dataset.hue=badge.hue;tag.dataset.pattern=badge.pattern;
    }
  }
  const total=board.children.length;
  for(const [index,group] of [...board.children].entries()){
    if(animated&&level!=='large'){
      group.style.setProperty('--reveal-delay',revealDelay(index,total,level)+'ms');
      group.classList.add('party-pop','party-'+level);
    }
  }
  if(animated&&level==='large')playVortex(board);
}
if(typeof module!=='undefined')module.exports={bestBoard,revealDelay,badgeStyle,partyLevel,vortexFrames,vortexDuration};
