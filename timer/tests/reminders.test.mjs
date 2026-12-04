import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as engine from '../engine.js';
import * as milestones from '../milestones.js';

const key='zurukichi-milestones-v1';
const source=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8').replace(/^import[^\n]+/gm,'');
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const reminder=(id,seconds=60)=>({id,name:'',basis:'elapsed',seconds,color:'#ff6666',colorEnabled:true,sound:false,textEnabled:true,text:id});

// Exercise the actual application event handlers with a minimal DOM. In
// particular, the persisted data and the running timer must agree with the UI.
class Element {
 constructor(tag='div'){this.tagName=tag;this.children=[];this.listeners={};this.attributes={};this.style={};this.value='';this.hidden=false;this.open=false;this.textContent='';}
 append(...children){this.children.push(...children);}
 replaceChildren(...children){this.children=children;}
 setAttribute(name,value){this.attributes[name]=value;}
 getAttribute(name){return this.attributes[name];}
 addEventListener(type,callback){(this.listeners[type]??=[]).push(callback);}
 fire(type,event={}){
  event.preventDefault??=()=>{event.defaultPrevented=true;};
  event.target??=this;
  this['on'+type]?.(event);
  for(const callback of this.listeners[type]||[])callback(event);
  if(type==='cancel'&&!event.defaultPrevented)this.close();
  return event;
 }
 focus(){}
 showModal(){this.open=true;}
 close(){this.open=false;}
 querySelectorAll(selector){
  return this.children.flatMap(child=>child instanceof Element?
   [...(selector==='.'+child.className?[child]:[]),...child.querySelectorAll(selector)]:[]);
 }
}
function launch(initial=[reminder('a'),reminder('b',120)]){
 const nodes=new Map([...html.matchAll(/id="([^"]+)"/g)].map(match=>[match[1],new Element()]));
 const get=id=>nodes.get(id);
 get('minutes').value='5';get('seconds').value='0';get('fontMenu').hidden=true;
 const window=new Element(),document=new Element(),state={time:1000,failWrites:false,confirmResult:false,confirmCount:0};
 document.getElementById=get;document.createElement=tag=>new Element(tag);document.querySelectorAll=()=>[];document.documentElement=new Element();
 window.confirm=()=>{state.confirmCount++;return state.confirmResult;};
 const saved=new Map(initial instanceof Map?initial:[[key,JSON.stringify({version:1,points:initial})]]);
 const localStorage={getItem:name=>saved.get(name)??null,setItem:(name,value)=>{if(state.failWrites)throw Error('Storage unavailable');saved.set(name,value);}};
 const context={...engine,...milestones,document,window,localStorage,setInterval(){},performance:{now:()=>state.time},Date:class extends Date{static now(){return state.time;}}};
 vm.runInNewContext(source,context);
 const click=id=>get(id).fire('click');
 const open=()=>click('openStages');
 const remove=index=>get('pointRows').querySelectorAll('.point-remove')[index].fire('click');
 const rows=()=>get('pointRows').children.filter(node=>node.className==='point-row');
 const persisted=()=>JSON.parse(saved.get(key)).points;
 return{get,state,window,saved,click,open,remove,rows,persisted};
}

test('×で削除した直後に保存され、閉じても再読み込みしても復活しない',()=>{
 const app=launch();app.open();app.remove(0);
 assert.deepEqual(app.persisted().map(p=>p.id),['b']);
 assert.equal(app.rows().length,1);
 app.click('cancelPoints');assert.equal(app.state.confirmCount,0);
 app.open();assert.equal(app.rows().length,1);
 const reloaded=launch(app.saved);reloaded.open();assert.equal(reloaded.rows().length,1);
});

test('ほかの行の未保存・不正な入力を巻き込まずに削除する',()=>{
 const app=launch();app.open();
 const minutes=app.rows()[1].children[1].children[1];minutes.value='';minutes.fire('input');
 app.remove(0);assert.equal(app.persisted()[0].seconds,120);
 app.click('savePoints');assert.equal(app.get('stagesDialog').open,true);
 assert.match(app.get('pointsMessage').textContent,/時間/);
 app.click('cancelPoints');assert.equal(app.state.confirmCount,1);assert.equal(app.get('stagesDialog').open,true);
 app.state.confirmResult=true;app.click('cancelPoints');
 app.open();assert.equal(app.rows()[0].children[1].children[1].value,2);
 assert.deepEqual(app.persisted().map(p=>p.id),['b']);
});

test('保存が失敗した場合、行も実際のお知らせも削除しない',()=>{
 const app=launch();app.open();app.state.failWrites=true;app.remove(0);
 assert.equal(app.rows().length,2);assert.equal(app.persisted().length,2);
 assert.match(app.get('pointsMessage').textContent,/削除されていません/);
 app.state.failWrites=false;app.remove(0);assert.equal(app.rows().length,1);
});

test('追加中の行だけの取り消しは、保存済みの設定を書き換えない',()=>{
 const app=launch();app.open();app.click('addPoint');app.state.failWrites=true;app.remove(2);
 assert.equal(app.rows().length,2);assert.equal(app.persisted().length,2);
 app.click('cancelPoints');assert.equal(app.state.confirmCount,0);
});

test('最後の行を削除すると計時中の文字と色も消え、お知らせは発生しない',()=>{
 const app=launch([reminder('a',0)]);app.click('start');
 assert.equal(app.get('stageLabel').textContent,'a');assert.equal(app.get('time').style.color,'#ff6666');
 app.open();app.remove(0);
 assert.equal(app.get('stageLabel').textContent,'');assert.equal(app.get('time').style.color,'#ffffff');
 assert.deepEqual(app.persisted(),[]);assert.equal(app.rows().length,0);
 app.get('stagesDialog').fire('cancel');assert.equal(app.state.confirmCount,0);
 assert.equal(app.get('stagesDialog').open,false);
});

test('計時中に削除したお知らせの時刻を過ぎても発火せず、残したお知らせだけ発火する',()=>{
 const app=launch([reminder('gone',10),reminder('keep',20)]);app.click('start');app.open();app.remove(0);
 app.state.time+=10000;app.window.fire('pageshow');
 assert.equal(app.get('stageLabel').textContent,'');assert.equal(app.get('time').style.color,'#ffffff');
 app.state.time+=10000;app.window.fire('pageshow');
 assert.equal(app.get('stageLabel').textContent,'keep');assert.equal(app.get('time').style.color,'#ff6666');
});

test('未保存の編集はEsc相当の操作とページ移動でも警告し、適用後は警告しない',()=>{
 const app=launch();app.open();app.click('addPoint');
 app.get('stagesDialog').fire('cancel');assert.equal(app.get('stagesDialog').open,true);
 assert.equal(app.state.confirmCount,1);
 assert.equal(app.window.fire('beforeunload').defaultPrevented,true);
 app.click('savePoints');assert.equal(app.get('stagesDialog').open,false);
 assert.equal(app.persisted().length,3);
 assert.notEqual(app.window.fire('beforeunload').defaultPrevented,true);
});

test('削除後の残りの編集は適用でき、削除した行を復活させない',()=>{
 const app=launch();app.open();app.remove(0);
 const minutes=app.rows()[0].children[1].children[1];minutes.value='3';minutes.fire('input');
 app.click('savePoints');assert.deepEqual(app.persisted().map(p=>[p.id,p.seconds]),[['b',180]]);
});
