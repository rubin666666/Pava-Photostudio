const cacheName='pava-offline-v6';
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
  // Shared portraits and campaign links also need the offline screen.
  // Never store a navigation response or the visitor's query in the cache.
  else if(req.mode==='navigate'&&!/^\/(admin|api|booking)/i.test(url.pathname)){
    const english=url.pathname==='/en'||url.pathname.startsWith('/en/');
    event.respondWith(fetch(req).catch(()=>caches.match(english?'/en/offline.html':'/offline.html')));
  }
});
