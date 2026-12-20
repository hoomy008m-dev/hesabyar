/* Hesabyar Service Worker — v220
 * A new worker remains waiting until the page confirms that encrypted data
 * has been flushed. A failed precache removes only this version's cache.
 */
const CACHE_PREFIX='hesabyar-pwa-';
const APP_VERSION='1.1.6';
const C='hesabyar-pwa-v220';
const A=[
  './','./index.html','./manifest.webmanifest','./icons/icon.svg',
  './icons/icon-180.png','./icons/icon-192.png','./icons/icon-512.png','./icons/icon-maskable.svg',
  './backup-validation.js','./error-boundary.js','./startup-data-guard.js','./domain/money.js',
  './csv-crypto.js','./csv-export-ui.js','./financial-reports.js','./financial-reports-ui.js',
  './crypto-backup.js','./vault-bootstrap.js','./app-core.js','./app-security.js',
  './enhancements.js','./financial-intelligence.js','./financial-calendar.js',
  './retail-shifts.js','./sales-commission.js','./hr-attendance.js','./crm-pipeline.js',
  './education-tuition.js','./contracting-progress.js','./service-workorders.js',
  './financial-statements.js','./report-builder.js','./module-vouchers.js','./distribution-routes.js',
  './production-planning.js','./clinic-appointments.js','./business-operations.js',
  './account.html','./account.js','./cloud-config.js'
];
const SCOPE=new URL(self.registration.scope);
const APP_INDEX=new URL('./index.html',SCOPE).href;
const CONFIG_ASSET=new URL('./cloud-config.js',SCOPE).href;
const ASSETS=new Set(A.map(path=>new URL(path,SCOPE).href));

self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(C);
    try{
      await Promise.all(A.map(async path=>{
        const url=new URL(path,SCOPE).href;
        const response=await fetch(url,{cache:'reload'});
        if(!response.ok)throw new Error('Precache failed: '+path+' ('+response.status+')');
        await cache.put(url,response);
      }));
    }catch(error){
      try{await caches.delete(C);}catch(_){}
      throw error;
    }
    /* Do not skip waiting here: the page must flush the vault first. */
  })());
});

self.addEventListener('message',event=>{
  const data=event.data||{};
  if(data.type==='SKIP_WAITING'){
    event.waitUntil((async()=>{
      const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
      if(windows.length>1){
        event.source?.postMessage({type:'UPDATE_BLOCKED_MULTITAB',openTabs:windows.length});
        return;
      }
      await self.skipWaiting();
    })());
    return;
  }
  if(data.type==='GET_VERSION'&&event.source){
    event.source.postMessage({type:'VERSION',version:APP_VERSION,cache:C});
  }
});

self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(
    keys.filter(key=>key.startsWith(CACHE_PREFIX)&&key!==C).map(key=>caches.delete(key))
  )).then(()=>self.clients.claim()));
});

self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  if(url.origin!==SCOPE.origin||!url.pathname.startsWith(SCOPE.pathname))return;

  if(request.mode==='navigate'){
    event.respondWith((async()=>{
      const cache=await caches.open(C);
      const cachedPage=await cache.match(request);
      const fallback=cachedPage||await cache.match(APP_INDEX);
      try{
        const response=await fetch(request,{cache:'no-store'});
        if(response.ok){cache.put(request.url,response.clone()).catch(()=>{});return response;}
        return fallback||response;
      }catch(_){return fallback||Response.error();}
    })());
    return;
  }

  if(url.href===CONFIG_ASSET){
    event.respondWith((async()=>{
      const cache=await caches.open(C);
      try{
        const response=await fetch(request,{cache:'no-store'});
        if(response.ok){cache.put(request,response.clone()).catch(()=>{});return response;}
        return await cache.match(request)||response;
      }catch(_){return await cache.match(request)||Response.error();}
    })());
    return;
  }

  if(!ASSETS.has(url.href))return;
  event.respondWith((async()=>{
    const cache=await caches.open(C);
    const cached=await cache.match(request);
    if(cached)return cached;
    const response=await fetch(request,{cache:'no-store'});
    if(response.ok&&response.type==='basic')cache.put(request,response.clone()).catch(()=>{});
    return response;
  })());
});
