'use strict';
const token=location.hash.slice(1), board=document.getElementById('groups'), statusText=document.getElementById('status');
const fit=fitBoard(board);
const display=(groups,opts)=>{showBoard(board,groups,opts);fit();};
const showHelp=()=>{statusText.textContent='先生用の画面でチーム分けを作り、「結果だけ映す」を開いてください。';};
if(/^[a-f0-9]{32}$/.test(token)){
  history.replaceState(null,'',location.pathname);
  const bus=new BroadcastChannel('satto-board-'+token);
  statusText.textContent='チーム分けを受け取っています…';
  const timer=setTimeout(()=>{bus.close();showHelp();},10000);
  bus.onmessage=({data})=>{
    const payload=Array.isArray(data)?{groups:data}:data;
    if(!payload||!validBoard(payload.groups))return;
    clearTimeout(timer);bus.close();statusText.textContent='';
    display(payload.groups,{numbers:payload.numbers===true,party:payload.party,genderColors:payload.genderColors,badgeNumbers:payload.badgeNumbers});
  };
  bus.postMessage('ready');
}else{
  const old=readProjection(token);
  if(old.length)display(namedBoard(old,String),{numbers:true});else showHelp();
}
const full=document.getElementById('fullscreen');
if(!document.fullscreenEnabled) full.hidden=true;
full.onclick=async()=>{try {if(document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen();}catch{}};
document.addEventListener('fullscreenchange',()=>{full.textContent=document.fullscreenElement?'全画面を終了':'全画面';});
