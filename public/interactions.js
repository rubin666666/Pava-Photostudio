const lightEffects = document.documentElement.classList.contains('light-effects');
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
const canAnimate = () => !lightEffects && !motionPreference.matches;
const mobileLayout = matchMedia('(max-width:900px), (pointer:coarse) and (orientation:landscape) and (max-height:500px)');

/* ── Burger menu ───────────────────────────────────────────── */
(function () {
  const nav    = document.querySelector('.top-nav');
  const burger = document.querySelector('.nav-burger');
  const links  = document.querySelector('.nav-links');
  if (!nav || !burger || !links) return;

  function openMenu() {
    nav.classList.remove('receding');
    nav.classList.add('nav-open');
    if (canAnimate()) {
      [...links.children].forEach((link,i) => link.animate([
        {opacity:0,translate:'-12px 0'}, {opacity:1,translate:'none'}
      ], {duration:280,delay:i*30,easing:'ease-out',fill:'backwards'}));
    }
    burger.setAttribute('aria-expanded', 'true');
    burger.setAttribute('aria-label', (pavaEnglish?'Close menu':'Закрити меню'));
  }
  function closeMenu() {
    if (!nav.classList.contains('nav-open')) return;
    nav.classList.remove('nav-open');
    burger.setAttribute('aria-expanded', 'false');
    burger.setAttribute('aria-label', (pavaEnglish?'Open menu':'Відкрити меню'));
    if (links.contains(document.activeElement)) burger.focus({preventScroll:true});
  }

  burger.addEventListener('click', () => {
    nav.classList.contains('nav-open') ? closeMenu() : openMenu();
  });

  // Close on nav link click
  links.querySelectorAll('a').forEach((a) => a.addEventListener('click', closeMenu));

  // Close on outside click
  document.addEventListener('click', (e) => {
    if (nav.classList.contains('nav-open') && !nav.contains(e.target)) closeMenu();
  });

  // The full-screen menu obscures the page. Keep keyboard navigation on visible controls.
  document.addEventListener('keydown', (e) => {
    if (!nav.classList.contains('nav-open')) return;
    if (e.key === 'Escape') {
      closeMenu();
      burger.focus({preventScroll:true});
    } else if (e.key === 'Tab') {
      const controls = nav.querySelectorAll('a,button');
      const first = controls[0], last = controls[controls.length-1];
      if (e.target === (e.shiftKey ? first : last)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    } else if (['ArrowUp','ArrowDown','Home','End'].includes(e.key)) {
      const items = [...links.children];
      const i = items.indexOf(e.target);
      const n = items.length;
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? n-1 :
        e.key === 'ArrowDown' ? (i+1)%n : (Math.max(i,0)+n-1)%n;
      e.preventDefault();
      items[next].focus();
    }
  });
  nav.addEventListener('focusout', (event) => {
    if (event.relatedTarget && !nav.contains(event.relatedTarget)) closeMenu();
  });
  window.matchMedia('(max-width: 900px)').addEventListener('change', closeMenu);
})();

// Measure each section once per layout change, not once per scroll event.
// The header and mobile dock share positions but use different thresholds.
{
  const hero = document.querySelector('.hero');
  const wordmark = hero.querySelector('.hero-logo');
  const shade = hero.querySelector('.cover-shade');
  const scrollBtn = hero.querySelector('.hero-scroll');
  const nav = document.querySelector('.top-nav');
  const home = nav.querySelector('.nav-brand');
  const mark = home.querySelector('.nav-logo');
  const dock = document.querySelector('.dock');
  const topLink = dock.querySelector('a[href="#top"]');
  const topButton = document.getElementById('to-top');
  const studioPhoto = document.querySelector('.intro-photo');
  const footer = document.querySelector('.footer');
  const contacts = document.getElementById('footer-contacts');
  const contactsLink = nav.querySelector('a[href="#footer-contacts"]');
  const narrowDesktop = matchMedia('(min-width:901px) and (max-width:1340px)');
  const sections = Array.from(document.querySelectorAll('.main-page > section'), section => ({
    section,
    navLink: nav.querySelector('a[href="#'+section.id+'"]'),
    dockLink: dock.querySelector('a[href="#'+section.id+'"]')
  }));
  const about = sections.find(item => item.section.id === 'about');
  let heroHeight, footerTop, pageHeight, currentNav, currentDock;
  let pending = false, layoutChanged = true, resized = false;
  let atStart = true;
  // A fragment jump or quick swipe can precede the first animation frame.
  let previousY = 0, resizedAt = -Infinity, anchorY = 0, lastFraction = 0;
  let viewportWidth = window.innerWidth, hadParallax = false;

  function measure(scroll) {
    layoutChanged = false;
    heroHeight = hero.offsetHeight;
    footerTop = footer.getBoundingClientRect().top + scroll;
    pageHeight = document.documentElement.scrollHeight;
    for (const item of sections) {
      const rect = item.section.getBoundingClientRect();
      item.top = rect.top + scroll;
      item.bottom = rect.bottom + scroll;
    }
  }

  function updateDock(y, visible, active) {
    const entering = !dock.classList.contains('visible');
    if (!visible) {
      anchorY = y;
      if (!entering) dock.classList.remove('visible', 'retracted');
      return;
    }
    if (entering) dock.classList.add('visible');
    // Measure travel from the last turning point. Retract on the way out
    // of the hero without briefly flashing the dock.
    const down = dock.classList.contains('retracted');
    anchorY = down ? Math.max(anchorY,y) : Math.min(anchorY,y);
    if (down ? anchorY-y >= 14 : y-anchorY >= (entering ? 1 : 36)) {
      dock.classList.toggle('retracted', !down);
      anchorY = y;
    }
    if (active !== currentDock) {
      currentDock?.classList.remove('current');
      active?.classList.add('current');
      currentDock = active;
    }
  }

  function paint() {
    pending = false;
    const scroll = window.scrollY;
    // The landing view only needs the logo state. Let the browser lay out
    // below-fold sections normally until the first scroll or fragment jump.
    if(atStart && scroll===0){
      nav.classList.toggle('at-cover',canAnimate());
      return;
    }
    atStart=false;
    const y = Math.max(scroll, 0);
    const height = window.innerHeight;
    const animate = canAnimate();
    if (layoutChanged) measure(scroll);

    let activeNav, activeDock = topLink;
    for (const item of sections) {
      if (item.top > y + 220) break;
      if (item.navLink) activeNav = item.navLink;
      if (item.dockLink && item.top <= y + 160) activeDock = item.dockLink;
    }
    if (y + height >= pageHeight - 4 || (footerTop <= y + 220 && contacts.getBoundingClientRect().top <= 220)) {
      activeNav = contactsLink;
    }
    const showDock = mobileLayout.matches && heroHeight - y < 80 && footerTop - y > height - 80;
    const bottom = narrowDesktop.matches ? Math.max(24, height + y - footerTop + 12) + 'px' : '';
    const parallax = animate && !mobileLayout.matches;
    const photo = parallax && about.top < y + height && about.bottom > y && studioPhoto.getBoundingClientRect();
    const source = animate && y < heroHeight && wordmark.getBoundingClientRect();
    const distance = source ? source.top + y + source.height * .45 : 0;
    const moving = animate && y > 0 && y < distance;
    const slot = moving && home.getBoundingClientRect();
    const logoWidth = moving && (mark.offsetWidth || slot.width);

    // Keep all geometry reads above the first style or class change.
    if (activeNav !== currentNav) {
      currentNav?.removeAttribute('aria-current');
      activeNav?.setAttribute('aria-current', 'location');
      currentNav = activeNav;
    }
    updateDock(y, showDock, activeDock);
    if (moving) {
      const remaining = 1 - y / distance;
      const dx = (source.left + source.width/2 - slot.left - slot.width/2) * remaining**1.5;
      const dy = (source.top + y + source.height/2 - slot.top - slot.height/2) * remaining;
      const scale = 1 + (source.width/logoWidth - 1) * remaining**1.5;
      mark.style.transform = `translate(${dx}px,${dy}px) scale(${scale})`;
    } else if (mark.style.transform) {
      mark.style.removeProperty('transform');
    }
    nav.classList.toggle('carrying-logo', moving);
    nav.classList.toggle('at-cover', animate && y === 0);
    nav.classList.toggle('brand-lands', animate && y >= distance);
    nav.classList.toggle('compact', y > (animate ? distance : 70));
    if (resized || !animate || y < distance + 100 || Math.abs(y - previousY) > 12) {
      nav.classList.toggle('receding', animate && y > distance + 100 && y > previousY && performance.now() - resizedAt > 600);
      previousY = y;
      resized = false;
    }
    if (!parallax && hadParallax) {
      studioPhoto.style.removeProperty('--float');
    } else if (photo && photo.top < height && photo.bottom > 0) {
      const progress = (height - photo.top) / (height + photo.height);
      studioPhoto.style.setProperty('--float', (progress - .5) * 7 + '%');
    }
    if (topButton.hidden !== (y < height)) topButton.hidden = y < height;
    if (topButton.style.bottom !== bottom) topButton.style.bottom = bottom;
    scrollBtn.classList.toggle('hidden', y > 80);
    const fraction = animate ? Math.min(1, y / heroHeight) : 0;
    if (fraction !== lastFraction || parallax !== hadParallax) {
      if (parallax) hero.style.setProperty('--shift', fraction * 48 + 'px');
      else if (hadParallax) hero.style.removeProperty('--shift');
      hadParallax = parallax;
      shade.style.opacity = fraction * .68;
      lastFraction = fraction;
    }
  }

  function schedule() {
    if (!pending) requestAnimationFrame(paint);
    pending = true;
  }
  function invalidate() {
    layoutChanged = true;
    schedule();
  }
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', () => {
    // The browser toolbar changes height during a swipe. Don't reverse the
    // header or remeasure the page; ResizeObserver handles actual reflows.
    if (mobileLayout.matches && window.innerWidth === viewportWidth) return schedule();
    viewportWidth = window.innerWidth;
    resizedAt = performance.now();
    resized = true;
    invalidate();
  });
  const layout = new ResizeObserver(invalidate);
  for (const element of [document.body, hero, footer, ...sections.map(item => item.section)]) layout.observe(element);
  const logo = new ResizeObserver(schedule);
  for (const element of [wordmark, home, nav]) logo.observe(element);
  motionPreference.addEventListener('change', schedule);
  schedule();

  topButton.onclick = () => {
    window.scrollTo({top:0, behavior:motionPreference.matches ? 'instant' : 'smooth'});
    home.focus({preventScroll:true});
  };
  scrollBtn.addEventListener('click', (e) => {
    e.preventDefault();
    about.section.scrollIntoView({behavior:canAnimate() ? 'smooth' : 'instant'});
  });
}

