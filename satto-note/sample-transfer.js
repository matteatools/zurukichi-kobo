'use strict';
// File URLs can have separate storage areas. Hand off the paper to the opened
// window directly; source-window and origin checks keep other tabs out.
function createSampleTransfer(host){
  const origin=host.location.origin,targetOrigin=origin==='null'?'*':origin;
  function open(paper,onFailure=()=>{}){
    const child=host.open('sample.html?v=25','_blank');
    if(!child)return false;
    const cleanup=()=>{host.removeEventListener('message',receive);host.clearTimeout(timer);};
    function receive(event){
      if(event.source!==child||event.origin!==origin||event.data?.type!=='satto-sample-ready')return;
      try{child.postMessage({type:'satto-sample-paper',paper},targetOrigin);}
      catch{onFailure();}
      cleanup();
    }
    const timer=host.setTimeout(()=>{cleanup();onFailure();},15000);
    host.addEventListener('message',receive);
    return true;
  }
  function receive(){
    const source=host.opener;
    if(!source)return Promise.resolve(null);
    return new Promise(resolve=>{
      function finish(paper){host.removeEventListener('message',read);host.clearTimeout(timer);resolve(paper);}
      function read(event){
        if(event.source===source&&event.origin===origin&&event.data?.type==='satto-sample-paper')finish(event.data.paper);
      }
      const timer=host.setTimeout(()=>finish(null),15000);
      host.addEventListener('message',read);
      try{source.postMessage({type:'satto-sample-ready'},targetOrigin);}
      catch{finish(null);}
    });
  }
  return {open,receive};
}
if(typeof module!=='undefined')module.exports=createSampleTransfer;
else window.SattoSampleTransfer=createSampleTransfer(window);
