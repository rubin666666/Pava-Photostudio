(() => {
  const root = document.documentElement;
  const key = 'pava-public-theme';
  const english = root.lang === 'en';
  const connection = navigator.connection;
  const saveData = document.currentScript?.hasAttribute('data-saving')
    || connection?.saveData || /2g/.test(connection?.effectiveType || '') || navigator.deviceMemory <= 2;
  root.classList.toggle('light-effects',saveData);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'theme-switch';
  button.innerHTML = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
    <g class="sun"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4L19 5"/></g>
    <path class="moon" d="M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z"/>
  </svg>`;
  function apply(light) {
    root.dataset.theme = light ? 'light' : 'dark';
    const label = english ? (light ? 'Use dark theme' : 'Use light theme')
      : (light ? 'Увімкнути темну тему' : 'Увімкнути світлу тему');
    button.title = label;
    button.setAttribute('aria-label', label);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', light ? '#f1ebe1' : '#111214');
  }
  let light = false;
  try { light = localStorage.getItem(key) === 'light'; } catch {}
  apply(light);
  if (document.currentScript?.hasAttribute('data-hero')) {
    const photo = document.createElement('link');
    const size = saveData || matchMedia('(max-width:760px)').matches ? 'mobile' : 'wide';
    photo.rel = 'preload';
    photo.as = 'image';
    photo.fetchPriority = 'high';
    photo.href = `/images/main/hero-${light ? 'light-' : ''}${size}.webp`;
    document.head.append(photo);
  }
  button.onclick = () => {
    const next=root.dataset.theme !== 'light';
    const change=()=>{
      apply(next);
      try { localStorage.setItem(key,root.dataset.theme); } catch {}
    };
    if(document.startViewTransition && !root.classList.contains('light-effects') && matchMedia('(prefers-reduced-motion:no-preference)').matches){
      document.startViewTransition(change);
    }else change();
  };
  window.addEventListener('storage',e => { if (e.key === key) apply(e.newValue === 'light'); });
  document.addEventListener('DOMContentLoaded',()=>{
    const brand = document.querySelector('.nav-brand,.journal-nav a');
    brand?.after(button);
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
