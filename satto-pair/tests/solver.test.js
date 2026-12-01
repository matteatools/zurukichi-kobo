'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {targetSizes,groupNumbers,groupRoster}=require('../solver.js');
const people=n=>Array.from({length:n},(_,i)=>i+1);
const teamOf=(result,n)=>result.groups.findIndex(g=>g.members.includes(n));
function check(result,participants,apart=[],together=[]){
  assert.equal(result.status,'ok');
  assert.deepEqual(result.groups.flatMap(g=>g.members).sort((a,b)=>a-b),participants.slice().sort((a,b)=>a-b));
  assert(result.groups.every(g=>g.members.length>=2&&g.members.length<=8));
  for(const rule of apart){
    const active=rule.filter(n=>participants.includes(n));
    assert.equal(new Set(active.map(n=>teamOf(result,n))).size,active.length);
  }
  for(const rule of together){
    const active=rule.filter(n=>participants.includes(n));
    assert(new Set(active.map(n=>teamOf(result,n))).size<=1);
  }
}

test('2〜40人、2〜8人チームでは、全員を一度ずつ分けて人数差を1以内にする',()=>{
  for(let n=2;n<=40;n++)for(let size=2;size<=8;size++){
    const result=groupNumbers(people(n),size,[]);
    check(result,people(n));
    const sizes=result.groups.map(g=>g.members.length);
    assert(Math.max(...sizes)-Math.min(...sizes)<=1,JSON.stringify({n,size,sizes}));
  }
});
test('36人で8人を選ぶと、通常は8・7・7・7・7人にする',()=>{
  const result=groupNumbers(people(36),8,[]);
  check(result,people(36));
  assert.deepEqual(result.groups.map(g=>g.members.length).sort((a,b)=>b-a),[8,7,7,7,7]);
  assert.deepEqual(targetSizes(30,8),[8,8,7,7]);
  assert.deepEqual(targetSizes(35,8),[7,7,7,7,7]);
  assert.deepEqual(targetSizes(33,8),[7,7,7,6,6]);
});
test('端数チームを明示的に選んだ場合だけ8・8・8・8・4人にする',()=>{
  const result=groupNumbers(people(36),8,[],{remainderTeam:true});
  check(result,people(36));
  assert.deepEqual(result.groups.map(g=>g.members.length).sort((a,b)=>b-a),[8,8,8,8,4]);
  assert.deepEqual(targetSizes(33,8,true),[8,8,8,5,4]);
  const off=groupNumbers(people(36),8,[],{remainderTeam:false});
  assert.deepEqual(off.groups.map(g=>g.members.length).sort((a,b)=>b-a),[8,7,7,7,7]);
});
test('端数チーム設定でも1人チームは作らず、全員を一度ずつ分ける',()=>{
  for(let n=2;n<=40;n++)for(let size=2;size<=8;size++){
    check(groupNumbers(people(n),size,[],{remainderTeam:true}),people(n));
  }
  assert.deepEqual(targetSizes(5,2),[3,2]);
  assert.deepEqual(targetSizes(3,8),[3]);
});
test('人数を均等にしても一緒・別々と履歴の条件を適用する',()=>{
  const together=[people(8)],apart=[[1,9,17,25,33]];
  const result=groupNumbers(people(36),8,apart,{together,leaders:[1,9,17,25,33],pairHistory:{'9:10':1}});
  check(result,people(36),apart,together);
  assert.deepEqual(result.groups.map(g=>g.members.length).sort((a,b)=>b-a),[8,7,7,7,7]);
  assert.notEqual(teamOf(result,9),teamOf(result,10));
});
test('一緒の条件のために、端数チームへ勝手に切り替えない',()=>{
  const together=[people(8),people(8).map(n=>n+8)];
  assert.equal(groupNumbers(people(36),8,[],{together}).status,'impossible');
  check(groupNumbers(people(36),8,[],{together,remainderTeam:true}),people(36),[],together);
});
test('男女均等でも人数差を1以内にし、男女比を保つ',()=>{
  const gender=people(36).map(n=>n<=18?'boy':'girl');
  for(const remainderTeam of [false,true]){
    const result=groupRoster(people(36),8,[],{remainderTeam},'balanced',gender);
    check(result,people(36));
    assert.deepEqual(result.groups.map(g=>g.members.length).sort((a,b)=>b-a),remainderTeam?[8,8,8,8,4]:[8,7,7,7,7]);
    for(const g of result.groups)assert(Math.abs(g.members.filter(n=>n<=18).length-g.members.length/2)<=.5);
  }
});
test('男女別では、それぞれの人数を均等に分ける',()=>{
  const gender=people(36).map(n=>n<=18?'boy':'girl');
  const result=groupRoster(people(36),8,[],{},'separate',gender);
  check(result,people(36));
  assert(result.groups.every(g=>g.members.length===6&&new Set(g.members.map(n=>gender[n-1])).size===1));
  const remainder=groupRoster(people(36),8,[],{remainderTeam:true},'separate',gender);
  assert.deepEqual(remainder.groups.map(g=>g.members.length).sort((a,b)=>b-a),[8,8,8,8,2,2]);
});
test('同じチームに入れたい8人を分離しない',()=>{
  const together=[people(8)];
  check(groupNumbers(people(24),8,[],{together}),people(24),[],together);
});
test('同じチームにしない8人を全員別のチームにする',()=>{
  const apart=[people(8)];
  check(groupNumbers(people(16),2,apart),people(16),apart);
});
test('両方の条件を複数登録しても、すべて満たす',()=>{
  const together=[[1,2,3],[5,6]],apart=[[1,5,9],[2,10],[6,11]];
  check(groupNumbers(people(12),4,apart,{together}),people(12),apart,together);
});
test('重なる同じチーム条件は、欠席者が間にいてもつながる',()=>{
  const together=[[1,2],[2,3]],present=[1,3,4,5,6,7,8];
  const result=groupNumbers(present,4,[],{together});
  check(result,present);assert.equal(teamOf(result,1),teamOf(result,3));
});
test('欠席者を除いて条件を適用し、欠席者を結果に戻さない',()=>{
  const present=people(16).filter(n=>n!==3&&n!==4),apart=[people(8)],together=[[9,10,3]];
  check(groupNumbers(present,2,apart,{together}),present,apart,together);
});
test('同じチームと別チームの条件の矛盾を検出する',()=>{
  assert.equal(groupNumbers(people(8),4,[[1,3]],{together:[[1,2],[2,3]]}).status,'impossible');
});
test('チームの人数・チーム数に収まらない条件を検出する',()=>{
  assert.equal(groupNumbers(people(16),4,[],{together:[people(8)]}).status,'impossible');
  assert.equal(groupNumbers(people(16),4,[people(8)]).status,'impossible');
  assert.equal(groupNumbers(people(16),8,[],{together:[people(8),[8,9]]}).status,'impossible');
});
test('中心になる人が同じチームでも、一緒の条件を守って作成する',()=>{
  check(groupNumbers(people(8),4,[],{together:[[1,2]],leaders:[1,2]}),people(8),[],[[1,2]]);
  const result=groupNumbers(people(8),4,[],{together:[[1,2]],leaders:[1,5],autoLeader:true});
  check(result,people(8),[],[[1,2]]);assert(result.groups.every(g=>g.members.includes(g.leader)));
});

