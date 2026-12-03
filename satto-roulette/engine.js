'use strict';
(function(root){
  const MIN=2, MAX=60, TICKET_MAX=999;
  const bound = (n,min,max) => Math.max(min, Math.min(max,n));
  function randomIndex(n) {
    if (!Number.isInteger(n)||n<1) throw RangeError('抽選候補がありません');
    if (!globalThis.crypto?.getRandomValues) return Math.floor(Math.random()*n);
    const cap=Math.floor(4294967296/n)*n, a = new Uint32Array(1);
    do globalThis.crypto.getRandomValues(a); while(a[0]>=cap);
    return a[0]%n;
  }
  function validate(entries) {
    if (!Array.isArray(entries)||entries.length<MIN||entries.length>MAX) return '項目は2〜60個にしてください。';
    if(entries.some(x=>x.weight!==undefined&&
      (!Number.isInteger(x.weight)||x.weight<1||x.weight>TICKET_MAX)))
      return '枠数は1〜'+TICKET_MAX+'の整数で入力してください。';
    if(entries.every(x=>x.excluded)) return '少なくとも1項目は出るようにしてください。';
    if(entries.some(x=>x.deadline!==0&&(!Number.isInteger(x.deadline)||x.deadline<1||x.deadline>MAX||x.excluded)))return '条件を確認してください。回数は1〜60の整数で入力してください。';
    if(!fits(entries.filter(x=>x.deadline).map(x=>x.deadline),0))return '指定された回数内にすべて出せません。期限を延ばすか、条件を減らしてください。';
    return '';
  }
  const fits = (deadlines,done) => [...deadlines].sort((a,b)=>a-b).every((d,i)=>d>=done+i+1);
  function eligible(entries, done, seen, once=false) {
    const pending=entries.filter(x=>x.deadline&&!seen.has(x.id));
    return entries.filter(x=>!x.excluded && (!once||!seen.has(x.id)) && fits(pending.filter(p=>p.id!==x.id).map(p=>p.deadline),done+1));
  }
  const weight=row=>Number.isInteger(row.weight)
    ? bound(row.weight,1,TICKET_MAX):1;
  function ticketOdds(entries,done,seen,once=false){
    const counts=new Map(eligible(entries,done,seen,once).map(row=>[row.id,weight(row)]));
    return {counts,total:[...counts.values()].reduce((sum,n)=>sum+n,0)};
  }
  function select(entries,done,seen,random=randomIndex,once=false) {
    const list=eligible(entries,done,seen,once);
    if(!list.length)return undefined;
    let ticket=random(list.reduce((sum,row)=>sum+weight(row),0));
    return list.find(row=>(ticket-=weight(row))<0);
  }
  function sections(entries){
    const total=entries.reduce((sum,row)=>sum+weight(row),0);
    let offset=0;
    return entries.map((row,i)=>{const start=offset*360/total;
      offset+=weight(row);
      return {id:row.id,start,end:i===entries.length-1?360:offset*360/total};
    });
  }
  function segmentAt(angle,segments){
    const a=normalized(-angle);
    return segments.find(s=>a<s.end)??segments[segments.length-1];
  }
  function weightedTarget(from,segment,turns=4,jitter=0){
    const desired=-(segment.start+(segment.end-segment.start)*(.5+jitter));
    return from+turns*360+normalized(desired-from);
  }
  function weightedPointer(angle,segments,speed){
    const a=normalized(-angle), seg=segmentAt(angle,segments);
    const width=seg.end-seg.start, before=Math.min(9,width*.32);
    const after=Math.min(width*.42,Math.max(width*.18,speed*.14));
    const amplitude=7.5*Math.sqrt(bound(speed/210,0,1));
    const smooth=t=>t*t*(3-2*t);
    if(a-seg.start<before)return amplitude*smooth(1-(a-seg.start)/before);
    if(seg.end-a<after)return amplitude*(1-smooth((seg.end-a)/after));
    return 0;
  }
  function normalized(angle){return (angle%360+360)%360;}
  function targetAngle(from,id,count,turns=4,jitter=0) {
    const preferred = -((id+.5+jitter)*360/count);
    return from + turns*360 + normalized(preferred-from);
  }
  function landed(angle,count){return Math.min(count-1,Math.floor(normalized(-angle)*count/360));}
  // One continuous contact curve on both sides of each divider.
  // Its amplitude follows wheel speed, so there is no end-of-spin kick.
  function pointerFlex(angle,count,speed) {
    const slice=360/count, phase=((angle%slice)+slice)%slice;
    const before=Math.min(9,slice*.32);
    const after=Math.min(slice*.42,Math.max(slice*.18,speed*.14));
    const amplitude=7.5*Math.sqrt(bound(speed/210,0,1));
    const smooth=t=>t*t*(3-2*t);
    if(phase>slice-before)return amplitude*smooth((phase-slice+before)/before);
    if(phase<after)return amplitude*(1-smooth(phase/after));
    return 0;
  }
  const BINGO_MAX=75, BINGO_RANGES=Object.freeze([30,50,75,90]);
  function bingoPick(drawn,random=randomIndex,max=BINGO_MAX){
    if(!BINGO_RANGES.includes(max))return undefined;
    const seen=new Set(drawn), remaining=[];
    for(let n=1;n<=max;n++)if(!seen.has(n))remaining.push(n);
    return remaining.length?remaining[random(remaining.length)]:undefined;
  }
  root.Roulette={BINGO_MAX,BINGO_RANGES,bingoPick,TICKET_MAX,ticketOdds,weight,sections,segmentAt,weightedTarget,weightedPointer,pointerFlex,MIN,MAX,bound,validate,eligible,select,randomIndex,normalized,targetAngle,landed};
  if(typeof module!=='undefined')module.exports=root.Roulette;
})(globalThis);
