'use strict';
const $=id=>document.getElementById(id), ROSTER_SIZE=40;
const initial=SattoStorage.load(), s=initial.state, displaySettings=initial.prefs;
const validCount=n=>Number.isInteger(n)&&n>=2&&n<=40;
let remember=initial.remember;
const startRoster=initial.roster;
let names=startRoster?startRoster.names.slice(0,50).map(n=>typeof n==='string'?n:''):[];
let gender=startRoster?startRoster.gender.slice(0,50):[];
let numberCount=validCount(displaySettings.numberCount)?displaySettings.numberCount:30;
if(s.rosterVersion!==1&&Array.isArray(s.names)&&names.length>=2)numberCount=Math.min(40,names.length);
let party=partyLevel(displaySettings.party);
let policy=['balanced','separate'].includes(displaySettings.policy)?displaySettings.policy:'random';
let genderColor=displaySettings.genderColor===true;
let rosterOn=displaySettings.rosterOn===true;
let remainderTeam=displaySettings.remainderTeam===true;
let avoidHistory=displaySettings.avoidHistory===true,teamHistory=readTeamHistory(s.teamHistory);
let mode=2, busy=false, projection=[], projectionColors=[], projectionBadges=[], latestResult=null, pickerNames=null;
const count=()=>numberCount;
const teacherLabel=n=>names[n-1]||String(n), label=n=>rosterOn?teacherLabel(n):String(n);
const pickerLabel=n=>(pickerNames??names)[n-1]||String(n);
const hasNames=()=>names.slice(0,numberCount).some(Boolean);
const anyRoster=()=>names.some(Boolean)||gender.some(Boolean);
const showNames=()=>rosterOn&&hasNames();
const rosterId=n=>Number.isInteger(n)&&n>=1&&n<=50;
const validId=n=>rosterId(n)&&n<=count();
function readConditions(value){
  if(!Array.isArray(value))return [];
  return value.filter(rule=>Array.isArray(rule)&&rule.length>=2&&rule.length<=8&&
    rule.every(rosterId)&&new Set(rule).size===rule.length).map(rule=>rule.slice().sort((a,b)=>a-b));
}
let blocked=readConditions(s.blocked), together=readConditions(s.together);
const conditionDrafts={together:new Set(),apart:new Set()};
let forced=new Set(Array.isArray(s.forced)?s.forced.filter(rosterId):[]), absent=new Set();
const roster=()=>Array.from({length:count()},(_,i)=>i+1);
const present=()=>roster().filter(n=>!absent.has(n));
const teacherDetails=createTeacherDetails(()=>({
  busy,people:roster(),present:present(),leaders:[...forced].sort((a,b)=>a-b),
  together,blocked,label:teacherLabel,policy,result:latestResult,remainderTeam,avoidHistory,historyRounds:teamHistory.rounds
}),openSettings);
function persist(){
  const ok=SattoStorage.save({remember,
    prefs:{numberCount,party,policy,genderColor,rosterOn,remainderTeam,avoidHistory},
    state:{blocked,together,forced:[...forced],auto:false,teamHistory},
    roster:{names:names.slice(0,ROSTER_SIZE),gender:gender.slice(0,ROSTER_SIZE)}
  });
  const message=ok?'':remember?'このブラウザーでは保存できません。今回はこのまま使えます。':'保存データを消せませんでした。共有端末ではブラウザーの保存データも確認してください。';
  $('save-note').textContent=message;
  $('storage-note').textContent=message;
  return ok;
}
const board=$('groups'), fit=fitBoard(board);
function showResult(show){
  document.body.classList.toggle('show-result',show);
  $('results').hidden=!show;$('pick').hidden=show;
}
function changed(){
  teacherDetails.reset();latestResult=null;
  persist();summary();projection=[];showResult(false);
  document.querySelectorAll('[data-mode]').forEach(b=>b.classList.remove('chosen'));
}
function button(n,set,kind){
  const b=document.createElement('button');b.type='button';b.textContent=pickerLabel(n);
  b.setAttribute('aria-label',pickerLabel(n)+' '+kind);b.setAttribute('aria-pressed',String(set.has(n)));
  b.onclick=()=>{if(set.has(n))set.delete(n);else set.add(n);b.setAttribute('aria-pressed',String(set.has(n)));changed();};
  return b;
}
function absenceRow(n){
  const row=document.createElement('label'), check=document.createElement('input'), name=document.createElement('span');
  row.className='absence-row';check.type='checkbox';check.checked=absent.has(n);name.textContent=label(n);
  check.onchange=()=>{if(check.checked)absent.add(n);else absent.delete(n);changed();};
  row.append(check,name);return row;
}
function setupRoster(){
  $('absences').replaceChildren(...roster().map(absenceRow));
  setupConditionPeople();
}
function setupConditionPeople(){
  $('leader-picks').replaceChildren(...roster().map(n=>button(n,forced,'チームの中心になる人')));
  for(const kind of ['together','apart']){
    conditionDrafts[kind]=new Set([...conditionDrafts[kind]].filter(validId));
    drawConditionPicker(kind);
  }
}
function ruleList(){
  for(const [kind,rules] of [['together',together],['apart',blocked]]){
    $(kind+'-list').replaceChildren(...rules.map((rule,i)=>{
      const row=document.createElement('li'), title=document.createElement('span'), rm=document.createElement('button');
      title.textContent=rule.map(pickerLabel).join('・')+(rule.every(validId)?'':'（今回の人数外を含む）');
      rm.type='button';rm.textContent='削除';rm.setAttribute('aria-label',title.textContent+'の条件を削除');
      rm.onclick=()=>{rules.splice(i,1);ruleList();changed();$(kind+'-summary').focus();};
      row.append(title,rm);return row;
    }));
  }
}
function updateConditionPicker(kind){
  const chosen=conditionDrafts[kind];
  for(const b of $(kind+'-picks').querySelectorAll('button')){
    const selected=chosen.has(+b.dataset.person);
    b.setAttribute('aria-pressed',String(selected));
    b.disabled=!selected&&chosen.size>=8;
  }
  $(kind+'-selected').textContent=chosen.size+'人選択 / 8人まで';
  $(kind+'-add').disabled=chosen.size<2;
}
function drawConditionPicker(kind){
  $(kind+'-picks').replaceChildren(...roster().map(n=>{
    const b=document.createElement('button');b.type='button';b.textContent=pickerLabel(n);b.dataset.person=n;
    b.onclick=()=>{
      const chosen=conditionDrafts[kind];
      if(chosen.has(n))chosen.delete(n);else if(chosen.size<8)chosen.add(n);
      $(kind+'-note').textContent='';updateConditionPicker(kind);
    };
    return b;
  }));
  updateConditionPicker(kind);
}
function summary(){
  const participants=present().length;
  $('attendance-summary').textContent='全'+numberCount+'人・欠席'+absent.size+'人';
  $('present-count').textContent='参加 '+participants+' 人';
  $('count-minus').disabled=numberCount<=2;
  $('count-plus').disabled=numberCount>=40;
  $('abs-count').textContent=absent.size+'人';
  $('name-mode-note').textContent=rosterOn&&!hasNames()?'名前は「カスタマイズ → 名簿作成」で入力できます。':'';
  $('absence-total').textContent='欠席 '+absent.size+' 人 ／ 参加 '+participants+' 人';
  $('apart-count').textContent=blocked.length?blocked.length+'件':'';
  $('together-count').textContent=together.length?together.length+'件':'';
  const leaderCount=[...forced].filter(validId).length;
  $('leader-count').textContent=leaderCount?leaderCount+'人':'';
  $('clear-abs').disabled=!absent.size;
  $('history-count').textContent='履歴：'+teamHistory.rounds+'回';
  $('history-tools').hidden=!teamHistory.rounds;
}
function drawRosterTable(){
  pickerNames=null;
  const savedScroll=$('roster-rows').parentElement.parentElement;
  $('roster-rows').replaceChildren(...Array.from({length:ROSTER_SIZE},(_,i)=>i+1).map(n=>{
    const row=document.createElement('tr'), idx=document.createElement('th'), nt=document.createElement('td'), gt=document.createElement('td');
    idx.scope='row';idx.textContent=n;
    const name=document.createElement('input');name.type='text';name.className='roster-name';name.maxLength=80;name.autocomplete='off';name.spellcheck=false;name.value=names[n-1]||'';
    name.setAttribute('aria-label',n+'番の名前');
    name.addEventListener('input',e=>{if(!e.isComposing)previewRosterNames();});
    name.addEventListener('compositionend',previewRosterNames);
    const gx=document.createElement('select');gx.className='roster-gender';gx.setAttribute('aria-label',n+'番の男女');
    gx.append(new Option('未設定',''),new Option('男子','boy'),new Option('女子','girl'));gx.value=gender[n-1]||'';
    if(gx.selectedIndex<0)gx.value='';
    nt.append(name);gt.append(gx);row.append(idx,nt,gt);return row;
  }));
  savedScroll.scrollTop=0;
}
function tableEntries(cl){
  return [...$('roster-rows').querySelectorAll(cl)];
}
function previewRosterNames(){
  const next=readRows(tableEntries('.roster-name').map(x=>x.value),tableEntries('.roster-gender').map(x=>x.value),names);
  if(next.error)return;
  // Preview valid names immediately, while keeping results and saved data unchanged until completion.
  pickerNames=next.names;
  setupConditionPeople();ruleList();
}
function applyNames(report=false){
  const fields=tableEntries('.roster-name'), sexes=tableEntries('.roster-gender');
  if(!fields.length)return true;
  const next=readRows(fields.map(x=>x.value),sexes.map(x=>x.value),names);
  if(next.error){
    $('roster-section').open=true;$('roster-note').textContent=(next.row+1)+'番：'+next.error;fields[next.row].focus();return false;
  }
  pickerNames=null;
  const namesChanged=next.names.some((name,i)=>name!==(names[i]||''));
  const needed=namesChanged||next.gender.some((value,i)=>value!==(gender[i]||''));
  if(needed){
    if(namesChanged)teamHistory=readTeamHistory(null);
    names=[...next.names,...names.slice(ROSTER_SIZE)];gender=[...next.gender,...gender.slice(ROSTER_SIZE)];
    setupRoster();ruleList();changed();
  }
  $('roster-note').textContent=report?'この名簿を使います。':'';
  $('roster-count').textContent=anyRoster()?'設定あり':'';
  return true;
}
$('paste-names').onclick=()=>{
  const raw=$('names').value.split(/\r\n?|\n/).map(x=>x.trim());
  while(raw.length&&!raw.at(-1))raw.pop();
  if(!raw.some(Boolean)){ $('roster-note').textContent='１行に１人ずつ貼り付けてください。';return; }
  if(raw.length>ROSTER_SIZE){$('roster-note').textContent='名簿は40人までです。';return;}
  const fields=tableEntries('.roster-name'), sexes=tableEntries('.roster-gender');
  const all=Array.from({length:ROSTER_SIZE},(_,i)=>i<raw.length?raw[i]:(fields[i]?.value||''));
  const verified=readRows(all,all.map((_,i)=>sexes[i]?.value||''),names);
  if(verified.error){$('roster-note').textContent=(verified.row+1)+'番：'+verified.error;return;}
  tableEntries('.roster-name').forEach((el,i)=>el.value=verified.names[i]);
  tableEntries('.roster-gender').forEach((el,i)=>el.value=verified.gender[i]);
  previewRosterNames();
  $('roster-note').textContent='選択欄にも名前を表示しました。「この名簿を使う」で結果も名前表示に切り替わります。';
};
const policyHint={random:'男女を指定せずにチーム分けします。',balanced:'全体の男女比に近くなるよう各チームに分けます。',separate:'男子だけ・女子だけのチームに分けます。'};
$('group-policy').value=policy;$('policy-note').textContent=policyHint[policy];
$('group-policy').onchange=()=>{policy=$('group-policy').value;$('policy-note').textContent=policyHint[policy];changed();};
$('gender-color').checked=genderColor;
$('gender-color').onchange=()=>{genderColor=$('gender-color').checked;changed();};
$('remainder-team').checked=remainderTeam;
$('remainder-team').onchange=()=>{remainderTeam=$('remainder-team').checked;changed();};
$('number-count').value=numberCount;
function applyNumberCount(report=true){
  const n=$('number-count').valueAsNumber;
  if(!validCount(n)&&!(n===numberCount&&n<=50&&n>40)){
    if(report){$('count-note').textContent='人数は２〜40人で入力してください。';$('number-count').focus();}
    return false;
  }
  if(n!==numberCount){
    numberCount=n;absent=new Set([...absent].filter(validId));
    setupRoster();ruleList();changed();
  }
  $('count-note').textContent='';
  summary();
  return true;
}
$('number-count').onchange=()=>applyNumberCount(false);
$('number-count').oninput=()=>{$('count-note').textContent='';};
for(const [id,delta] of [['count-minus',-1],['count-plus',1]]) $(id).onclick=()=>{
  const typed=$('number-count').valueAsNumber;
  $('number-count').value=Math.max(2,Math.min(40,(validCount(typed)?typed:numberCount)+delta));
  applyNumberCount();
};
const partyLabels={off:'すぐにすべてのチームを表示します。',small:'チームが短くポンポンと登場します。',large:'数字や名前が中央に吸い込まれ、ぐるぐる回ってからチームへ飛び出します。'};
const partyChoices=document.querySelectorAll('input[name="party"]');
for(const choice of partyChoices){
  choice.checked=choice.value===party;
  choice.onchange=()=>{if(choice.checked){party=partyLevel(choice.value);$('party-hint').textContent=partyLabels[party];persist();}};
}
$('party-hint').textContent=partyLabels[party];
function openSettings(){
  if(busy||!applyNumberCount())return;
  drawRosterTable();$('names').value='';$('roster-note').textContent='';
  $('roster-count').textContent=anyRoster()?'設定あり':'';$('settings').showModal();
}
function finishSettings(useNames=false){
  if(!applyNames(true))return;
  if(useNames&&hasNames()){
    rosterOn=true;$('use-roster').checked=true;setupRoster();changed();
  }
  persist();$('settings').close();
}
$('open-settings').onclick=openSettings;
$('close-settings').onclick=()=>finishSettings();
$('settings').addEventListener('cancel',e=>{e.preventDefault();finishSettings();});
$('apply-names').onclick=()=>finishSettings(true);
$('remember').checked=remember;
$('remember').onchange=()=>{
  remember=$('remember').checked;
  persist();
};
$('avoid-history').checked=avoidHistory;
$('avoid-history').onchange=()=>{avoidHistory=$('avoid-history').checked;changed();};
$('clear-history').onclick=()=>{teamHistory=readTeamHistory(null);changed();$('avoid-history').focus();};
$('use-roster').checked=rosterOn;
$('use-roster').onchange=()=>{
  rosterOn=$('use-roster').checked;
  $('absences').replaceChildren(...roster().map(absenceRow));
  changed();
};
$('open-absences').onclick=()=>{
  if(!applyNumberCount())return;
  $('absence-dialog').showModal();
  $('absences').scrollTop=0;
};
$('done-absences').onclick=()=>$('absence-dialog').close();
$('clear-abs').onclick=()=>{
  absent.clear();
  $('absences').querySelectorAll('input').forEach(el=>el.checked=false);
  changed();$('done-absences').focus();
};
for(const [kind,rules] of [['together',together],['apart',blocked]]){
  $(kind+'-form').onsubmit=e=>{
    e.preventDefault();
    const selected=[...conditionDrafts[kind]].sort((a,b)=>a-b),hint=$(kind+'-note');
    if(selected.length<2||selected.length>8||!selected.every(validId)){
      hint.textContent='2〜8人を選んでください。';return;
    }
    if(rules.some(rule=>rule.join(',')===selected.join(','))){hint.textContent='この条件は登録済みです。';return;}
    rules.push(selected);conditionDrafts[kind].clear();updateConditionPicker(kind);
    hint.textContent='条件を追加しました。';ruleList();changed();
    $(kind+'-picks').querySelector('button')?.focus();
  };
}
function describe(sizes){
  const hist=new Map();for(const n of sizes)hist.set(n,(hist.get(n)??0)+1);
  return [...hist].sort(([a],[b])=>b-a).map(([n,k])=>n+'人×'+k+'チーム').join(' ＋ ');
}
function make(next){
  if(busy||!applyNumberCount())return;
  teacherDetails.reset();latestResult=null;
  const first=$('results').hidden;
  mode=next;busy=true;
  document.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('chosen',+b.dataset.mode===mode));
  showResult(true);board.replaceChildren();if(first)$('result-heading').focus();
  $('results').classList.remove('has-error');
  $('project').hidden=true;$('retry').hidden=true;$('failure-details').hidden=true;
  $('open-details').disabled=true;$('status').textContent='チーム分け中…';projection=[];
  setTimeout(()=>{
    const result=groupRoster(present(),mode,blocked,{leaders:[...forced],pairHistory:avoidHistory?teamHistory.pairs:{},together,remainderTeam},policy,gender);
    latestResult=result;
    if(result.status==='ok'){
      teamHistory=rememberTeams(teamHistory,result.groups);persist();summary();
      projection=namedBoard(result.groups,label);
      projectionBadges=present().map(n=>[label(n),n]);
      projectionColors=genderColor?present().filter(n=>['boy','girl'].includes(gender[n-1])).map(n=>[label(n),gender[n-1]]):[];
      showBoard(board,projection,{numbers:!showNames(),party,genderColors:projectionColors,badgeNumbers:projectionBadges});fit();
      const sizes=result.groups.map(g=>g.members.length);
      $('status').textContent=(showNames()?'':'出席番号 ／ ')+describe(sizes)+(sizes.some(n=>n!==mode)?'。'+mode+'人ずつに分けきれないため、人数の違うチームがあります。':'');
      $('project').hidden=false;$('retry').hidden=false;
    }else{
      $('results').classList.add('has-error');
      $('status').textContent='このままでは組めません。';$('failure-details').hidden=false;
      $('retry').hidden=result.status!=='search-limit';
    }
    busy=false;$('open-details').disabled=false;
    if(!$('retry').hidden&&!first)$('retry').focus({preventScroll:true});
  },25);
}
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>make(+b.dataset.mode));
$('retry').onclick=()=>make(mode);
$('back-pick').onclick=()=>{if(!busy){teacherDetails.reset();showResult(false);document.querySelector('[data-mode="'+mode+'"]').focus();}};
let projecting=false;
// A page reload starts a fresh session, not a stale history entry for a prior result.
if(history.state?.sattoProjection){
  const state={...history.state};delete state.sattoProjection;
  try{history.replaceState(state,'');}catch{}
}
const full=$('projection-fullscreen');
if(!document.fullscreenEnabled)full.hidden=true;
function setProjection(active){
  if(projecting===active||active&&!projection.length)return;
  teacherDetails.reset();
  projecting=active;
  document.body.classList.toggle('presenting',active);
  $('result-actions').hidden=active;
  $('projection-actions').hidden=!active;
  $('result-status').hidden=active;
  if(!active&&document.fullscreenElement)document.exitFullscreen().catch(()=>{});
  showBoard(board,projection,{numbers:!showNames(),party:active?party:'off',genderColors:projectionColors,badgeNumbers:projectionBadges});
  fit();
  (active?$('stop-projection'):$('project')).focus({preventScroll:true});
}
$('project').onclick=()=>{
  if(projecting||!projection.length)return;
  try{history.pushState({...history.state,sattoProjection:true},'');}catch{}
  setProjection(true);
};
$('stop-projection').onclick=()=>{
  setProjection(false);
  if(history.state?.sattoProjection)history.back();
};
window.addEventListener('popstate',e=>setProjection(e.state?.sattoProjection===true));
full.onclick=async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch{}
};
document.addEventListener('fullscreenchange',()=>{
  full.textContent=document.fullscreenElement?'全画面を終了':'全画面';
  fit();
});
setupRoster();ruleList();summary();
// Clean up preferences retained by older versions after opting out of storage.
if(!remember)persist();
