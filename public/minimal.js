(() => {
  const sheets = [...document.querySelectorAll('dialog.sheet')];
  function present(sheet) {
    if (!sheet || sheet.open) return;
    document.querySelector('.sheet[open]')?.close();
    if (document.querySelector('.nav-open')) document.querySelector('.nav-burger').click();
    sheet.showModal();
    sheet.scrollTop = 0;
  }
  for (const button of document.querySelectorAll('[data-panel]')) {
    const sheet = document.getElementById(button.dataset.panel + '-window');
    button.setAttribute('aria-haspopup','dialog');
    button.setAttribute('aria-controls',sheet.id);
    button.onclick = () => present(sheet);
  }
  function swipeDown(sheet,dismiss) {
    let start;
    sheet.addEventListener('touchstart',e=>{
      start = sheet.scrollTop <= 0 && e.touches.length === 1 && !e.target.closest('input,select,textarea,.album-grid img') ? e.touches[0] : null;
    },{passive:true});
    sheet.addEventListener('touchend',e=>{
      const t=e.changedTouches[0];
      if(start && t.clientY-start.clientY>90 && Math.abs(t.clientX-start.clientX)<55) dismiss();
      start=null;
    });
  }
  swipeDown(document.querySelector('.rules-modal-dialog'),()=>document.querySelector('#close-rules-modal').click());
  for (const sheet of sheets) {
    sheet.addEventListener('click',event => {
      const r = sheet.getBoundingClientRect();
      const outside=event.clientX<r.left || event.clientX>r.right || event.clientY<r.top || event.clientY>r.bottom;
      if(event.target.closest('[data-dismiss],a') || (outside && event.target===sheet))sheet.close();
    });
    swipeDown(sheet,()=>sheet.close());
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
  let stack=[], pending=false, task;
  let initial=true;
  function syncLayers(){
    if(pending)return;
    const next=visible();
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
        history.pushState({pavaLayer:stack.length+1},'',url);
      }
      stack.push(layer);
    }
    stack=next;
    initial=false;
  }
  function scheduleSync(){
    clearTimeout(task);
    // Allow a sheet-to-sheet handoff or a menu anchor to finish first.
    task=setTimeout(syncLayers,0);
  }
  const observer=new MutationObserver(scheduleSync);
  for(const el of layers)observer.observe(el,{attributes:true,attributeFilter:['class']});
  observer.observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']});
  window.addEventListener('popstate',()=>{
    const layer=stack.pop();
    if(layer && !pending && visible().includes(layer)){
      if(layer.tagName==='DIALOG')layer.close();
      else dismiss.get(layer)();
    }
    pending=false;
    scheduleSync();
  });
  syncLayers();
})();