const revealPhotos = '.gallery .tile, .intro-photo span, .bg-item';
const revealTargets = document.querySelectorAll(`
  ${revealPhotos}, .main-page .story-copy, .main-page .section-row,
  .main-page h2:not(.sr-heading, .section-row h2, .story-copy h2),
  #pricing .price-item, #reviews .reviews-carousel, .footer-top
`);

if (canAnimate() && revealTargets.length) {
  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          const element=entry.target;
          revealObserver.unobserve(element);
          if (!canAnimate() || entry.boundingClientRect.top < 0) return;
          // Keep text anchored to the finger; fade only the incoming photos.
          const photo=element.matches(revealPhotos) && element.querySelector('img');
          if(photo){
            const develop=()=>{
              if(!canAnimate())return;
              if(mobileLayout.matches){
                photo.animate({opacity:[.6,1]},{duration:240,easing:'ease-out'});
              }else{
                photo.animate([{opacity:.25,filter:'grayscale(1) brightness(1.18)'},{opacity:1,filter:'none'}],{duration:620,easing:'ease-out'});
              }
            };
            if(photo.complete)develop();else photo.addEventListener('load',develop,{once:true});
          }else if(!mobileLayout.matches){
            // The heading leads; content follows without hiding focusable controls.
            const detail=element.matches('.price-item, .reviews-carousel');
            element.animate(
              [{opacity:detail ? .56 : .36,translate:detail?'0 14px':'0 9px'},{opacity:1,translate:'none'}],
              {duration:detail?520:430,easing:'cubic-bezier(.22,1,.36,1)'}
            );
          }
        }
      });
    },
    { threshold: 0 }
  );

  revealTargets.forEach((element) => revealObserver.observe(element));
  const brand=document.querySelector('.hero-brand');
  try{
    if(brand && matchMedia('(min-width:761px)').matches && !sessionStorage.getItem('pava-intro')){
      brand.classList.add('drawing');
      const logo=brand.querySelector('img');
      const finish=()=>brand.classList.remove('loading-brand');
      if(!logo.complete){
        brand.classList.add('loading-brand');
        logo.addEventListener('load',finish,{once:true});
        logo.addEventListener('error',finish,{once:true});
        setTimeout(finish,2500);
      }
      sessionStorage.setItem('pava-intro','1');
    }
  }catch{}
}

