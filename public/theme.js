(() => {
  const root = document.documentElement;
  const key = 'pava-public-theme';
  const english = root.lang === 'en';
  const system = matchMedia('(prefers-color-scheme: light)');
  const modes = ['dark','light','auto'];
  const names = english ? ['Dark','Light','Automatic'] : ['Темна','Світла','Автоматично'];
  const title = english ? 'Theme' : 'Тема';
  let mode = 'dark';
  try { mode = localStorage.getItem(key) || mode; } catch {}
  const connection = navigator.connection;
  const saveData = document.currentScript?.hasAttribute('data-saving')
    || connection?.saveData || /^(slow-2g|2g|3g)$/.test(connection?.effectiveType || '')
    || navigator.deviceMemory <= 2;
  root.classList.toggle('light-effects',saveData);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'theme-switch';
  button.setAttribute('aria-expanded','false');
  button.setAttribute('aria-controls','theme-options');
  button.innerHTML = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
    <g class="sun"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4L19 5"/></g>
    <path class="moon" d="M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z"/>
    <path class="system" d="M3 4h18v13H3zM12 17v3M8 20h8"/>
  </svg>`;
  const panel = document.createElement('div');
  panel.id = 'theme-options';
  panel.setAttribute('role','group');
  panel.setAttribute('aria-label',title);
  panel.hidden = true;
  for (const [i,value] of modes.entries()) {
    const option = document.createElement('button');
    option.type = 'button';
    option.textContent = names[i];
    option.dataset.mode = value;
    option.onclick = () => {
      close(true);
      if (mode === value) return;
      const change = () => {
        apply(value);
        try { localStorage.setItem(key,mode); } catch {}
      };
      if (document.startViewTransition && !saveData && matchMedia('(prefers-reduced-motion:no-preference)').matches)
        document.startViewTransition(change);
      else change();
    };
    panel.append(option);
  }
  function apply(value) {
    mode = modes.includes(value) ? value : 'dark';
    const theme = mode === 'auto' ? (system.matches ? 'light' : 'dark') : mode;
    if (root.dataset.theme !== theme) root.dataset.theme = theme;
    root.dataset.themeMode = mode;
    const label = title + ': ' + names[modes.indexOf(mode)];
    button.title = label;
    button.setAttribute('aria-label', label);
    for (const option of panel.children) option.setAttribute('aria-pressed',String(option.dataset.mode===mode));
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme==='light' ? '#f1ebe1' : '#111214');
  }
  apply(mode);
  system.addEventListener('change',()=>{ if (mode==='auto') apply(mode); });
  window.addEventListener('storage',e=>{ if (e.key===key || e.key===null) apply(e.newValue); });
  if (document.currentScript?.hasAttribute('data-hero')) {
    // Set this before the browser lays out the first tiles, even when the
    // deferred gallery script arrives late. Fail open if that script is lost.
    if((saveData || matchMedia('(max-width:900px)').matches) && 'IntersectionObserver' in window){
      root.classList.add('defer-portraits');
      root.classList.add('defer-studio');
      document.addEventListener('DOMContentLoaded',()=>{
        const intro=document.querySelector('.intro-photo');
        if(!intro)return root.classList.remove('defer-studio');
        const observer=new IntersectionObserver(entries=>{
          if(!entries.some(entry=>entry.isIntersecting))return;
          observer.disconnect();
          root.classList.remove('defer-studio');
        },{rootMargin:'280px 0px'});
        observer.observe(intro);
      },{once:true});
      document.addEventListener('DOMContentLoaded',()=>{
        if(!document.querySelector('#studio-gallery.waiting-for-scroll'))root.classList.remove('defer-portraits');
      },{once:true});
    }
    const photo = document.createElement('link');
    const compact = root.dataset.theme==='dark' && (saveData || matchMedia('(max-width:600px) and (max-resolution:2.5dppx)').matches);
    const size = compact ? 'compact' : saveData || matchMedia('(max-width:760px)').matches ? 'mobile' :
      root.dataset.theme==='dark' && matchMedia('(min-width:1601px), (min-resolution:1.25dppx)').matches ? 'hd' : 'wide';
    photo.rel = 'preload';
    photo.as = 'image';
    photo.fetchPriority = 'high';
    const avif=compact && CSS.supports('background-image','image-set(url("a") type("image/avif"))');
    photo.type=avif?'image/avif':'image/webp';
    photo.href = `/images/main/hero-${root.dataset.theme==='light' ? 'light-' : '9679-'}${size}.${avif?'avif':'webp'}`;
    document.head.append(photo);
  }
  function close(restore=false) {
    panel.hidden=true;
    button.setAttribute('aria-expanded','false');
    if (restore) button.focus({preventScroll:true});
  }
  button.onclick=()=>{
    if (!panel.hidden) return close(true);
    panel.hidden=false;
    const rect=button.getBoundingClientRect();
    panel.style.right=Math.min(0,rect.right-panel.offsetWidth-8)+'px';
    button.setAttribute('aria-expanded','true');
    panel.children[modes.indexOf(mode)].focus({preventScroll:true});
  };
  const picker=document.createElement('div');
  picker.className='theme-picker';
  picker.append(button,panel);
  picker.onkeydown=e=>{
    if (panel.hidden) return;
    if (e.key==='Escape') { e.stopPropagation();close(true);return; }
    if (e.key!=='ArrowDown' && e.key!=='ArrowUp') return;
    e.preventDefault();
    e.stopPropagation();
    const i=modes.indexOf(e.target.dataset.mode || mode);
    panel.children[(i+(e.key==='ArrowDown'?1:-1)+modes.length)%modes.length].focus();
  };
  const dismiss=e=>{
    if (!panel.hidden && !panel.contains(e.target) && !button.contains(e.target)) close();
  };
  document.addEventListener('pointerdown',dismiss);
  document.addEventListener('focusin',dismiss);
  window.addEventListener('resize',()=>close());
  window.addEventListener('scroll',()=>{ if (!panel.hidden) close(); },{passive:true});
  document.addEventListener('DOMContentLoaded',()=>{
    const brand = document.querySelector('.nav-brand,.journal-nav a');
    const tools=document.querySelector('.nav-tools');
    if(tools)tools.prepend(picker);
    else brand?.after(picker);
    const language=document.querySelector('.language-switch');
    if(language)language.addEventListener('click',()=>{
      const sections=document.querySelectorAll('.hero,main > section[id],.footer');
      let best=0;
      language.hash='';
      for(const section of sections){
        const rect=section.getBoundingClientRect();
        const visible=Math.min(innerHeight,rect.bottom)-Math.max(64,rect.top);
        if(visible>best){
          best=visible;
          language.hash=section.matches('.footer')?'footer-contacts':section.matches('.hero')?'':section.id;
        }
      }
    });
  });
})();
