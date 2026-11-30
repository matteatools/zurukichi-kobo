'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const createTransfer=require('../sample-transfer.js');
function host(origin){
  const listeners=new Set(),timers=new Set();
  return {location:{origin},opener:null,listeners,timers,
    addEventListener:(_,fn)=>listeners.add(fn),removeEventListener:(_,fn)=>listeners.delete(fn),
    setTimeout:fn=>{timers.add(fn);return fn;},clearTimeout:fn=>timers.delete(fn),
    emit:event=>[...listeners].forEach(fn=>fn(event))};
}
for(const origin of ['https://example.test','null'])test('用紙を保存領域なしで渡す: '+origin,async()=>{
  const parent=host(origin),child=host(origin),paper={title:'テスト用紙',svg:'<svg/>',w:182,h:257,regions:[]};
  parent.open=()=>child;child.opener=parent;
  parent.postMessage=(data,target)=>{assert.equal(target,origin==='null'?'*':origin);parent.emit({data,origin,source:child});};
  child.postMessage=(data,target)=>{assert.equal(target,origin==='null'?'*':origin);child.emit({data,origin,source:parent});};
  assert.equal(createTransfer(parent).open(paper),true);
  assert.deepEqual(await createTransfer(child).receive(),paper);
  assert.equal(parent.listeners.size+child.listeners.size+parent.timers.size+child.timers.size,0);
});
test('無関係なウィンドウや別のサイトには用紙を渡さない',()=>{
  const parent=host('https://example.test'),child={postMessage:()=>{throw Error('Unexpected disclosure');}};
  parent.open=()=>child;createTransfer(parent).open({});
  parent.emit({source:{},origin:parent.location.origin,data:{type:'satto-sample-ready'}});
  parent.emit({source:child,origin:'https://other.test',data:{type:'satto-sample-ready'}});
  assert.equal(parent.listeners.size,1);
});
test('受け手も元のウィンドウ以外からの用紙を無視する',async()=>{
  const child=host('null'),source={postMessage(){}};child.opener=source;
  const result=createTransfer(child).receive();
  child.emit({source:{},origin:'null',data:{type:'satto-sample-paper',paper:{wrong:true}}});
  child.emit({source,origin:'https://other.test',data:{type:'satto-sample-paper',paper:{wrong:true}}});
  assert.equal(child.listeners.size,1);
  child.emit({source,origin:'null',data:{type:'satto-sample-paper',paper:{ok:true}}});
  assert.deepEqual(await result,{ok:true});
});
test('タブが開かない場合は直ちに知らせ、タイムアウト時は後始末する',async()=>{
  const parent=host('null');parent.open=()=>null;
  assert.equal(createTransfer(parent).open({}),false);assert.equal(parent.listeners.size,0);
  parent.open=()=>({});let failed=0;createTransfer(parent).open({},()=>failed++);
  [...parent.timers][0]();assert.equal(failed,1);assert.equal(parent.listeners.size+parent.timers.size,0);
  const child=host('null');child.opener={postMessage(){}};
  const result=createTransfer(child).receive();[...child.timers][0]();
  assert.equal(await result,null);assert.equal(child.listeners.size+child.timers.size,0);
});
test('単独で開いたり再読み込みした場合は下書き復元へ進める',async()=>{
  assert.equal(await createTransfer(host('null')).receive(),null);
});