test('中心6人を4チームに分散し、2人ずつになるチームも認める',()=>{
  for(let seed=1;seed<=20;seed++){
    let state=seed;const random=()=>((state=(1664525*state+1013904223)>>>0)/4294967296);
    const result=groupNumbers(people(16),4,[],{leaders:people(6),random});
    check(result,people(16));
    assert.deepEqual(result.groups.map(g=>g.members.filter(n=>n<=6).length).sort(),[1,1,2,2]);
  }
});

test('全員を中心にしても作成でき、欠席者の指定を無視する',()=>{
  check(groupNumbers(people(40),8,[],{leaders:people(40)}),people(40));
  const result=groupNumbers(people(16),4,[],{leaders:[1,2,3,4,30,40]});
  check(result,people(16));
  assert(result.groups.every(g=>g.members.filter(n=>n<=4).length===1));
});

test('中心の分散ができなくても、別々と一緒の条件を優先する',()=>{
  const together=[[1,2,3,4],[5,6,7,8]],apart=[[1,5]];
  const result=groupNumbers(people(8),4,apart,{together,leaders:[1,2,3,4]});
  check(result,people(8),apart,together);
  assert.deepEqual(result.groups.map(g=>g.members.filter(n=>n<=4).length).sort(),[0,4]);
});
test('男女均等でも同じチーム条件を守り、両立しない場合は失敗する',()=>{
  const gender=['boy','boy','boy','boy','girl','girl','girl','girl'];
  const result=groupRoster(people(8),4,[],{together:[[1,5],[2,6]]},'balanced',gender);
  check(result,people(8),[],[[1,5],[2,6]]);
  assert(result.groups.every(g=>g.members.filter(n=>gender[n-1]==='boy').length===2));
  assert.equal(groupRoster(people(8),4,[],{together:[[1,2,3]]},'balanced',gender).status,'impossible');
});
test('男女別と矛盾する同じチーム条件を無視しない',()=>{
  const gender=['boy','boy','boy','boy','girl','girl','girl','girl'];
  assert.equal(groupRoster(people(8),2,[],{together:[[1,5]]},'separate',gender).status,'impossible');
  assert.equal(groupRoster([1,2,3,4,6,7,8],2,[],{together:[[1,5],[5,6]]},'separate',gender).status,'impossible');
  const result=groupRoster(people(8),2,[[1,3,5,7]],{together:[[1,2],[5,6]]},'separate',gender);
  check(result,people(8),[[1,3,5,7]],[[1,2],[5,6]]);
});
test('旧版の2人条件と、再抽選時の同じチーム条件を維持する',()=>{
  const apart=[[1,2]],together=[[1,3]];
  const first=groupNumbers(people(10),2,apart,{together});
  check(first,people(10),apart,together);
  check(groupNumbers(people(10),2,apart,{together,previous:first.groups}),people(10),apart,together);
});
test('条件が多い不可能なケースと、探索打ち切りを区別する',()=>{
  const apart=people(40).flatMap((a,i)=>people(40).slice(i+1).map(b=>[a,b]));
  assert.equal(groupNumbers(people(40),2,apart).status,'impossible');
  assert.equal(groupNumbers(people(8),4,[],{budget:0}).status,'search-limit');
});

