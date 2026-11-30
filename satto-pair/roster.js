'use strict';
const graphemeCount=s=>typeof Intl.Segmenter==='function'?[...new Intl.Segmenter('ja',{granularity:'grapheme'}).segment(s)].length:[...s].length;
function readRows(rawNames,rawGender,prior=[]){
  const names=rawNames.map(n=>n.trim().normalize('NFC'));
  const gender=rawGender.map(g=>['boy','girl'].includes(g)?g:'');
  const used=new Set();
  for(const [i,name] of names.entries()){
    if((graphemeCount(name)>5||name.length>80||/[\x00-\x1f\x7f]/.test(name))&&prior[i]!==name)return {error:'名前は１人５文字までです。',row:i};
    const key=(name||String(i+1)).normalize('NFKC').replace(/\s+/g,'');
    if(used.has(key))return {error:'表示が同じ人がいます。別の名前で区別してください。',row:i};
    used.add(key);
  }
  return {names,gender};
}
function parseNames(text,{legacy=false}={}){
  const names=text.split(/\r\n?|\n/).map(s=>s.trim().normalize('NFC')).filter(Boolean);
  if(names.length===1||names.length>(legacy?50:40)) return {error:'名前は２〜40人分を入力してください。'};
  if(names.some(n=>graphemeCount(n)>(legacy?40:5)||/[\x00-\x1f\x7f]/.test(n))) return {error:'名前は１人５文字までです。姓や呼び名など、短い名前を入力してください。'};
  const keys=new Set();
  for(const name of names){const key=name.normalize('NFKC').replace(/\s+/g,'');if(keys.has(key))return {error:'同じ名前があります。名字やニックネームを足して区別してください。'};keys.add(key);}
  return {names};
}
function rekeyRoster(oldNames,newNames,state){
  const idx=new Map(newNames.map((name,i)=>[name,i+1]));
  const toId=n=>idx.get(oldNames[n-1]);
  const mapList=a=>a.map(toId).filter(Boolean);
  return {blocked:state.blocked.map(mapList).filter(a=>a.length===2),forced:mapList(state.forced),absent:mapList(state.absent)};
}
function namedBoard(groups,label){
  // The displayed result never identifies the teacher's placement choices.
  return groups.map(({members})=>({members:members.map(label),leader:null}));
}
function validBoard(data){
  if(!Array.isArray(data)||!data.length||data.length>25) return false;
  const name=n=>typeof n==='string'&&n.length>0&&n.length<=80;
  if(!data.every(g=>g&&Array.isArray(g.members)&&g.members.length>=2&&g.members.length<=8&&g.members.every(name)&&(g.leader===null||g.members.includes(g.leader))))return false;
  const all=data.flatMap(g=>g.members);
  return all.length<=50&&new Set(all).size===all.length;
}
function readTeamHistory(value){
  const rounds=Number.isSafeInteger(value?.rounds)&&value.rounds>0?Math.min(value.rounds,1000000):0;
  const pairs={};
  if(rounds&&value.pairs&&typeof value.pairs==='object'&&!Array.isArray(value.pairs)){
    for(const [key,count] of Object.entries(value.pairs)){
      if(!/^\d{1,2}:\d{1,2}$/.test(key))continue;
      const [a,b]=key.split(':').map(Number);
      if(a>=1&&b<=50&&a<b&&key===a+':'+b&&Number.isSafeInteger(count)&&count>0&&count<=rounds)pairs[key]=count;
    }
  }
  return {rounds,pairs};
}
function rememberTeams(history,groups){
  const pairs={...history.pairs};
  for(const {members} of groups)for(const [i,a] of members.entries())for(const b of members.slice(i+1)){
    const key=a<b?a+':'+b:b+':'+a;
    pairs[key]=Math.min((pairs[key]||0)+1,1000000);
  }
  return {rounds:Math.min(history.rounds+1,1000000),pairs};
}
if(typeof module!=='undefined') module.exports={readRows,parseNames,rekeyRoster,namedBoard,validBoard,readTeamHistory,rememberTeams};
