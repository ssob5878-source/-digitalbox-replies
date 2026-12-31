const CACHE='digitalbox-replies-v6.2';
const PREFIX='digitalbox-replies-';
const CORE=['./start.html','./index.html','./manifest.webmanifest?v=6','./icon-192.png','./icon-512.png','./app.css?v=6','./visual.css?v=6.2','./theme.js?v=6.1','./vault.js?v=6','./invoice.js?v=6','./app.js?v=6'];
const PHOTOS=['launch','fabric-wholesale','ecommerce-launch','smart-business-dashboard','personal-finance-system','complete'].map(p=>'./assets/'+p+'.jpg');
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 await cache.addAll(CORE.map(path=>new Request(path,{cache:"reload"})));
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith(PREFIX)&&name!==CACHE)await caches.delete(name);
 await self.clients.claim();
})()));
let imageTask=null;
self.addEventListener('message',event=>{
 if(event.data?.type!=='CACHE_PHOTOS')return;
 if(!imageTask)imageTask=(async()=>{
  const cache=await caches.open(CACHE);
  let complete=true;
  for(const path of PHOTOS){
   if(await cache.match(path))continue;
   try{await cache.add(path);}catch{complete=false}
  }
  return complete;
 })().finally(()=>{imageTask=null});
 event.waitUntil(imageTask.then(complete=>event.source?.postMessage({type:'PHOTOS_READY',complete})));
});
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url);
 if(req.method!=='GET'||url.origin!==self.location.origin||!url.href.startsWith(self.registration.scope)||!url.pathname.startsWith('/-digitalbox-replies/'))return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);
  if(req.mode==='navigate')return (await cache.match('./start.html'))||fetch(req);
  const hit=await cache.match(req);if(hit)return hit;
  const response=await fetch(req);
  if(response.ok&&PHOTOS.some(p=>new URL(p,self.registration.scope).href===url.href)){
   try{await cache.put(req,response.clone());}catch{}
  }
  return response;
 })());
});


