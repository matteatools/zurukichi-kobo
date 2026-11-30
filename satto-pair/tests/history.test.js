'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {groupNumbers,groupRoster,pairKey,targetSizes}=require('../solver.js');
const {readTeamHistory,rememberTeams}=require('../roster.js');
const people=n=>Array.from({length:n},(_,i)=>i+1);
const pairs=groups=>groups.flatMap(g=>g.members.flatMap((a,i)=>g.members.slice(i+1).map(b=>pairKey(a,b))));
const randomFor=seed=>()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
const score=(groups,history)=>{
  const used=pairs(groups).map(key=>history[key]||0);
  return [used.filter(Boolean).length,used.reduce((a,b)=>a+b,0)];
};
const better=(a,b)=>a[0]<b[0]||a[0]===b[0]&&a[1]<b[1];

test('直前だけでなく、それ以前に一緒だった相手も避ける',()=>{
  let history=readTeamHistory(null);
  history=rememberTeams(history,[[1,2],[3,4],[5,6],[7,8]].map(members=>({members})));
  history=rememberTeams(history,[[1,3],[2,4],[5,7],[6,8]].map(members=>({members})));
  const result=groupNumbers(people(8),2,[],{pairHistory:history.pairs,random:randomFor(17)});
  assert.equal(result.status,'ok');assert.deepEqual(score(result.groups,history.pairs),[0,0]);
});
test('4人の3回のチーム替えで全員と一度ずつ一緒になり、その後も作成できる',()=>{
  let history=readTeamHistory(null);const random=randomFor(8);
  for(let round=0;round<3;round++){
    const result=groupNumbers(people(4),2,[],{pairHistory:history.pairs,random});
    assert.equal(result.status,'ok');assert.deepEqual(score(result.groups,history.pairs),[0,0]);
    history=rememberTeams(history,result.groups);
  }
  assert.equal(Object.keys(history.pairs).length,6);
  assert.equal(groupNumbers(people(4),2,[],{pairHistory:history.pairs,random}).status,'ok');
});
test('同じ相手の人数を優先し、同数なら過去の回数が少ない方を選ぶ',()=>{
  const history={'1:2':10,'1:3':1,'1:4':1,'2:3':1,'2:4':1};
  const result=groupNumbers(people(4),2,[],{pairHistory:history,random:randomFor(1)});
  assert.deepEqual(score(result.groups,history),[1,10]);
  history['3:4']=10;
  const lower=groupNumbers(people(4),2,[],{pairHistory:history,random:randomFor(1)});
  assert.deepEqual(score(lower.groups,history),[2,2]);
});
test('履歴があっても一緒・別々・男女均等の条件を守る',()=>{
  const pairHistory=Object.fromEntries(pairs([{members:people(8)}]).map(k=>[k,5]));
  const gender=['boy','boy','boy','boy','girl','girl','girl','girl'];
  const result=groupRoster(people(8),4,[[1,3]],{pairHistory,together:[[1,5]],leaders:[1,5],random:randomFor(7)},'balanced',gender);
  assert.equal(result.status,'ok');
  assert(result.groups.some(g=>g.members.includes(1)&&g.members.includes(5)));
  assert(result.groups.every(g=>!(g.members.includes(1)&&g.members.includes(3))));
  assert(result.groups.every(g=>g.members.filter(n=>gender[n-1]==='boy').length===2));
});
test('改善の探索が打ち切られても、見つけた有効なチームを返す',()=>{
  const pairHistory=Object.fromEntries(pairs([{members:people(8)}]).map(k=>[k,2]));
  const result=groupNumbers(people(8),2,[],{pairHistory,random:randomFor(3),budget:25});
  assert.equal(result.status,'ok');
  assert.deepEqual(result.groups.flatMap(g=>g.members).sort((a,b)=>a-b),people(8));
});
test('欠席者や今回の人数外の履歴で参加者を増やさない',()=>{
  const result=groupNumbers([1,3,4,5],2,[],{pairHistory:{'1:2':2,'2:50':3},random:randomFor(1)});
  assert.deepEqual(result.groups.flatMap(g=>g.members).sort((a,b)=>a-b),[1,3,4,5]);
});
test('履歴を渡さない場合は、同じ乱数なら元の抽選結果と一致する',()=>{
  assert.deepEqual(groupNumbers(people(8),4,[],{random:randomFor(9)}),groupNumbers(people(8),4,[],{pairHistory:{},random:randomFor(9)}));
});
test('履歴は全員の組み合わせを累積し、元の履歴を変更しない',()=>{
  const before=readTeamHistory(null);
  const first=rememberTeams(before,[{members:[3,1,2]},{members:[4,5]}]);
  const next=rememberTeams(first,[{members:[1,2]},{members:[3,4,5]}]);
  assert.deepEqual(before,{rounds:0,pairs:{}});
  assert.deepEqual(first,{rounds:1,pairs:{'1:3':1,'2:3':1,'1:2':1,'4:5':1}});
  assert.equal(next.rounds,2);assert.equal(next.pairs['1:2'],2);assert.equal(next.pairs['4:5'],2);assert.equal(next.pairs['3:5'],1);
});
test('旧版や壊れた履歴を安全に読み込む',()=>{
  assert.deepEqual(readTeamHistory(undefined),{rounds:0,pairs:{}});
  const restored=readTeamHistory({rounds:3,pairs:{'1:2':2,'2:3':4,'0:3':1,'1:51':1,'2:1':1,'01:2':1,'a:b':1,'3:4':-1,'4:5':'1'}});
  assert.deepEqual(restored,{rounds:3,pairs:{'1:2':2}});
});

// Independent exhaustive partitions verify that the preference concerns the
// whole team, rather than only the first member or the last drawing.
function minimumScore(participants,size,history){
  let best=[Infinity,Infinity];
  function* choose(left,k,start=0,chosen=[]){
    if(!k){yield chosen;return;}
    for(let i=start;i<=left.length-k;i++)yield* choose(left,k-1,i+1,[...chosen,left[i]]);
  }
  function visit(left,sizes,groups){
    if(!sizes.length){const value=score(groups,history);if(better(value,best))best=value;return;}
    for(const group of choose(left,sizes[0]))visit(left.filter(n=>!group.includes(n)),sizes.slice(1),[...groups,{members:group}]);
  }
  visit(participants,targetSizes(participants.length,size),[]);return best;
}
test('小規模な30ケースで履歴の評価を全探索と照合する',()=>{
  const random=randomFor(481);
  for(let i=0;i<30;i++){
    const participants=people(i%2?8:6),size=2+i%3;
    const history=Object.fromEntries(pairs([{members:participants}]).map(k=>[k,Math.floor(random()*5)]));
    const result=groupNumbers(participants,size,[],{pairHistory:history,random,ms:2000,budget:1000000});
    assert.equal(result.status,'ok');assert.deepEqual(score(result.groups,history),minimumScore(participants,size,history),'case '+i);
  }
});
