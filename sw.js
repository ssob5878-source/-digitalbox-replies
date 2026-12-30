const CACHE='digitalbox-replies-v1';
const PREFIX='digitalbox-replies-';
const ASSETS=["./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./assets/launch.jpg", "./assets/fabric-wholesale.jpg", "./assets/ecommerce-launch.jpg", "./assets/smart-business-dashboard.jpg", "./assets/personal-finance-system.jpg", "./assets/complete.jpg"];
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{const cache=await caches.open(CACHE);await cache.addAll(ASSETS);await self.skipWaiting()})());
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{for(const name of await caches.keys()){if(name.startsWith(PREFIX)&&name!==CACHE)await caches.delete(name)}await self.clients.claim()})());
});
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url);
 if(req.method!=='GET'||url.origin!==self.location.origin||!url.href.startsWith(self.registration.scope))return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);
  if(req.mode==='navigate')return (await cache.match('./index.html'))||fetch(req);
  const hit=await cache.match(req);if(hit)return hit;
  return fetch(req);
 })());
});
