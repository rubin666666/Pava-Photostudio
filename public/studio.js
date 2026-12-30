(() => {
  const hero = document.querySelector('.hero');
  const film = hero.querySelector('.hero-film');
  const pause = hero.querySelector('.film-toggle');
  const controls = hero.querySelector('.film-controls');
  const word = hero.querySelector('#typed-word');
  const words = pavaEnglish ? ['freedom','magic','emotion','story'] : ['свобода','магія','емоція','історія'];
  const sequences = {
    dark: ['', '8421', '9680', '8423', 'classic', '1305'],
    light: ['', '4037', '4029', '0884']
  };
  const mobile = matchMedia('(max-width:760px)');
  const sequence = () => sequences[document.documentElement.dataset.theme] || sequences.dark;
  const createSteps = () => sequence().map((_, i, frames) => {
    const button = makeButton('', () => selectFrame(i));
    button.className = 'film-step';
    button.setAttribute('aria-label', pavaEnglish
      ? `Show photo ${i+1} of ${frames.length}` : `Показати фото ${i+1} з ${frames.length}`);
    pause.before(button);
    return button;
  });
  let steps = createSteps();
  const alternate = film.cloneNode(false);
  film.after(alternate);
  const glow = document.createElement('span');
  glow.className = 'film-glow';
  hero.querySelector('.grain').append(glow);

  let visible = null, frame = 0, wordIndex = 0;
  let photoTimer, wordTimer, revision = 0;
  let inView = false, paused = false;
  const playing = () => canAnimate() && !paused && inView && !document.hidden;

  function markFrame(index) {
    frame = index;
    hero.dataset.frame = sequence()[frame] || 'cover';
    steps.forEach((step, i) => step.setAttribute('aria-current',String(i === index)));
  }

  function rotateWord() {
    wordIndex = (wordIndex + 1) % words.length;
    word.textContent = words[wordIndex];
    word.animate([
      {opacity:0, translate:'0 .22em'},
      {opacity:1, translate:'none', offset:.14},
      {opacity:1, translate:'none', offset:.92},
      {opacity:0, translate:'0 -.13em'}
    ], {duration:3500,easing:'linear'});
  }

  // Fade a complete new print over the previous one. Fading both away together
  // would briefly expose the cover portrait in the middle of every transition.
  function crossfade(image, id, manual) {
    const previous = visible;
    // A quick second choice must not leave a third portrait behind the new one.
    for (const layer of [film,alternate,glow]) {
      layer.getAnimations().forEach(animation => animation.cancel());
      if (layer !== glow && layer !== previous) {
        layer.classList.remove('show-frame');
        layer.replaceChildren();
      }
    }
    visible = image ? (previous === film ? alternate : film) : null;
    if (previous) previous.style.zIndex = '0';
    if (visible) {
      visible.dataset.portrait = id;
      visible.replaceChildren(image);
      visible.style.zIndex = '1';
      visible.classList.add('show-frame');
    }
    const timing = {duration:manual ? 500 : 1800,easing:'ease-in-out'};
    const fade = (visible || previous).animate({opacity: visible ? [0,1] : [1,0]}, timing);
    fade.onfinish = () => {
      if (previous && previous !== visible) {
        previous.classList.remove('show-frame');
        previous.replaceChildren();
      }
    };
    glow.animate({opacity:[0,1,0]}, timing);
  }

  function queueNext(index=frame, delay=8500) {
    clearTimeout(photoTimer);
    if (playing()) photoTimer = setTimeout(() => selectFrame((index + 1) % steps.length,false),delay);
  }

  async function selectFrame(index, manual=true) {
    const current = ++revision;
    clearTimeout(photoTimer);
    if (index === frame) return queueNext();
    const id = sequence()[index];
    let image = null;
    if (id) {
      image = new Image();
      image.fetchPriority = manual ? 'auto' : 'low';
      image.alt = '';
      if (id === 'classic') {
        image.src = mobile.matches ? '/images/main/hero-mobile.webp' : '/images/main/hero-wide.webp';
      } else if (sequence() === sequences.dark) {
        const size = mobile.matches && id === '9680' ? '-mobile' : '';
        image.src = '/images/main/IMG_' + id + size + '.webp';
      } else {
        image.src = (mobile.matches && !document.documentElement.hasAttribute('data-preview') ? '/photo/960/' : '/images/main/') + 'IMG_' + id + '.webp';
      }
      try { await image.decode(); }
      catch {
        if (current === revision) {
          if (manual) notifyUser(pavaEnglish?'Could not load this photo':'Не вдалося завантажити фото',true);
          queueNext(index,manual?8500:2000);
        }
        return;
      }
    }
    if (current !== revision) return;
    crossfade(image,id,manual);
    markFrame(index);
    queueNext();
  }

  function syncMotion() {
    revision++;
    clearTimeout(photoTimer);
    clearInterval(wordTimer);
    word.getAnimations().forEach(animation => animation.cancel());
    const active = playing();
    hero.classList.toggle('paused', !active);
    controls.hidden = !canAnimate();
    if (active) {
      queueNext();
      wordTimer = setInterval(rotateWord, 3500);
    }
  }

  function restart() {
    if(steps.length !== sequence().length){
      steps.forEach(step=>step.remove());
      steps=createSteps();
    }
    markFrame(0);
    visible = null;
    for (const layer of [film,alternate]) {
      layer.getAnimations().forEach(animation => animation.cancel());
      layer.classList.remove('show-frame');
      layer.replaceChildren();
    }
    glow.getAnimations().forEach(animation => animation.cancel());
    syncMotion();
  }

  word.textContent = words[0];
  markFrame(0);
  controls.hidden = !canAnimate();
  pause.onclick = () => {
    paused = !paused;
    for (const el of [film, alternate, glow]) {
      for (const animation of el.getAnimations()) {
        if (paused) animation.pause();
        else animation.play();
      }
    }
    setIcon(pause, paused ? 'play' : 'pause');
    pause.setAttribute('aria-label', paused
      ? (pavaEnglish ? 'Resume photos and text' : 'Відновити зміну фото й тексту')
      : (pavaEnglish ? 'Pause photos and text' : 'Призупинити зміну фото й тексту'));
    syncMotion();
  };
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    syncMotion();
  }).observe(hero);
  document.addEventListener('visibilitychange',syncMotion);
  new MutationObserver(restart).observe(document.documentElement,{attributeFilter:['data-theme']});
  motionPreference.addEventListener('change',restart);
  mobile.addEventListener('change',restart);
})();
if(!document.documentElement.hasAttribute('data-preview') && window.self===window.top && navigator.doNotTrack!=='1')fetch('/api/view',{method:'POST',credentials:'omit',referrerPolicy:'no-referrer'}).catch(()=>{});
function addStudioMedia({media:items,order}){
  for(const item of items){
    const media=document.createElement(item.kind==='tour'?'video':'img');
    if(item.kind==='tour'){
      media.controls=true;media.preload='none';media.playsInline=true;
    }else{
      media.loading='lazy';media.decoding='async';media.alt=item.caption;
    }
    if(item.kind==='gallery'){
      media.sizes=galleryHost.querySelector('source[sizes]')?.sizes||'auto, 100vw';
      media.srcset=(lightEffects?[320]:[320,640,960])
        .map(w=>'/photo/'+w+'/'+item.file+' '+w+'w').join(',');
    }
    media.src='/media/'+item.file;
    if(item.kind==='gallery'){
      const tile=document.createElement('div');
      tile.className='tile photo-tile tile-hidden';
      tile.dataset.tone=item.tone;tile.dataset.genre=item.genre;
      const picture=document.createElement('picture');
      picture.append(media);tile.append(picture);
      bindTile(tile);allTiles.push(tile);galleryHost.append(tile);
    }else{
      const figure=document.createElement('figure'),caption=document.createElement('figcaption');
      caption.textContent=item.caption;
      figure.append(media,caption);el(item.kind).append(figure);
    }
  }
  if(order?.length){
    const ranks=new Map(order.map((file,i)=>[file,i]));
    allTiles.sort((a,b)=>(ranks.get(photoId(a))??Infinity)-(ranks.get(photoId(b))??Infinity));
    galleryHost.append(...allTiles);
  }
  if((order?.length||items.length)&&!lightbox.classList.contains('is-open')){
    filterGallery(less.style.display==='inline-flex',null);
    sharedPhoto();
  }
}
(() => {
  const track=document.querySelector('[data-reviews-track]');
  const defaults=[...track.children];
  const status=el('studio-status');
  const retry=status.querySelector('button');
  const discounts=document.querySelector('.discount-block');
  let refreshReviews,previousReviews=null,mediaReady=false,attempt=0,timer;
  function updateReviews(reviews){
    const signature=reviews && JSON.stringify(reviews);
    if(signature===previousReviews)return;
    const slides=reviews===null?defaults:reviews.map(review=>{
      const slide=defaults[0].cloneNode(true);
      slide.querySelector('strong').textContent=review.name;
      slide.querySelector('p').textContent=review.text;
      return slide;
    });
    track.replaceChildren(...slides);
    el('reviews').hidden=!slides.length;
    document.querySelector('#more-window a[href="#reviews"]').hidden=!slides.length;
    previousReviews=signature;
    refreshReviews?.();
  }
  async function loadStudio(){
    const request=++attempt;
    clearTimeout(timer);
    retry.disabled=true;
    retry.setAttribute('aria-busy','true');
    try{
      const data=await readStudioJSON('/api/studio');
      if(request!==attempt)return;
      if(!Array.isArray(data.discounts)||data.discounts.length!==3||!data.discounts.every(Number.isInteger)
          ||!Array.isArray(data.media)||!(data.reviews===null||Array.isArray(data.reviews)))throw Error('Incomplete studio settings');
      updateReviews(data.reviews);
      el('announcement').textContent=data.announcement||'';
      el('announcement').hidden=!data.announcement;
      document.querySelectorAll('.discount-item').forEach((item,i)=>item.firstChild.nodeValue='−'+data.discounts[i]+'%');
      discounts.hidden=false;
      // A reconnect should not duplicate the owner's files or reset an open viewer.
      if(!mediaReady){
        addStudioMedia(data);
        mediaReady=true;
      }
      status.hidden=true;
    }catch{
      if(request!==attempt)return;
      discounts.hidden=el('announcement').hidden=true;
      status.hidden=false;
      status.querySelector('span').textContent=pavaEnglish
        ?'Studio updates are unavailable. Please confirm discounts in Telegram.'
        :'Не вдалося оновити дані студії. Уточніть знижки в Telegram.';
      if(navigator.onLine!==false && !document.hidden)timer=setTimeout(loadStudio,60000);
    }finally{
      if(request===attempt){
        retry.disabled=false;
        retry.removeAttribute('aria-busy');
        refreshReviews??=initReviews();
      }
    }
  }
  if(document.documentElement.hasAttribute('data-preview'))return initReviews();
  retry.onclick=loadStudio;
  window.addEventListener('online',loadStudio);
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden && !status.hidden && navigator.onLine!==false)loadStudio();
  });
  loadStudio();
})();
