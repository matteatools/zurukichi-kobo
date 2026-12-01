'use strict';
const pairKey=(a,b)=>a<b?a+':'+b:b+':'+a;
function targetSizes(n,k,remainderTeam=false){
  if(n<2) return [];
  if(!remainderTeam){
    // Spread the remainder over all teams; cap the count to avoid singletons.
    const count=Math.min(Math.ceil(n/k),Math.floor(n/2)),base=Math.floor(n/count),extra=n%count;
    return Array.from({length:count},(_,i)=>base+(i<extra?1:0));
  }
  const groups=Array(Math.floor(n/k)).fill(k), extra=n%k;
  if(extra>1) groups.push(extra);
  if(extra===1){
    groups.pop();
    if(k===2) groups.push(3);
    else groups.push(Math.ceil((k+1)/2),Math.floor((k+1)/2));
  }
  return groups;
}
function shuffled(items,random){
  const r=[...items];
  for(let i=r.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[r[i],r[j]]=[r[j],r[i]];}
  return r;
}
function togetherUnits(people,rules=[]){
  const parent=new Map();
  function root(n){
    if(!parent.has(n))parent.set(n,n);
    if(parent.get(n)!==n)parent.set(n,root(parent.get(n)));
    return parent.get(n);
  }
  // Merge overlapping rules before removing absentees, so a missing member
  // does not split a set of people who were specified as one team.
  for(const rule of rules){
    if(!rule.length)continue;
    for(const n of rule.slice(1))parent.set(root(n),root(rule[0]));
  }
  const units=new Map();
  for(const n of people){const key=root(n);if(!units.has(key))units.set(key,[]);units.get(key).push(n);}
  return [...units.values()];
}
function groupNumbers(numbers,mode,blocked,opts={}){
  if(numbers.length<2) return {status:'too-few'};
  const random=opts.random??Math.random, budget=opts.budget??160000, deadline=Date.now()+(opts.ms??450);
  const people=shuffled(numbers,random), eligible=new Set(people);
  const forced=new Set((opts.leaders??[]).filter(n=>eligible.has(n)));
  const sizes=targetSizes(people.length,mode,opts.remainderTeam===true);
  const balance=opts.balance;
  const forbidden=new Set();
  for(const rule of blocked){
    const active=rule.filter(n=>eligible.has(n));
    if(active.length>sizes.length)return {status:'impossible',reason:'apart-capacity',capacity:sizes.length};
    for(const [i,a] of active.entries())for(const b of active.slice(i+1))forbidden.add(pairKey(a,b));
  }
  const units=togetherUnits(people,opts.together).map(members=>({
    members,size:members.length,leaders:members.filter(n=>forced.has(n)).length,
    boys:balance?members.filter(n=>balance.isBoy(n)).length:0
  }));
  for(const unit of units){
    if(unit.size>Math.max(...sizes))return {status:'impossible',reason:'together-capacity',capacity:Math.max(...sizes)};
    if(unit.members.some((a,i)=>unit.members.slice(i+1).some(b=>forbidden.has(pairKey(a,b)))))return {status:'impossible',reason:'conflict'};
  }
  const compatible=units.map(a=>units.map(b=>a!==b&&
    !a.members.some(x=>b.members.some(y=>forbidden.has(pairKey(x,y))))));
  const ok=(a,b)=>compatible[a][b];
  const history=opts.pairHistory??Object.fromEntries((opts.previous??[])
    .flatMap(g=>g.members.flatMap((a,i)=>g.members.slice(i+1).map(b=>[pairKey(a,b),1]))));
  const meetings=(a,b)=>{
    const n=history[pairKey(a,b)];
    return Number.isSafeInteger(n)&&n>0?Math.min(n,1000000):0;
  };
  const maxMeetings=Math.max(0,...people.flatMap((a,i)=>people.slice(i+1).map(b=>meetings(a,b))));
  // First minimize the number of familiar pairs, then how often they met.
  const familiarWeight=maxMeetings*people.length*(people.length-1)/2+1;
  const costs=units.map(a=>units.map(b=>a===b?0:a.members.reduce((sum,x)=>sum+
    b.members.reduce((n,y)=>{const count=meetings(x,y);return n+(count?familiarWeight+count:0);},0),0)));
  const groupCost=group=>group.reduce((sum,a,i)=>sum+group.slice(i+1).reduce((n,b)=>n+costs[a][b],0),0);
  const resultCost=groups=>groups.reduce((sum,group)=>sum+groupCost(group),0);
  let effort=0, timed=false;
  const dead=new Set();
  function stop(){return timed ||= (++effort>budget || Date.now()>deadline);}
  function solve(left,available,limit=Infinity){
    if(!left.length) return [];
    if(stop()) return null;
    const key=available.join(',')+'|'+left.join(',')+'|'+limit;
    if(dead.has(key)) return null;
    const leftForced=left.reduce((n,id)=>n+units[id].leaders,0);
    const leftBoys=balance?left.reduce((n,id)=>n+units[id].boys,0):0;
    const bounds=balance?available.map(k=>balance.quota(k)).reduce(([a,b],[c,d])=>[a+c,b+d],[0,0]):null;
    if(bounds&&(leftBoys<bounds[0]||leftBoys>bounds[1]))return null;
    let pivot, partners, capacity=Infinity;
    const min=Math.min(...available);
    for(const a of left){
      const neighbors=left.filter(b=>b!==a&&ok(a,b));
      const room=units[a].size+neighbors.reduce((n,id)=>n+units[id].size,0);
      if(room<min){dead.add(key);return null;}
      if(!partners||room<capacity||
        (room===capacity&&(units[a].size>units[pivot].size||
          (units[a].size===units[pivot].size&&units[a].leaders>units[pivot].leaders)))){
        pivot=a;partners=neighbors;capacity=room;
      }
    }
    function* choices(g,rest,need,quota=null,boys=0,leaders=0,leaderTarget=null,cost=0){
      if(stop()) return;
      if(cost>limit)return;
      const room=rest.reduce((n,id)=>n+units[id].size,0);
      if(room<need)return;
      if(leaderTarget!==null){
        const possible=rest.reduce((n,id)=>n+units[id].leaders,0);
        if(leaders>leaderTarget||leaders+Math.min(need,possible)<leaderTarget||
          leaders+Math.max(0,need-(room-possible))>leaderTarget)return;
      }
      if(quota){
        const possible=rest.reduce((n,id)=>n+units[id].boys,0);
        if(boys>quota[1]||boys+Math.min(need,possible)<quota[0]||boys+Math.max(0,need-(room-possible))>quota[1])return;
      }
      if(!need){yield g;return;}
      const added=id=>g.reduce((sum,a)=>sum+costs[a][id],0);
      const ordered=maxMeetings?rest.slice().sort((a,b)=>added(a)-added(b)):rest;
      for(let i=0;i<ordered.length&&!timed;i++){
        const n=ordered[i],nextCost=cost+added(n);
        if(units[n].size>need)continue;
        if(nextCost>limit)continue;
        yield* choices([...g,n],ordered.slice(i+1).filter(m=>ok(m,n)),need-units[n].size,quota,boys+units[n].boys,leaders+units[n].leaders,leaderTarget,nextCost);
      }
    }
    for(const k of new Set(available)){
      if(k<units[pivot].size||k>capacity) continue;
      const remaining=available.slice(), index=remaining.indexOf(k); remaining.splice(index,1);
      // Units too large for every later team must fit in this one. In particular,
      // do not spend the only 8-person slot while a required group of 8 remains.
      const largestRemaining=Math.max(0,...remaining);
      const required=[pivot,...left.filter(id=>id!==pivot&&units[id].size>largestRemaining)];
      const requiredSize=required.reduce((sum,id)=>sum+units[id].size,0);
      if(requiredSize>k||required.some((a,i)=>required.slice(i+1).some(b=>!ok(a,b))))continue;
      const candidates=partners.filter(id=>!required.includes(id)&&required.every(a=>ok(a,id)));
      const requiredBoys=required.reduce((sum,id)=>sum+units[id].boys,0);
      const requiredLeaders=required.reduce((sum,id)=>sum+units[id].leaders,0);
      let quota=null;
      if(balance){
        const [low,high]=balance.quota(k);
        quota=[Math.max(low,leftBoys-(bounds[1]-high)),Math.min(high,leftBoys-(bounds[0]-low))];
        if(quota[0]>quota[1])continue;
      }
      // Leader counts order the search; they never rule out an otherwise valid team.
      // Try counts near the remaining average first, then every other possible count.
      const average=leftForced/available.length;
      const targets=leftForced?Array.from({length:Math.min(k,leftForced)+1},(_,n)=>n)
        .sort((a,b)=>Math.abs(a-average)-Math.abs(b-average)||b-a):[null];
      for(const target of targets){
        for(const group of choices(required,candidates,k-requiredSize,quota,requiredBoys,requiredLeaders,target,groupCost(required))){
          const result=solve(left.filter(n=>!group.includes(n)),remaining,limit-groupCost(group));
          if(result) return [group,...result];
          if(timed) return null;
        }
        if(timed) return null;
      }
      if(timed) return null;
    }
    dead.add(key);
    return null;
  }
  const all=units.map((_,id)=>id);
  let result=solve(all,sizes);
  if(!result) return {status:timed?'search-limit':'impossible'};
  // Keep a valid fallback before seeking better histories within the same budget.
  // Pairs inside a required-together unit cannot change, so omit their constant cost.
  if(maxMeetings&&resultCost(result)>0){
    const fresh=solve(all,sizes,0);
    if(fresh)result=fresh;
    for(let attempt=0;!timed&&resultCost(result)>0&&attempt<16;attempt++){
      const better=solve(all,sizes,resultCost(result)-1);
      if(!better)break;
      result=better;
    }
  }
  return {status:'ok',groups:shuffled(result,random).map(group=>{
    const members=group.flatMap(id=>units[id].members).sort((a,b)=>a-b);
    return {members,leader:members.find(n=>forced.has(n))??(opts.autoLeader?members[Math.floor(random()*members.length)]:null)};
  })};
}
function groupRoster(people,mode,blocked,opts={},policy='random',gender=[]){
  if(people.length<2||policy==='random')return groupNumbers(people,mode,blocked,opts);
  if(people.some(p=>!['boy','girl'].includes(gender[p-1])))return {status:'gender-missing'};
  const boys=people.filter(p=>gender[p-1]==='boy'), girls=people.filter(p=>gender[p-1]==='girl');
  if(policy==='balanced'){
    const key=new Set(boys);
    return groupNumbers(people,mode,blocked,{...opts,balance:{isBoy:n=>key.has(n),quota:k=>[Math.floor(k*boys.length/people.length),Math.ceil(k*boys.length/people.length)]}});
  }
  if(policy==='separate'){
    if(boys.length===1||girls.length===1)return {status:'gender-alone'};
    if(togetherUnits(people,opts.together).some(unit=>new Set(unit.map(n=>gender[n-1])).size>1))return {status:'impossible',reason:'gender-together'};
    const groups=[];
    for(const set of [boys,girls]){
      if(!set.length)continue;
      const result=groupNumbers(set,mode,blocked,opts);
      if(result.status!=='ok')return result;
      groups.push(...result.groups);
    }
    return {status:'ok',groups:shuffled(groups,opts.random??Math.random)};
  }
  return groupNumbers(people,mode,blocked,opts);
}
const writeProjection=groups=>groups.map(g=>g.members.join('-')+(g.leader?'~'+g.leader:'')).join('.');
function readProjection(value){
  if(value.length>250||!/^\d{1,2}(?:-\d{1,2}){1,7}(?:~\d{1,2})?(?:\.\d{1,2}(?:-\d{1,2}){1,7}(?:~\d{1,2})?)*$/.test(value)) return [];
  const groups=value.split('.').map(raw=>{const [m,l]=raw.split('~');return {members:m.split('-').map(Number),leader:l?+l:null};});
  const all=groups.flatMap(g=>g.members);
  return all.length<=50&&new Set(all).size===all.length&&all.every(n=>n>=1&&n<=50)&&groups.every(g=>g.leader===null||g.members.includes(g.leader))?groups:[];
}
function renderBoard(board,groups){
  board.replaceChildren(...groups.map((g,i)=>{
    const item=document.createElement('article'); item.className='group';
    const label=document.createElement('p');label.className='team-label';
    const prefix=document.createElement('span');prefix.textContent='チーム ';
    const index=document.createElement('b');index.textContent=String(i+1);label.append(prefix,index);
    const numbers=document.createElement('div');numbers.className='members';
    for(const n of g.members){
      const number=document.createElement('div');number.className='member';
      const digit=document.createElement('b');digit.textContent=n;number.append(digit);
      numbers.append(number);
    }
    item.append(label,numbers);return item;
  }));
}
if(typeof module!=='undefined') module.exports={pairKey,targetSizes,groupNumbers,groupRoster,readProjection,writeProjection};
