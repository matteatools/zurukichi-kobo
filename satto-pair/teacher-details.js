'use strict';
function createTeacherDetails(snapshot,review){
  const el=id=>document.getElementById(id);
  const confirm=el('details-confirm'),dialog=el('teacher-details'),content=el('teacher-details-content');
  let opener=null;
  function node(tag,text,className){
    const item=document.createElement(tag);
    if(text)item.textContent=text;
    if(className)item.className=className;
    return item;
  }
  function reset(){
    if(confirm.open)confirm.close();
    if(dialog.open)dialog.close();
    content.replaceChildren();
  }
  function close(){reset();opener?.focus({preventScroll:true});}
  function ask(event){
    if(snapshot().busy)return;
    opener=event.currentTarget;
    reset();confirm.showModal();
  }
  function render(){
    const data=snapshot(),active=new Set(data.present),leaders=new Set(data.leaders);
    const failure=data.result&&data.result.status!=='ok'?data.result:null;
    const message={
      'too-few':'参加する人が2人以上必要です。人数と欠席の設定を確認してください。',
      'impossible':'人数・同じチーム・別々のチーム・男女の条件を同時に満たすチームがありません。条件や1チームの人数を見直してください。',
      'gender-missing':'男女均等・男女別では、参加する全員の男女を「名簿作成」で設定してください。',
      'gender-alone':'男女別にすると1人だけのチームができます。「男女均等」か「完全ランダム」に変更するか、参加人数を確認してください。',
      'search-limit':'時間内にチームを作れませんでした。組めないと確定したわけではありません。条件を減らすか、閉じて「もう一度」をお試しください。'
    };
    const reason={
      'apart-capacity':'「別々」に指定した参加者の人数が、分け先のチーム数（'+failure?.capacity+'チーム）を超えています。',
      'together-capacity':'「一緒」に指定した参加者が、1チームに入れる人数（最大'+failure?.capacity+'人）を超えています。重なる条件はひとつにつながります。',
      'conflict':'「一緒」に指定した人の中に、「別々」の指定もあります。重なってつながる条件も確認してください。',
      'gender-together':'「男女別」と「一緒」の条件が両立しません。「一緒」の指定に男子と女子が含まれています。'
    };
    if(failure){
      const box=node('section',null,'private-reason');
      box.append(node('h3','チームを作れなかった理由'),node('p',reason[failure.reason]||message[failure.status]||message.impossible));
      content.append(box);
    }
    content.append(node('p','チーム分け：'+({random:'完全ランダム',balanced:'男女均等',separate:'男女別'}[data.policy])+' ／ 参加 '+data.present.length+'人','details-method'));
    content.append(node('p','人数の調整：'+(data.remainderTeam?'端数チームを作る':'人数差を1以内にする（男女別では男女ごと）'),'details-method'));
    content.append(node('p','同じ相手をできるだけ避ける：'+(data.avoidHistory?'オン':'オフ')+' ／ 履歴 '+data.historyRounds+'回','details-method'));
    const legend=node('div',null,'private-legend');
    for(const [kind,text] of [['center','中心：できるだけ分散'],['together','一緒：同じチーム'],['apart','別々：全員別チーム']])legend.append(node('span',text,'private-tag '+kind));
    content.append(legend,node('p','同じ番号のラベルは、同じ条件を表します。中心の人が1チームに複数いても問題ありません。','hint'));
    function person(n){
      const extra=!data.people.includes(n)?'（今回の人数外）':!active.has(n)?'（欠席）':'';
      return node('span',n+'番'+(data.label(n)!==String(n)?' '+data.label(n):'')+extra,'private-person'+(active.has(n)?'':' inactive'));
    }
    if(data.result?.status==='ok'){
      content.append(node('h3','チームと条件'));
      const teams=node('div',null,'private-teams');
      data.result.groups.forEach((team,i)=>{
        const card=node('section',null,'private-team');card.append(node('h4','チーム '+(i+1)));
        for(const n of team.members){
          const row=node('div',null,'private-member'),tags=node('span',null,'private-tags');
          if(leaders.has(n))tags.append(node('span','中心','private-tag center'));
          for(const [kind,rules,label] of [['together',data.together,'一緒'],['apart',data.blocked,'別々']]){
            rules.forEach((rule,j)=>{if(rule.includes(n))tags.append(node('span',label+' '+(j+1),'private-tag '+kind));});
          }
          row.append(person(n),tags);card.append(row);
        }
        teams.append(card);
      });
      content.append(teams);
    }
    content.append(node('h3','登録した条件'));
    const rules=node('div',null,'private-rules');
    function rule(kind,title,members){
      const row=node('div',null,'private-rule'),list=node('div',null,'private-people');
      if(members.length)members.forEach(n=>list.append(person(n)));
      else list.append(node('span','指定なし','hint'));
      row.append(node('span',title,'private-tag '+kind),list);rules.append(row);
    }
    rule('center','中心',data.leaders);
    for(const [kind,items,label] of [['together',data.together,'一緒'],['apart',data.blocked,'別々']]){
      if(!items.length)rule(kind,label,[]);
      items.forEach((members,i)=>rule(kind,label+' '+(i+1),members));
    }
    content.append(rules);
  }
  el('open-details').onclick=ask;el('failure-details').onclick=ask;
  el('details-no').onclick=close;
  el('details-yes').onclick=()=>{
    confirm.close();content.replaceChildren();render();dialog.showModal();dialog.scrollTop=0;
  };
  el('close-details').onclick=close;
  for(const modal of [confirm,dialog])modal.addEventListener('cancel',event=>{event.preventDefault();close();});
  dialog.addEventListener('close',()=>content.replaceChildren());
  el('review-settings').onclick=()=>{reset();review();};
  window.addEventListener('pagehide',reset);
  return {reset};
}
