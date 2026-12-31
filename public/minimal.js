(() => {
  const sheets = [...document.querySelectorAll('dialog.sheet')];
  function present(sheet) {
    if (!sheet || sheet.open) return;
    document.querySelector('.sheet[open]')?.close();
    if (document.querySelector('.nav-open')) document.querySelector('.nav-burger').click();
    // Build optional tools synchronously on first use, before native focus
    // selection. Direct fragment links take the same path as a button.
    sheet.dispatchEvent(new Event('pava:prepare'));
    sheet.showModal();
    sheet.scrollTop = 0;
  }
  for (const button of document.querySelectorAll('[data-panel]')) {
    const sheet = document.getElementById(button.dataset.panel + '-window');
    button.setAttribute('aria-haspopup','dialog');
    button.setAttribute('aria-controls',sheet.id);
    button.onclick = () => present(sheet);
  }
  // Only a downward gesture started at the top may take over native scrolling.
  const reduceMotion=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
  const settling=new WeakMap();
  let drag;
  function release(dismiss=false){
    if(!drag)return;
    const {sheet,offset}=drag;
    drag=null;
    sheet.removeEventListener('touchmove',pull);
    sheet.style.removeProperty('--pull-y');
    if(offset && !reduceMotion()){
      const motion=sheet.animate([{transform:'translateY('+offset+'px)'},{transform:dismiss?'translateY(100dvh)':'none'}],
        {duration:dismiss?200:185,easing:'cubic-bezier(.22,.72,.35,1)'});
      if(!dismiss)settling.set(sheet,motion);
    }
    if(dismiss){
      if(sheet.tagName==='DIALOG')sheet.close();
      else sheet.querySelector('.booking-modal-close').click();
    }
  }
  function pull(e){
    if(!drag || e.touches.length!==1 || !e.cancelable)return release();
    const t=e.touches[0],dx=Math.abs(t.clientX-drag.x),dy=t.clientY-drag.y;
    if(!drag.active){
      if(dx<4 && Math.abs(dy)<4)return;
      if(dy<=dx*1.2)return release();
      drag.active=true;
    }
    e.preventDefault();
    if(reduceMotion())return;
    drag.offset=Math.max(0,drag.origin+dy*.9);
    drag.sheet.style.setProperty('--pull-y',drag.offset+'px');
  }
  document.addEventListener('touchstart',e=>{
    release();
    if(e.touches.length!==1 || window.visualViewport?.scale>1)return;
    const sheet=e.target.closest('dialog.sheet[open],dialog.studio-dialog[open],.booking-modal.is-open .booking-modal-dialog');
    if(!sheet || e.target.closest('input,select,textarea,button,a,video,[contenteditable],.album-grid img'))return;
    const t=e.touches[0];
    // A native dialog's backdrop also targets the dialog itself.
    const box=sheet.getBoundingClientRect();
    if(t.clientX<box.left||t.clientX>box.right||t.clientY<box.top||t.clientY>box.bottom)return;
    if(!e.target.closest('.sheet>header')){
      for(let el=e.target;el!==sheet.parentElement;el=el.parentElement){
        if(el.scrollTop>0)return;
      }
    }
    // If a finger catches a returning sheet, continue from the visible position.
    const motion=settling.get(sheet);
    let origin=0;
    if(motion?.playState==='running'){
      const transform=getComputedStyle(sheet).transform;
      if(!reduceMotion()&&transform!=='none')origin=new DOMMatrixReadOnly(transform).m42;
      motion.cancel();
      sheet.style.setProperty('--pull-y',origin+'px');
    }
    drag={sheet,x:t.clientX,y:t.clientY,origin,offset:origin,threshold:Math.min(100,Math.max(48,box.height*.19))};
    sheet.addEventListener('touchmove',pull,{passive:false});
  },{passive:true});
  document.addEventListener('touchend',e=>{
    if(!drag)return;
    const t=e.changedTouches[0],dy=t.clientY-drag.y;
    release(drag.active && dy>=drag.threshold && dy>Math.abs(t.clientX-drag.x)*1.2);
  },{passive:true});
  document.addEventListener('touchcancel',()=>release(),{passive:true});
  matchMedia('(orientation:landscape)').addEventListener('change',()=>release());
  for (const sheet of sheets) {
    sheet.addEventListener('click',event => {
      const r = sheet.getBoundingClientRect();
      const outside=event.clientX<r.left || event.clientX>r.right || event.clientY<r.top || event.clientY>r.bottom;
      if(event.target.closest('[data-dismiss],a') || (outside && event.target===sheet))sheet.close();
    });
    sheet.onclose=()=>{
      sheet.querySelectorAll('video').forEach(video=>video.pause());
      if (location.hash && sheet.contains(document.getElementById(location.hash.slice(1))))
        history.replaceState(null,'',location.pathname+location.search);
    };
  }
  document.addEventListener('click',e=>{
    if(e.target.closest('[data-open-booking],[data-open-rules],.samples a'))document.querySelector('.sheet[open]')?.close();
  },true);
  function openLinkedSheet(){
    const target=document.getElementById(location.hash.slice(1));
    present(target?.closest('dialog.sheet'));
    if(location.hash==='#journal')location.replace(pavaEnglish?'/en/ideas':'/ideas');
  }
  window.addEventListener('hashchange',openLinkedSheet);
  openLinkedSheet();
  const reset=makeButton((pavaEnglish?'Reset filters':'Скинути фільтри'),()=>{
    clearExtras();
    toneFilter.value=genreFilter.value='';
    applyFilters();
  });
  document.querySelector('#filter-controls').append(reset);
  document.querySelector('#no-matches').onclick=()=>reset.click();
  const viewer=document.querySelector('.gallery-lightbox');
  let timer;
  function wake(){
    clearTimeout(timer);
    viewer.classList.remove('idle');
    if(viewer.classList.contains('is-open')&&!matchMedia('(prefers-reduced-motion:reduce)').matches)
      timer=setTimeout(()=>viewer.classList.add('idle'),3500);
  }
  new MutationObserver(wake).observe(viewer,{attributes:true,attributeFilter:['aria-hidden']});
  for(const name of ['pointermove','pointerdown','keydown','focusin'])viewer.addEventListener(name,wake);

  // Keep one history entry per overlay, including nested rules and confirmations.
  const nav=document.querySelector('.top-nav');
  const booking=document.querySelector('#booking-modal');
  const rules=document.querySelector('#rules-modal');
  const layers=[nav,viewer,booking,rules].filter(Boolean);
  const dismiss=new Map([
    [nav,()=>nav.querySelector('.nav-burger').click()],
    [viewer,()=>viewer.querySelector('.gallery-lightbox-close').click()],
    [booking,()=>document.querySelector('#close-booking-modal').click()],
    [rules,()=>document.querySelector('#close-rules-modal').click()]
  ]);
  const visible=()=>[
    ...layers.filter(el=>el.matches('.nav-open,.is-open')),
    ...document.querySelectorAll('dialog[open]')
  ];
  // Only remember UI identifiers; never put booking fields, notes or dialog
  // text in history. Fragment-based links still use their own hash handlers.
  function layerName(layer){
    if(layer===nav)return 'menu';
    if(layer===viewer)return 'photo';
    if(layer===rules)return 'rules';
    if(layer.matches('dialog.sheet'))return layer.id;
    return '';
  }
  function restoreLayer(name){
    if(name==='menu'){
      const toggle=nav.querySelector('.nav-burger');
      if(toggle.offsetWidth&&!nav.classList.contains('nav-open'))toggle.click();
    }else if(name==='photo'){
      const tile=galleryTiles.find(t=>photoId(t)===lastPhoto);
      if(tile&&!viewer.classList.contains('is-open'))openLightbox(tile);
    }else if(name==='rules'){
      const source=booking.classList.contains('is-open')?booking:document.querySelector('.footer');
      source.querySelector('[data-open-rules]')?.click();
    }else{
      const sheet=sheets.find(dialog=>dialog.id===name);
      if(sheet)present(sheet);
    }
  }
  let stack=[], pending=false, task;
  let initial=true;
  function syncLayers(){
    if(pending)return;
    const next=visible();
    if(next.length && stack.length===next.length && history.state?.pavaLayer===next.length && next.at(-1)!==stack.at(-1)){
      history.replaceState({pavaLayer:next.length,overlay:layerName(next.at(-1))},'');
    }
    // A real fragment navigation already provided a Back entry.
    if(next.length<stack.length && history.state?.pavaLayer){
      pending=true;
      history.back();
      return;
    }
    while(next.length>stack.length){
      const layer=next[stack.length];
      const hash=location.hash;
      const linked=stack.length===0 && hash && (
        (layer===booking && hash==='#booking') ||
        (layer===viewer && hash.startsWith('#photo=')) ||
        layer.contains(document.getElementById(hash.slice(1)))
      );
      const url=location.href;
      if(linked && initial && !history.state?.pavaLayer){
        history.replaceState(null,'',location.pathname+location.search+(layer===viewer?'#gallery':''));
      }
      if((!linked || initial) && history.state?.pavaLayer!==stack.length+1){
        history.pushState({pavaLayer:stack.length+1,overlay:linked?'':layerName(layer)},'',url);
      }
      stack.push(layer);
    }
    stack=next;
    initial=false;
  }
  function scheduleSync(){
    if(drag && !drag.sheet.closest('dialog[open],.booking-modal.is-open'))release();
    clearTimeout(task);
    // Allow a sheet-to-sheet handoff or a menu anchor to finish first.
    task=setTimeout(syncLayers,0);
  }
  const observer=new MutationObserver(scheduleSync);
  for(const el of layers)observer.observe(el,{attributes:true,attributeFilter:['class']});
  observer.observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']});
  window.addEventListener('popstate',event=>{
    if(!pending && event.state?.pavaLayer>stack.length && event.state.overlay){
      restoreLayer(event.state.overlay);
      // Forward already supplied the history entry. Record the restored layer
      // now: another Back can arrive before the deferred mutation observer.
      syncLayers();
      return;
    }
    const layer=stack.pop();
    // WebKit may finish going back from Rules after the user has already
    // dismissed Booking too. Don't let the restored fragment reopen it.
    if(pending && location.hash==='#booking' && stack.includes(booking) && !booking.classList.contains('is-open')){
      history.replaceState(null,'',location.pathname+location.search);
    }
    if(layer && !pending && visible().includes(layer)){
      if(layer.tagName==='DIALOG')layer.close();
      else dismiss.get(layer)();
    }
    // Restoring a fragment can discard the focus restored by dialog.close().
    if(layer?.tagName==='DIALOG' && !layer.open){
      const trigger=document.querySelector('[data-panel][aria-controls="'+layer.id+'"]');
      requestAnimationFrame(()=>{
        if(trigger?.offsetWidth && !visible().length)trigger.focus({preventScroll:true});
      });
    }
    pending=false;
    scheduleSync();
  });
  syncLayers();
})();