// An independent exhaustive search catches valid solutions accidentally pruned
// by the optimized solver when together/separate/gender/leader rules interact.
function oracle(participants,size,apart,together,gender,balanced){
  const graph=new Map();
  for(const rule of together)for(const a of rule){
    if(!graph.has(a))graph.set(a,new Set());
    for(const b of rule)graph.get(a).add(b);
  }
  const related=n=>{
    const seen=new Set(),todo=[n];
    while(todo.length){const a=todo.pop();if(seen.has(a))continue;seen.add(a);todo.push(...(graph.get(a)??[]));}
    return [...seen].filter(a=>participants.includes(a));
  };
  const boys=participants.filter(n=>gender[n-1]==='boy').length;
  const valid=group=>{
    if(apart.some(rule=>group.filter(n=>rule.includes(n)).length>1))return false;
    if(group.some(n=>related(n).some(a=>!group.includes(a))))return false;
    const count=group.filter(n=>gender[n-1]==='boy').length,quota=group.length*boys/participants.length;
    return !balanced||(count>=Math.floor(quota)&&count<=Math.ceil(quota));
  };
  function* choose(left,k,start=0,current=[]){
    if(!k){yield current;return;}
    for(let i=start;i<=left.length-k;i++)yield* choose(left,k-1,i+1,[...current,left[i]]);
  }
  function solve(left,sizes){
    if(!sizes.length)return !left.length;
    for(const group of choose(left,sizes[0]))if(valid(group)&&solve(left.filter(n=>!group.includes(n)),sizes.slice(1)))return true;
    return false;
  }
  return solve(participants,targetSizes(participants.length,size));
}
test('小規模な150ケースを全探索と照合する',()=>{
  let seed=26;const random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
  for(let i=0;i<150;i++){
    const p=people(i%2?8:6),size=2+i%3;
    const rule=k=>p.slice().map(n=>({n,r:random()})).sort((a,b)=>a.r-b.r).slice(0,k).map(x=>x.n);
    const apart=Array.from({length:i%4},()=>rule(2+Math.floor(random()*3)));
    const together=Array.from({length:i%3},()=>rule(2+Math.floor(random()*2)));
    const leaders=rule(i%(p.length+1)),gender=p.map(()=>random()<.5?'boy':'girl'),balanced=i%2===0;
    const possible=oracle(p,size,apart,together,gender,balanced);
    const result=groupRoster(p,size,apart,{together,leaders,random,ms:2000,budget:1000000},balanced?'balanced':'random',gender);
    assert.equal(result.status,possible?'ok':'impossible',JSON.stringify({i,p,size,apart,together,leaders,gender}));
    if(possible)check(result,p,apart,together);
  }
});
