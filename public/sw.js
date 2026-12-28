const cacheName='pava-offline-v5';
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(['/offline.html','/en/offline.html','/offline.js','/icon/192.png'])));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('pava-offline-')&&k!==cacheName).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==location.origin)return;
  if(['/icon/192.png','/offline.js'].includes(url.pathname))event.respondWith(caches.match(req).then(hit=>hit||fetch(req)));
  else if(req.mode==='navigate'&&!url.search&&!/^\/(admin|api|booking)/.test(url.pathname)){
    const english=url.pathname==='/en'||url.pathname.startsWith('/en/');
    event.respondWith(fetch(req).catch(()=>caches.match(english?'/en/offline.html':'/offline.html')));
  }
});
