(() => {
  const hero = document.querySelector('.hero');
  const film = hero.querySelector('.hero-film');
  const pause = hero.querySelector('.film-toggle');
  const word = hero.querySelector('#typed-word');
  const words = pavaEnglish ? ['freedom','magic','emotion','story'] : ['свобода','магія','емоція','історія'];
  const sequences = {
    dark: ['', '4463', '1184', '1305'],
    light: ['', '4037', '4029', '0884']
  };
  const mobile = matchMedia('(max-width:760px)');
  const alternate = film.cloneNode(false);
  film.after(alternate);
  const glow = document.createElement('span');
  glow.className = 'film-glow';
  hero.querySelector('.grain').append(glow);

  let visible = null, frame = 0, wordIndex = 0;
  let photoTimer, wordTimer, revision = 0;
  let inView = false, paused = false;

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
  function crossfade(image, id) {
    const previous = visible;
    visible = image ? (previous === film ? alternate : film) : null;
    if (previous) previous.style.zIndex = '0';
    if (visible) {
      visible.dataset.portrait = id;
      visible.replaceChildren(image);
      visible.style.zIndex = '1';
      visible.classList.add('show-frame');
    }
    const timing = {duration:1800,easing:'ease-in-out'};
    const fade = (visible || previous).animate({opacity: visible ? [0,1] : [1,0]}, timing);
    fade.onfinish = () => {
      if (previous && previous !== visible) {
        previous.classList.remove('show-frame');
        previous.replaceChildren();
      }
    };
    glow.animate({opacity:[0,1,0]}, timing);
  }

  async function advance() {
    const current = revision;
    const frames = sequences[document.documentElement.dataset.theme] || sequences.dark;
    frame = (frame + 1) % frames.length;
    const id = frames[frame];
    let image = null;
    if (id) {
      image = new Image();
      image.fetchPriority = 'low';
      image.alt = '';
      image.src = (mobile.matches ? '/photo/960/' : '/images/main/') + 'IMG_' + id + '.webp';
      try { await image.decode(); }
      catch {
        if (current === revision) photoTimer = setTimeout(advance, 2000);
        return;
      }
    }
    if (current !== revision) return;
    if (image || visible) crossfade(image, id);
    photoTimer = setTimeout(advance, 8500);
  }

  function syncMotion() {
    revision++;
    clearTimeout(photoTimer);
    clearInterval(wordTimer);
    word.getAnimations().forEach(animation => animation.cancel());
    const active = canAnimate() && !paused && inView && !document.hidden;
    hero.classList.toggle('paused', !active);
    pause.hidden = !canAnimate();
    if (active) {
      photoTimer = setTimeout(advance, 8500);
      wordTimer = setInterval(rotateWord, 3500);
    }
  }

  function restart() {
    frame = 0;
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
  pause.hidden = !canAnimate();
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
if(window.self===window.top)fetch('/api/view',{method:'POST'}).catch(()=>{});
async function loadStudio(){
  const response=await fetch('/api/studio',{signal:AbortSignal.timeout(8000)});
  const data=await response.json();
  if(data.announcement){
    el('announcement').textContent=data.announcement;
    el('announcement').hidden=false;
  }
  document.querySelectorAll('.discount-item').forEach((item,i)=>item.firstChild.nodeValue='−'+data.discounts[i]+'%');
  if(data.reviews){
    const track=document.querySelector('[data-reviews-track]');
    const template=track.firstElementChild.cloneNode(true);
    track.replaceChildren(...data.reviews.map(review=>{
      const slide=template.cloneNode(true);
      slide.querySelector('strong').textContent=review.name;
      slide.querySelector('p').textContent=review.text;
      return slide;
    }));
    el('reviews').hidden=!data.reviews.length;
    document.querySelector('#more-window a[href="#reviews"]').hidden=!data.reviews.length;
  }
  for(const item of data.media){
    const media=document.createElement(item.kind==='tour'?'video':'img');
    if(item.kind==='gallery'){
      media.sizes=galleryHost.querySelector('source[sizes]')?.sizes||'auto, 100vw';
      media.srcset=(lightEffects?[320]:[320,640,960])
        .map(w=>'/photo/'+w+'/'+item.file+' '+w+'w').join(',');
    }
    media.src='/media/'+item.file;
    if(item.kind==='tour'){
      media.controls=true;media.preload='none';media.playsInline=true;
    }else{
      media.loading='lazy';media.alt=item.caption;
    }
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
  if(data.order?.length){
    const ranks=new Map(data.order.map((file,i)=>[file,i]));
    allTiles.sort((a,b)=>(ranks.get(photoId(a))??Infinity)-(ranks.get(photoId(b))??Infinity));
    galleryHost.append(...allTiles);
  }
  if((data.order?.length||data.media.length)&&!lightbox.classList.contains('is-open')){
    filterGallery(less.style.display==='inline-flex');
    sharedPhoto();
  }
}
loadStudio().catch(()=>console.warn((pavaEnglish?'Using default studio content':'Використано базовий вміст студії'))).finally(initReviews);
