const cacheName='pava-offline-v1';
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(['/offline.html','/icon/192.png'])));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('pava-offline-')&&k!==cacheName).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==location.origin)return;
  if(url.pathname==='/icon/192.png')event.respondWith(caches.match(req).then(hit=>hit||fetch(req)));
  else if(req.mode==='navigate'&&!url.search&&!/^\/(admin|api|booking)/.test(url.pathname)){
    event.respondWith(fetch(req).catch(()=>caches.match('/offline.html')));
  }
});
