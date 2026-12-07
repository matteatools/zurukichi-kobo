'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const model=require('../sample-model.js');

function app(){
  const nodes=new Map();
  const defaults={paper:'B5',tone:'#929292',zoom:'1'};
  const get=id=>{
    if(!nodes.has(id))nodes.set(id,{value:defaults[id]||'',checked:true,
      style:{},firstElementChild:{style:{}},addEventListener(){}});
    return nodes.get(id);
  };
  let transferred;
  const context=vm.createContext({document:{getElementById:get,querySelectorAll:()=>[]},
    window:{SattoSampleTransfer:{open:payload=>{transferred=payload;return true;}}}});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../app.js'),'utf8'),context);
  return {get,context,transferred:()=>transferred,render(id,mode){
    context.selectTemplate(id);get('paper').value=mode;context.render();
    return context.window.lastSheet;
  }};
}
function fits(sheet){
  assert.equal(sheet.note,'');
  for(const r of sheet.backgroundRegions){
    assert.ok(r.x>=0&&r.y>=0);
    assert.ok(r.x+r.cols*r.pitch<=sheet.W);
    assert.ok(r.y+r.rows*r.cell<=sheet.H);
  }
}
test('B4の400字は市販品を参考にした実寸で、用紙に広く収まる',()=>{
  const sheet=app().render('gen400','B4');
  assert.equal(sheet.pageW,364);assert.equal(sheet.pageH,257);
  assert.equal(sheet.cell,10);assert.equal(sheet.ruby,4.5);
  assert.equal(sheet.gridWidth,300);assert.equal(sheet.gridHeight,200);
  assert.equal(sheet.backgroundRegions.reduce((n,r)=>n+r.cols*r.rows,0),400);
  const [left,right]=sheet.backgroundRegions;
  assert.equal(right.x-left.x-left.cols*left.pitch,10);
  assert.equal(left.x, (sheet.pageW-sheet.gridWidth)/2);
  assert.ok(sheet.gridWidth>sheet.pageW*.8);
  fits(sheet);
});
test('A4の200字に行間があり、各用紙でも200字とマス寸法を保つ',()=>{
  const browser=app();
  for(const mode of ['A4','A4-wide','B5','B5-duplex','B4']){
    const sheet=browser.render('gen200',mode);
    assert.equal(sheet.cell,10);assert.equal(sheet.ruby,4.5);
    assert.equal(sheet.gridWidth,145);assert.equal(sheet.gridHeight,200);
    for(const r of sheet.backgroundRegions){
      assert.equal(r.cols*r.rows,200);assert.equal(r.pitch,14.5);
    }
    assert.equal(browser.get('print').disabled,false);
    fits(sheet);
  }
});
test('ノートに貼る400字の小型版も用紙に収まる',()=>{
  const browser=app();
  for(const mode of ['B5','B5-duplex','A4','A4-wide']){
    const sheet=browser.render('gen400',mode);
    assert.equal(sheet.cell,8);assert.equal(sheet.cols*sheet.rows,400);
    fits(sheet);
  }
});
test('両面印刷とノート見本に同じ原稿用紙を渡す',()=>{
  const browser=app(),sheet=browser.render('gen400','B4-duplex');
  assert.equal(sheet.pageCount,2);
  assert.equal(browser.get('sheet').innerHTML,sheet.svg);
  assert.equal(browser.get('printRoot').innerHTML.split(sheet.svg).length-1,2);
  assert.match(browser.get('printStyle').textContent,/size:364mm 257mm/);
  browser.get('openSample').onclick();
  const payload=browser.transferred();
  assert.equal(payload.svg,sheet.svg);assert.equal(payload.pageCount,2);
  assert.equal(payload.regions,sheet.backgroundRegions);
});
test('文字は実際のマスに入り、行間をマスとして選択しない',()=>{
  const browser=app();
  for(const [id,mode] of [['gen400','B4'],['gen200','A4']]){
    const sheet=browser.render(id,mode);
    for(const [i,r] of sheet.backgroundRegions.entries()){
      for(let c=0;c<r.cols;c++){
        const x=r.x+c*r.pitch+r.cell/2,y=r.y+r.cell/2;
        assert.deepEqual(model.hit(sheet.backgroundRegions,x,y),{i,c,row:0});
        assert.equal(model.hit(sheet.backgroundRegions,r.x+c*r.pitch+r.cell+2,y),null);
      }
      const result=model.glyphs(r,r.cols-1,0,'あ'.repeat(21),'auto');
      assert.equal(result.points.length,21);
      assert.equal(result.points[0].x-result.points[20].x,r.pitch);
      assert.equal(result.points[0].y,result.points[20].y);
    }
  }
});
