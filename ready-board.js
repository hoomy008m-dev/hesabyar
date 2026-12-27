/* تابلوی مشتری «سفارش آماده است» (بازطراحی کافه فاز ۴). فقط شماره سفارش نشان می‌دهد؛ مخزن را باز نمی‌کند.
 * منبع داده: پیام «snapshot» نمایشگر آشپزخانه روی BroadcastChannel و نسخه ذخیره‌شده در localStorage (رویداد storage برای مرورگرهای بدون BroadcastChannel).
 * هر ۱۰ ثانیه «hello» می‌فرستد تا صفحه اصلی وضعیت تازه را دوباره بفرستد؛ اگر ۳۰ ثانیه خبری نرسد، قطع ارتباط را اعلام می‌کند. */
(function(root){
'use strict';
const K=root.HesabyarCafeKdsCore,doc=root.document;if(!K||!doc)return;
const $=id=>doc.getElementById(id);
let current=null,soundOn=false,audio=null,chimes=0,lastSig='';
function applyTheme(theme){for(const [k,v] of Object.entries(theme||{}))doc.documentElement.style.setProperty(k,v)}
function fill(list,nums,fresh){
 const el=$(list);el.replaceChildren(...nums.map(n=>{const li=doc.createElement('li');li.textContent=K.faDigits(n);li.dataset.number=n;if(fresh&&fresh.includes(n))li.className='fresh';return li}));
}
function chime(){
 chimes++;if(!soundOn)return;
 try{const AC=root.AudioContext||root.webkitAudioContext;if(!AC)return;audio=audio||new AC();const t=audio.currentTime;
  for(const [i,f] of [[0,660],[1,880],[2,1320]]){const o=audio.createOscillator(),g=audio.createGain();o.type='triangle';o.frequency.value=f;g.gain.setValueAtTime(0.0001,t+i*0.2);g.gain.exponentialRampToValueAtTime(0.3,t+i*0.2+0.02);g.gain.exponentialRampToValueAtTime(0.0001,t+i*0.2+0.25);o.connect(g).connect(audio.destination);o.start(t+i*0.2);o.stop(t+i*0.2+0.26)}}catch{}
}
function show(raw){
 const snap=K.normalizeSnapshot(raw);if(!snap)return;
 if(current&&snap.at<current.at)return;
 applyTheme(snap.theme);
 const sig=K.snapshotSignature(snap),fresh=K.newlyReady(current,snap);
 current=snap;
 if(sig!==lastSig){lastSig=sig;fill('preparingList',snap.preparing);fill('readyList',snap.ready,fresh);$('preparingEmpty').hidden=!!snap.preparing.length;$('readyEmpty').hidden=!!snap.ready.length;if(fresh.length)chime()}
 paintState();
}
function paintState(){
 const st=$('boardState'),stale=K.isStale(current);
 st.dataset.stale=String(!!current&&stale);
 st.textContent=!current?'در انتظار نمایشگر آشپزخانه…':stale?'ارتباط با صندوق قطع است؛ برنامه حساب‌یار را روی همین رایانه باز نگه دارید.':'به‌روز';
}
function readStored(){try{const v=root.localStorage.getItem(K.READY_STORAGE_KEY);return v?JSON.parse(v):null}catch{return null}}
let channel=null;try{if(typeof root.BroadcastChannel==='function'){channel=new root.BroadcastChannel(K.READY_CHANNEL);channel.onmessage=e=>{if(e&&e.data&&e.data.type==='snapshot')show(e.data.snapshot)}}}catch{channel=null}
root.addEventListener('storage',e=>{if(e.key===K.READY_STORAGE_KEY&&e.newValue){try{show(JSON.parse(e.newValue))}catch{}}});
const hello=()=>{try{channel&&channel.postMessage({type:'hello'})}catch{}};
$('boardSound').addEventListener('click',()=>{soundOn=!soundOn;const b=$('boardSound');b.setAttribute('aria-pressed',String(soundOn));b.textContent=soundOn?'صدای اعلام: روشن':'صدای اعلام: خاموش';if(soundOn){try{const AC=root.AudioContext||root.webkitAudioContext;if(AC){audio=audio||new AC();audio.resume&&audio.resume().catch(()=>{})}}catch{}}});
$('boardFull').addEventListener('click',()=>{try{if(doc.fullscreenElement){doc.exitFullscreen()}else{const r=doc.documentElement.requestFullscreen&&doc.documentElement.requestFullscreen();if(r&&r.catch)r.catch(()=>{})}}catch{}});
doc.addEventListener('fullscreenchange',()=>{$('boardFull').textContent=doc.fullscreenElement?'خروج از تمام‌صفحه':'تمام‌صفحه'});
show(readStored());paintState();hello();
root.setInterval(()=>{hello();paintState()},10000);
root.HesabyarReadyBoard=Object.freeze({state:()=>current?JSON.parse(JSON.stringify({preparing:current.preparing,ready:current.ready,soundOn,chimes})):null});
})(typeof window!=='undefined'?window:globalThis);