function initReviews() {
  const section = document.querySelector('#reviews');
  const track = section.querySelector('[data-reviews-track]');
  const prev = section.querySelector('[data-reviews-prev]');
  const next = section.querySelector('[data-reviews-next]');
  const indicators = section.querySelector('[data-reviews-dots]');
  next.after(indicators);

  let index = 0, timer, inView = false, touch;
  let slides=[],dots=[];
  function refresh(){
    clearTimeout(timer);
    slides=[...track.children];
    index=0;
    touch=null;
    prev.hidden=next.hidden=indicators.hidden=slides.length<2;
    dots=slides.map((_,i)=>{
      const dot=document.createElement('button');
      dot.type='button';
      dot.className='reviews-dot';
      dot.setAttribute('aria-label',(pavaEnglish?'Review ':'Відгук ')+(i+1));
      dot.onclick=()=>show(i);
      return dot;
    });
    indicators.replaceChildren(...dots);
    show(0);
  }

  function show(i) {
    if(!slides.length)return;
    const previous = index;
    index = (i + slides.length) % slides.length;
    dots.forEach((dot, j) => {
      dot.classList.toggle('is-active', j === index);
      dot.setAttribute('aria-current', String(j === index));
      slides[j].setAttribute('aria-hidden', String(j !== index));
    });
    if (previous !== index && canAnimate()) {
      slides[index].animate([
        {opacity:0, translate:(i < previous ? '-10px' : '10px') + ' 0'},
        {opacity:1, translate:'none'}
      ], {duration:420,easing:'ease-out'});
    }
    schedule();
  }

  // Let people finish reading. Only cycle visible reviews, never during interaction.
  function schedule() {
    clearTimeout(timer);
    const autoplay = slides.length>1 && inView && canAnimate() && !document.hidden && !touch &&
      !section.matches(':focus-within') && !(matchMedia('(hover:hover)').matches && section.matches(':hover'));
    track.setAttribute('aria-live', autoplay ? 'off' : 'polite');
    if (autoplay) {
      const duration = Math.max(7500, slides[index].textContent.trim().length * 55);
      timer = setTimeout(() => show(index+1), duration);
    }
  }

  prev.addEventListener('click', () => show(index-1));
  next.addEventListener('click', () => show(index+1));
  section.addEventListener('keydown', event => {
    if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === 'Home') show(0);
    else if (event.key === 'End') show(slides.length-1);
    else show(index + (event.key === 'ArrowRight' ? 1 : -1));
    if (indicators.contains(event.target)) dots[index].focus({preventScroll:true});
  });
  track.addEventListener('touchstart', event => {
    touch = event.touches.length === 1 ? event.touches[0] : null;
    schedule();
  }, {passive:true});
  track.addEventListener('touchend', event => {
    if (!touch) return;
    const dx = event.changedTouches[0].clientX - touch.clientX;
    const dy = event.changedTouches[0].clientY - touch.clientY;
    touch = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) show(index + (dx < 0 ? 1 : -1));
    else schedule();
  });
  track.addEventListener('touchcancel', () => { touch = null; schedule(); });
  for (const type of ['mouseenter','mouseleave','focusin','focusout']) {
    section.addEventListener(type, () => requestAnimationFrame(schedule));
  }
  document.addEventListener('visibilitychange', schedule);
  motionPreference.addEventListener('change', schedule);
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    schedule();
  }).observe(track);
  refresh();
  return refresh;
}
// Animated stat counters
{
  const statNums = Array.from(document.querySelectorAll('.stat-num[data-target]'));
  if (statNums.length && canAnimate()) {
    const counterObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        const target = parseInt(el.dataset.target, 10);
        const duration = 1400;
        const startTime = performance.now();
        const tick = (now) => {
          const progress = Math.min((now - startTime) / duration, 1);
          const ease = 1 - Math.pow(1 - progress, 3);
          el.textContent = Math.round(ease * target);
          if (progress < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        counterObserver.unobserve(el);
      });
    }, { threshold: 0.5 });
    statNums.forEach(el => counterObserver.observe(el));
  }
}
