const lightEffects = document.documentElement.classList.contains('light-effects');
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
const canAnimate = () => !lightEffects && !motionPreference.matches;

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

{
  const navLinks = Array.from(document.querySelectorAll('.nav-links a'));
  const trackedLinks = navLinks
    .map((link) => ({ link, section: link.hash ? document.getElementById(link.hash.slice(1)) : null }))
    .filter((item) => item.section);

  if (trackedLinks.length) {
    let scrollFrame = 0;
    const updateActiveNavigation = () => {
      scrollFrame = 0;
      const atPageBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      const current = atPageBottom
        ? trackedLinks.find((item) => item.section.id === 'footer-contacts')
        : [...trackedLinks].reverse().find((item) => item.section.getBoundingClientRect().top <= 220);
      const previous = navLinks.find(link => link.hasAttribute('aria-current'));
      if (previous === current?.link) return;
      previous?.removeAttribute('aria-current');
      current?.link.setAttribute('aria-current', 'location');
    };
    const scheduleNavigationUpdate = () => {
      if (!scrollFrame) scrollFrame = window.requestAnimationFrame(updateActiveNavigation);
    };

    window.addEventListener('scroll', scheduleNavigationUpdate, { passive: true });
    window.addEventListener('resize', scheduleNavigationUpdate);
    updateActiveNavigation();
  }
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
          const photo=element.matches(revealPhotos) && element.querySelector('img');
          if(photo){
            const develop=()=>canAnimate() && photo.animate([{opacity:.25,filter:'grayscale(1) brightness(1.18)'},{opacity:1,filter:'none'}],{duration:620,easing:'ease-out'});
            if(photo.complete)develop();else photo.addEventListener('load',develop,{once:true});
          }else{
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
    if(brand && !sessionStorage.getItem('pava-intro')){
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
  const slides = [...track.children];
  prev.hidden = next.hidden = indicators.hidden = slides.length < 2;
  if (slides.length < 2) return;
  next.after(indicators);

  let index = 0, timer, inView = false, touch;
  const dots = slides.map((slide, i) => {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = 'reviews-dot';
    dot.setAttribute('aria-label', (pavaEnglish ? 'Review ' : 'Відгук ') + (i+1));
    dot.addEventListener('click', () => show(i));
    indicators.append(dot);
    slide.setAttribute('aria-hidden', String(i !== 0));
    return dot;
  });

  function show(i) {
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
    const autoplay = inView && canAnimate() && !document.hidden && !touch &&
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
  show(0);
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

// =====================================================
// HIDE HERO-SCROLL WHEN PAST HERO
// =====================================================
{
  const scrollBtn = document.querySelector('.hero-scroll');
  if (scrollBtn) {
    const onScroll = () => {
      scrollBtn.classList.toggle('hidden', window.scrollY > 80);
    };
    window.addEventListener('scroll', onScroll, { passive: true });

    scrollBtn.addEventListener('click', (e) => {
      e.preventDefault();
      const target = document.querySelector('#about');
      if (target) target.scrollIntoView({ behavior: canAnimate() ? 'smooth' : 'instant' });
    });
  }
}
