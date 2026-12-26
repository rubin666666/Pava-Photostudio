/* ── Burger menu ───────────────────────────────────────────── */
(function () {
  const nav    = document.querySelector('.top-nav');
  const burger = document.querySelector('.nav-burger');
  const links  = document.querySelector('.nav-links');
  if (!nav || !burger || !links) return;

  function openMenu() {
    nav.classList.add('nav-open');
    if(!matchMedia('(prefers-reduced-motion:reduce)').matches){
      [...links.children].forEach((link,i)=>link.animate([
        {opacity:0,translate:'0 10px'},{opacity:1,translate:'none'}
      ],{duration:240,delay:i*38,easing:'ease-out',fill:'backwards'}));
    }
    burger.setAttribute('aria-expanded', 'true');
    burger.setAttribute('aria-label', (pavaEnglish?'Close menu':'Закрити меню'));
  }
  function closeMenu() {
    nav.classList.remove('nav-open');
    burger.setAttribute('aria-expanded', 'false');
    burger.setAttribute('aria-label', (pavaEnglish?'Open menu':'Відкрити меню'));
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

  // Close on Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && nav.classList.contains('nav-open')) {
      closeMenu();
      burger.focus();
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
  const hero = document.querySelector('.hero');

  if (trackedLinks.length) {
    let scrollFrame = 0;
    const updateActiveNavigation = () => {
      scrollFrame = 0;
      const atPageBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      const current = atPageBottom
        ? trackedLinks.find((item) => item.section.id === 'footer-contacts')
        : [...trackedLinks].reverse().find((item) => item.section.getBoundingClientRect().top <= 220);
      const atHome = !current && hero?.getBoundingClientRect().bottom > 120;

      navLinks.forEach((link) => {
        link.removeAttribute('aria-current');
        if (current?.link === link) link.setAttribute('aria-current', 'location');
        else if (atHome && link.getAttribute('href') === './') link.setAttribute('aria-current', 'page');
      });
    };
    const scheduleNavigationUpdate = () => {
      if (!scrollFrame) scrollFrame = window.requestAnimationFrame(updateActiveNavigation);
    };

    window.addEventListener('scroll', scheduleNavigationUpdate, { passive: true });
    window.addEventListener('resize', scheduleNavigationUpdate);
    updateActiveNavigation();
  }
}

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const revealTargets = Array.from(document.querySelectorAll('.main-page > section, .gallery .tile, .intro-photo, .bg-item'));

if (!prefersReducedMotion && revealTargets.length) {
  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          const element=entry.target;
          const photo=element.querySelector('picture img,img');
          if(!element.matches('section')&&photo){
            const develop=()=>photo.animate([{opacity:.25,filter:'grayscale(1) brightness(1.18)'},{opacity:1,filter:'none'}],{duration:620,easing:'ease-out'});
            if(photo.complete)develop();else photo.addEventListener('load',develop,{once:true});
          }else element.animate([{opacity:.35,translate:'0 10px'},{opacity:1,translate:'none'}],380);
          revealObserver.unobserve(entry.target);
        }
      });
    },
    { threshold: 0 }
  );

  revealTargets.forEach((element) => revealObserver.observe(element));
  const brand=document.querySelector('.hero-brand');
  try{
    if(!sessionStorage.getItem('pava-intro')&&!navigator.connection?.saveData){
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

const reviewsCarousel = document.querySelector('[data-reviews-carousel]');

function initReviews() {
  if (!reviewsCarousel) return;
  const reviewsTrack = reviewsCarousel.querySelector('[data-reviews-track]');
  const prevButton = reviewsCarousel.querySelector('[data-reviews-prev]');
  const nextButton = reviewsCarousel.querySelector('[data-reviews-next]');
  const dotsHost = document.querySelector('[data-reviews-dots]');
  const slides = reviewsTrack ? Array.from(reviewsTrack.querySelectorAll('.review-card')) : [];
  for (const button of [prevButton,nextButton]) button.hidden=slides.length<2;
  let start;
  reviewsTrack.addEventListener('touchstart',e=>{start=e.touches[0];},{passive:true});
  reviewsTrack.addEventListener('touchend',e=>{
    if(!start)return;
    const dx=e.changedTouches[0].clientX-start.clientX;
    if(Math.abs(dx)>45 && Math.abs(dx)>Math.abs(e.changedTouches[0].clientY-start.clientY))
      (dx<0?nextButton:prevButton).click();
  });

  if (reviewsTrack && slides.length > 1 && dotsHost) {
    let currentIndex = 0;
    let autoplayId = null;

    const dots = slides.map((_, index) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'reviews-dot';
      dot.setAttribute('aria-label', `${pavaEnglish?"Review":"Відгук"} ${index + 1}`);
      dot.addEventListener('click', () => {
        currentIndex = index;
        renderSlide();
        restartAutoplay();
      });
      dotsHost.appendChild(dot);
      return dot;
    });

    const renderSlide = () => {
      reviewsTrack.style.transform = `translateX(-${currentIndex * 100}%)`;
      dots.forEach((dot, index) => {
        dot.classList.toggle('is-active', index === currentIndex);
        dot.setAttribute('aria-current', String(index === currentIndex));
        slides[index].setAttribute('aria-hidden', String(index !== currentIndex));
      });
    };

    const nextSlide = () => {
      currentIndex = (currentIndex + 1) % slides.length;
      renderSlide();
    };

    const previousSlide = () => {
      currentIndex = (currentIndex - 1 + slides.length) % slides.length;
      renderSlide();
    };

    const stopAutoplay = () => {
      if (!autoplayId) return;
      clearInterval(autoplayId);
      autoplayId = null;
    };

    const startAutoplay = () => {
      if (prefersReducedMotion || autoplayId || reviewsCarousel.matches(':hover, :focus-within') || dotsHost.matches(':focus-within')) return;
      autoplayId = window.setInterval(nextSlide, 4200);
    };

    const restartAutoplay = () => {
      stopAutoplay();
      startAutoplay();
    };

    if (prevButton) {
      prevButton.addEventListener('click', () => {
        previousSlide();
        restartAutoplay();
      });
    }

    if (nextButton) {
      nextButton.addEventListener('click', () => {
        nextSlide();
        restartAutoplay();
      });
    }

    reviewsCarousel.addEventListener('mouseenter', stopAutoplay);
    reviewsCarousel.addEventListener('mouseleave', startAutoplay);
    reviewsCarousel.addEventListener('focusin', stopAutoplay);
    reviewsCarousel.addEventListener('focusout', () => requestAnimationFrame(startAutoplay));
    dotsHost.addEventListener('focusin', stopAutoplay);
    dotsHost.addEventListener('focusout', () => requestAnimationFrame(startAutoplay));

    renderSlide();
    startAutoplay();
  }
}
// Animated stat counters
{
  const statNums = Array.from(document.querySelectorAll('.stat-num[data-target]'));
  if (statNums.length && !prefersReducedMotion) {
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
// STICKY BOOK BUTTON
// =====================================================
{
  const stickyBtn = document.getElementById('sticky-book');
  const heroEl = document.querySelector('.hero');
  if (stickyBtn && heroEl) {
    const obs = new IntersectionObserver(
      ([entry]) => stickyBtn.classList.toggle('visible', !entry.isIntersecting),
      { threshold: 0 }
    );
    obs.observe(heroEl);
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
      if (target) target.scrollIntoView({ behavior: prefersReducedMotion ? 'instant' : 'smooth' });
    });
  }
}

// =====================================================
// TYPED / ROTATING TEXT
// =====================================================
{
  const typedEl = document.getElementById('typed-word');
  const typedMobileEl = document.getElementById('typed-word-mobile');
  const typedElements = [typedEl, typedMobileEl].filter(Boolean);
  const setTypedText = (text) => {
    typedElements.forEach((element) => {
      element.textContent = text;
    });
  };

  if (typedElements.length) {
    setTypedText((pavaEnglish?'freedom':'свобода'));
  }

  if (typedElements.length && !prefersReducedMotion) {
    const words = pavaEnglish ? ['freedom','magic','emotion','story'] : ['\u0441\u0432\u043e\u0431\u043e\u0434\u0430', '\u043c\u0430\u0433\u0456\u044f', '\u0435\u043c\u043e\u0446\u0456\u044f', '\u0456\u0441\u0442\u043e\u0440\u0456\u044f'];
    let wordIndex = 0;
    let charIndex = words[wordIndex].length;
    let isDeleting = false;

    const tick = () => {
      const current = words[wordIndex];
      let delay = isDeleting ? 55 : 95;

      if (!isDeleting && charIndex < current.length) {
        setTypedText(current.slice(0, charIndex + 1));
        charIndex++;
      } else if (!isDeleting) {
        delay = 1800;
        isDeleting = true;
      } else if (charIndex > 0) {
        setTypedText(current.slice(0, charIndex - 1));
        charIndex--;
      } else {
        isDeleting = false;
        wordIndex = (wordIndex + 1) % words.length;
        delay = 320;
      }
      setTimeout(tick, delay);
    };

    setTimeout(tick, 1800);
  }
}
