const galleryHost=document.querySelector('#studio-gallery');
const iconPaths={
  heart:'M12 21 3.8 13C-2 7 6 0 12 6 18 0 26 7 20.2 13Z',
  close:'M6 6 18 18M6 18 18 6', next:'M9 5 16 12 9 19',prev:'M15 5 8 12 15 19',
  expand:'M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15',
  grid:'M3 3H21V21H3ZM12 3V21M3 12H21',
  film:'M2 4H22V20H2ZM2 8H22M2 16H22M7 4V8M17 4V8M7 16V20M17 16V20',
  play:'M7 4 20 12 7 20Z',pause:'M9 5V19M15 5V19',up:'M5 11 12 4 19 11M12 4V20'
};
function setIcon(button,name){
  button.innerHTML='<svg class="line-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="'+iconPaths[name]+'"/></svg>';
}
for(const [selector,name] of Object.entries({
  'header [data-dismiss],.booking-modal-close':'close',
  '[data-reviews-prev]':'prev','[data-reviews-next]':'next',
  '#to-top':'up','[data-panel="layouts"]':'grid','.film-toggle':'pause'
}))document.querySelectorAll(selector).forEach(button=>setIcon(button,name));
// Focal height stays with the original photograph across reordering and filters.
const focusY={
  '4103':19,'0243':49,'0485':12,'1298':4,'9583':22,'1488':60,
  '4106':28,'4463':24,'4699':46,'5950':32,'5978':18,'6118':37,
  '8400':39,'8588':47,'8592':42,'8593':70,'9506':14,'9863':25,
  '1485':17,'1546':16,'3512':12,'3514':27,'4028':54,'4029':40,
  '4037':12,'4041':36,'9836':28,'0486':20,'0565':55,'0884':26,
  '9894':12,'1184':32,'1302':14,'1305':39,'9984':13,'4323-2':15
};
function framePhoto(img){
  const id=img.getAttribute('src').split('IMG_')[1]?.split('.')[0];
  img.style.setProperty('--gallery-focus-y',(focusY[id]??30)+'%');
}
const allTiles=[...galleryHost.children];
let galleryTiles=allTiles.slice();
const toneFilter=document.querySelector('#tone');
const genreFilter=document.querySelector('#genre');
const more=document.querySelector('#load-more-gallery');
const less=document.querySelector('#collapse-gallery');
const filters=toneFilter.parentElement;
const chips=[];
let favorites=new Set();
try{favorites=new Set(JSON.parse(localStorage.getItem('pava-favorites')||'[]'));}catch{}
let onlySaved=false, strip=false, monochrome=false, curated=false;
const preferenceKey='pava-gallery-filters';
function rememberFilters(){
  try{
    localStorage.setItem(preferenceKey,JSON.stringify({
      tone:toneFilter.value,genre:genreFilter.value,monochrome,curated,onlySaved
    }));
  }catch{}
}
function restoreFilters(){
  try{
    const saved=JSON.parse(localStorage.getItem(preferenceKey));
    if(!saved)return;
    for(const [field,value] of [[toneFilter,saved.tone],[genreFilter,saved.genre]]){
      if([...field.options].some(option=>option.value===value))field.value=value;
    }
    monochrome=saved.monochrome===true;
    curated=saved.curated===true;
    onlySaved=saved.onlySaved===true&&favorites.size>0;
  }catch{}
}
function applyFilters(){
  if(!collection)rememberFilters();
  filterGallery();
}
const bwFiles=new Set('0565 0243 0884 1546 4028 4029 4323-2 5950 9506 9863 9836 9894'.split(' ').map(id=>'IMG_'+id+'.webp'));
const picks=new Set('4103 0243 0485 1298 5978 3514 9506 1184 9836'.split(' ').map(id=>'IMG_'+id+'.webp'));
for(const field of [toneFilter,genreFilter]){
  const group=document.createElement('div');
  group.className='chip-row';
  group.setAttribute('role','group');
  group.setAttribute('aria-label',field.getAttribute('aria-label'));
  for(const option of field.options){
    const chip=makeButton(option.text,()=>{field.value=option.value;applyFilters();});
    if(field===toneFilter)chip.dataset.color=option.value;
    chips.push({chip,field,option});
    group.append(chip);
  }
  field.hidden=true;
  field.after(group);
}
const savedFilter=makeButton((pavaEnglish?'♡ Favourites':'♡ Обране'),()=>{onlySaved=!onlySaved;applyFilters();});
const monoFilter=makeButton((pavaEnglish?'Black and white':'Чорно-білі'),()=>{monochrome=!monochrome;applyFilters();});
const picksFilter=makeButton((pavaEnglish?'PAVA picks':'Вибір PAVA'),()=>{curated=!curated;applyFilters();});
const layouts=document.createElement('div');
layouts.className='chip-row layouts';
const modes=['journal','masonry','grid','filmstrip'];
function changeLayout(index){
  strip=index===3;
  if(!strip)previousLayout=index;
  const sizes=strip?'min(76vw, 375px)':'(max-width:900px) 49vw, (min-width:2100px) 500px, min(33vw, 385px)';
  galleryHost.querySelectorAll('source[sizes], img[sizes]').forEach(img=>img.sizes='auto, '+sizes);
  modes.forEach((mode,i)=>{
    galleryHost.classList.toggle(mode,i===index);
    layouts.children[i].setAttribute('aria-pressed',String(i===index));
  });
}
[(pavaEnglish?'Journal':'Журнал'),(pavaEnglish?'Masonry':'Мозаїка'),(pavaEnglish?'Grid':'Сітка'),(pavaEnglish?'Filmstrip':'Фотоплівка')].forEach((label,i)=>{
  layouts.append(makeButton(label,()=>{changeLayout(i);filterGallery();}));
});
let preferredMode=0,lastPhoto,previousLayout=0;
const stripToggle=makeButton('',()=>layouts.children[strip?previousLayout:3].click());
stripToggle.className='strip-toggle';
stripToggle.setAttribute('aria-label',(pavaEnglish?'Horizontal filmstrip':'Горизонтальна стрічка фото'));
setIcon(stripToggle,'film');
document.querySelector('.gallery-bar').append(stripToggle);
try{
  const stored=modes.indexOf(localStorage.getItem('pava-layout'));
  if(stored>=0)preferredMode=stored;
  lastPhoto=localStorage.getItem('pava-last');
}catch{}
changeLayout(preferredMode);
stripToggle.setAttribute('aria-pressed',String(strip));
layouts.addEventListener('click',()=>{
  stripToggle.setAttribute('aria-pressed',String(strip));
  try{localStorage.setItem('pava-layout',modes[Array.from(layouts.children).findIndex(b=>b.getAttribute('aria-pressed')==='true')]);}catch{}
});
let dragStart,dragged=false;
galleryHost.addEventListener('pointerdown',e=>{
  dragged=false;
  if(strip&&e.pointerType==='mouse'&&e.button===0)dragStart={x:e.clientX,left:galleryHost.scrollLeft};
});
galleryHost.addEventListener('dragstart',e=>{if(strip)e.preventDefault();});
galleryHost.addEventListener('pointermove',e=>{
  if(!dragStart||!e.buttons)return;
  const delta=e.clientX-dragStart.x;
  if(!dragged&&Math.abs(delta)<6)return;
  galleryHost.setPointerCapture(e.pointerId);
  galleryHost.classList.add('dragging');
  dragged=true;
  galleryHost.scrollLeft=dragStart.left-delta;
});
for(const name of ['pointerup','pointercancel','blur'])window.addEventListener(name,()=>{
  dragStart=null;
  galleryHost.classList.remove('dragging');
});
galleryHost.addEventListener('click',e=>{if(dragged&&e.detail)e.stopImmediatePropagation();},true);
const filterTools=document.createElement('div');
filterTools.className='chip-row';
filterTools.append(savedFilter,monoFilter,picksFilter,document.querySelector('#matches'));
let collection=null;
const selection=makeButton((pavaEnglish?'Shared collection':'Добірка за посиланням'),()=>{clearExtras();filterGallery();});
const shareSet=makeButton((pavaEnglish?'Share favourites':'Поділитися обраним'),()=>{
  const files=allTiles.map(photoId).filter(id=>favorites.has(id));
  if(files.length)shareLink(shareSet,location.origin+location.pathname+'#set='+files.join(','));
});
const resume=makeButton((pavaEnglish?'Last photo':'Останній кадр'),()=>{
  const tile=allTiles.find(t=>photoId(t)===lastPhoto);
  if(!tile)return;
  if(!galleryTiles.includes(tile)){clearExtras();toneFilter.value=genreFilter.value='';filterGallery();}
  openLightbox(tile);
});
resume.addEventListener('click',()=>document.querySelector('#filters-window').close(),true);
filterTools.append(selection,shareSet,resume);
filters.append(filterTools);
document.querySelector('#filter-controls').append(filters);
document.querySelector('#layout-controls').append(layouts);
document.querySelector('.gallery-bar').insertBefore(savedFilter,document.querySelector('[data-panel="layouts"]'));
savedFilter.setAttribute('aria-label',(pavaEnglish?'♡ Favourites':'♡ Обране'));
setIcon(savedFilter,'heart');
savedFilter.title=(pavaEnglish?'Favourites':'Обране');
layouts.addEventListener('click',e=>{
  if(e.target.closest('button')&&layouts.closest('dialog').open)layouts.closest('dialog').close();
});
const palette=['white','black','red','brown'];
const groups=['solo','pair','family','pets','group'];
const tones='012321010122221201303300000200023300';
allTiles.forEach((tile,i)=>{
  tile.dataset.tone=palette[tones[i]];
  tile.dataset.genre=groups[({3:1,7:1,12:1,17:3,20:4,21:1,22:2,27:1,28:1,29:1})[i+1]||0];
});

const lightbox = document.createElement('div');
lightbox.className = 'gallery-lightbox';
lightbox.setAttribute('aria-hidden', 'true');
lightbox.innerHTML = `
  <div class="gallery-lightbox-dialog" role="dialog" aria-modal="true" aria-label="${pavaEnglish?'Photo viewer':'Перегляд фото'}">
    <button class="gallery-lightbox-close" type="button" aria-label="${pavaEnglish?'Close':'Закрити'}">×</button>
    <button class="gallery-lightbox-prev" type="button" aria-label="${pavaEnglish?'Previous photo':'Попереднє фото'}">&#8249;</button>
    <button class="gallery-lightbox-next" type="button" aria-label="${pavaEnglish?'Next photo':'Наступне фото'}">&#8250;</button>
    <div class="gallery-lightbox-preview" id="gallery-lightbox-preview">
      <img class="gallery-lightbox-image" id="gallery-lightbox-image" alt="" />
    </div>
    <div class="gallery-lightbox-count" id="gallery-lightbox-count" aria-live="polite"></div>
  </div>
`;
lightbox.inert=true;
for(const name of ['close','prev','next'])setIcon(lightbox.querySelector('.gallery-lightbox-'+name),name);
document.body.appendChild(lightbox);
const toolsBar=document.createElement('div');
toolsBar.className='viewer-tools';
toolsBar.innerHTML='<div id="thumbs"></div><div><button id="share-photo">'+(document.documentElement.lang==='en'?'Share':'Поділитися')+'</button><button id="book-photo">'+(document.documentElement.lang==='en'?'Book this look':'Хочу таку фотосесію')+'</button></div>';
lightbox.firstElementChild.append(toolsBar);
const thumbs=toolsBar.querySelector('#thumbs');
const photoId=tile=>tile.querySelector('img').getAttribute('src').split('/').pop();
function toggleFavorite(tile){
  const key=photoId(tile);
  const saved=favorites.has(key);
  if(saved)favorites.delete(key);else favorites.add(key);
  updateHeart(tile.querySelector('.tile-heart'),tile);
  try{
    localStorage.setItem('pava-favorites',JSON.stringify([...favorites]));
    notifyUser(saved?(pavaEnglish?'Removed from favourites':'Видалено з обраного'):(pavaEnglish?'Added to favourites':'Додано до обраного'));
  }catch{notifyUser((pavaEnglish?'Favourites will only last until you reload':'Обране збережено лише до оновлення сторінки'));}
}
const savePhoto=makeButton('♡',()=>{
  toggleFavorite(galleryTiles[currentIndex]);
  updateSaved();
});
savePhoto.className='save-photo';
lightbox.firstElementChild.append(savePhoto);
function updateHeart(button,tile){
  const saved=favorites.has(photoId(tile));
  setIcon(button,'heart');
  button.setAttribute('aria-pressed',String(saved));
  button.setAttribute('aria-label',(saved?(pavaEnglish?'Remove from favourites':'Вилучити з обраного'):(pavaEnglish?'Add to favourites':'Додати до обраного'))+
    (button===savePhoto?'':': '+tile.querySelector('img').alt));
}
function updateSaved(){updateHeart(savePhoto,galleryTiles[currentIndex]);}

const lightboxPreview = document.getElementById('gallery-lightbox-preview');
const lightboxImage = document.getElementById('gallery-lightbox-image');
const lightboxClose = lightbox.querySelector('.gallery-lightbox-close');
const lightboxPrev = lightbox.querySelector('.gallery-lightbox-prev');
const lightboxNext = lightbox.querySelector('.gallery-lightbox-next');
for(const [arrow,dir] of [[lightboxPrev,-1],[lightboxNext,1]]){
  const peek=new Image();
  peek.alt='';
  arrow.append(peek);
  arrow.onmouseenter=()=>{
    if(galleryTiles.length>1&&matchMedia('(hover:hover)').matches)
      peek.src='/thumb/'+photoId(galleryTiles[(currentIndex+dir+galleryTiles.length)%galleryTiles.length]);
  };
}
const lightboxCount = lightbox.querySelector('#gallery-lightbox-count');
const cleanView=makeButton('⛶',()=>{
  const clean=lightbox.classList.toggle('clean');
  cleanView.setAttribute('aria-pressed',String(clean));
  if(clean) lightbox.requestFullscreen?.().catch(()=>{});
  else exitViewerFullscreen();
});
function exitViewerFullscreen(){
  if(document.fullscreenElement===lightbox)document.exitFullscreen().catch(()=>{});
}
document.addEventListener('fullscreenchange',()=>{
  if(!document.fullscreenElement){
    lightbox.classList.remove('clean');
    cleanView.setAttribute('aria-pressed','false');
  }
});
cleanView.className='clean-view';
setIcon(cleanView,'expand');
cleanView.setAttribute('aria-label',(pavaEnglish?'Hide controls':'Перегляд без панелей'));
lightbox.firstElementChild.append(cleanView);
const photoMode=makeButton('⛶',()=>{
  openLightbox(galleryTiles[0]);
  lastFocusedTile=photoMode;
  cleanView.click();
});
photoMode.title=(pavaEnglish?'Photo mode':'Фоторежим');
setIcon(photoMode,'expand');
photoMode.setAttribute('aria-label',photoMode.title);
document.querySelector('.gallery-bar').append(photoMode);
let slideTimer, tapTimer, lastTap;
const playSlides=makeButton('▶',()=>setPlaying(!slideTimer));
playSlides.className='play-slides';
lightbox.firstElementChild.append(playSlides);
function setPlaying(playing){
  clearInterval(slideTimer);
  slideTimer=playing ? setInterval(()=>{
    if(lightboxImage.complete)navigateLightbox(1,true);
  },5000) : null;
  setIcon(playSlides,playing?'pause':'play');
  playSlides.setAttribute('aria-label',playing?(pavaEnglish?'Pause slideshow':'Призупинити слайд-шоу'):(pavaEnglish?'Start slideshow':'Запустити слайд-шоу'));
  playSlides.setAttribute('aria-pressed',String(playing));
}
setPlaying(false);
document.addEventListener('visibilitychange',()=>{if(document.hidden)setPlaying(false);});
const photoProgress=document.createElement('progress');
photoProgress.setAttribute('aria-label',(pavaEnglish?'Gallery progress':'Прогрес галереї'));
lightbox.firstElementChild.prepend(photoProgress);

let currentIndex = 0;
let lastFocusedTile = null;
let lightboxTransitionTimer = null;


const trapLightboxFocus = (event) => {
  if (event.key !== 'Tab' || !lightbox.classList.contains('is-open')) return;
  const focusable = Array.from(lightbox.querySelectorAll('button:not([disabled])'))
    .filter((item) => item.offsetParent !== null);
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];

  if (event.shiftKey && (document.activeElement === first || !lightbox.contains(document.activeElement))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (document.activeElement === last || !lightbox.contains(document.activeElement))) {
    event.preventDefault();
    first.focus();
  }
};

const closeLightbox = () => {
  setPlaying(false);
  clearTimeout(tapTimer);
  lastTap=null;
  exitViewerFullscreen();
  window.clearTimeout(lightboxTransitionTimer);
  lightbox.inert=true;
  thumbs.replaceChildren();
  lightboxImage.removeAttribute('src');
  lightbox.style.removeProperty('--current-photo');
  lightbox.classList.remove('is-open');
  lightbox.classList.remove('clean');
  cleanView.setAttribute('aria-pressed','false');
  document.body.classList.remove('no-scroll');
  lightbox.setAttribute('aria-hidden', 'true');
  const position=galleryHost.scrollLeft;
  filterGallery(less.style.display==='inline-flex');
  if(strip)galleryHost.scrollLeft=position;
  (lastFocusedTile?.offsetWidth ? lastFocusedTile.querySelector('.open-frame')||lastFocusedTile : savedFilter).focus({preventScroll:true});
  if(location.hash.startsWith('#photo=')){
    const url=new URL(location.href);
    url.searchParams.delete('photo');
    url.hash='gallery';
    history.replaceState(null,'',url);
  }
};

const renderLightboxTile = (tile) => {
  lastPhoto=photoId(tile);
  try{localStorage.setItem('pava-last',lastPhoto);}catch{}
  for(const arrow of [lightboxPrev,lightboxNext]){
    arrow.querySelector('img').removeAttribute('src');
    if(arrow.matches(':hover'))arrow.onmouseenter();
  }
  photoProgress.max=galleryTiles.length;
  photoProgress.value=currentIndex+1;
  resetZoom();
  [...thumbs.children].forEach((el,i)=>el.setAttribute('aria-pressed',String(i===currentIndex)));
  const active=thumbs.children[currentIndex];
  thumbs.scrollLeft=active.offsetLeft-thumbs.clientWidth/2+active.offsetWidth/2;
  const next=galleryTiles[(currentIndex+1)%galleryTiles.length];
  if(!navigator.connection?.saveData&&navigator.deviceMemory>2&&galleryTiles.length>1){
    const preload=new Image();
    preload.fetchPriority='low';
    preload.src=next.querySelector('img').src;
  }
  const tileVariantClass = Array.from(tile.classList).find((className) => /^tile-\d+$/.test(className));
  const isPhotoTile = tile.classList.contains('photo-tile');
  const tileImageElement = tile.querySelector('img');
  const tileImageUrl = tileImageElement?.src || '';
  lightboxPreview.className = 'gallery-lightbox-preview';
  lightboxPreview.style.backgroundImage = 'none';

  if (tileVariantClass && !isPhotoTile) {
    lightboxPreview.classList.add(tileVariantClass);
  }

  if (isPhotoTile && tileImageUrl && lightboxImage) {
    lightboxImage.src = tileImageUrl;
    lightbox.style.setProperty('--current-photo','url("'+tileImageElement.src+'")');
    updateSaved();
    lightboxImage.alt = tileImageElement?.alt || (pavaEnglish?'Gallery photo':'Фото галереї');
    lightboxImage.style.display = 'block';
    if (lightboxCount) lightboxCount.textContent = `${currentIndex + 1} / ${galleryTiles.length}`;
  } else if (lightboxImage) {
    lightboxImage.removeAttribute('src');
    lightboxImage.alt = '';
    lightboxImage.style.display = 'none';
    if (lightboxCount) lightboxCount.textContent = '';
  }

  lightboxPreview.style.backgroundImage = tileImageUrl
    ? `url("${tileImageUrl}")`
    : window.getComputedStyle(tile).backgroundImage;

  if (isPhotoTile) {
    lightboxPreview.style.backgroundImage = 'none';
  }
};

const openLightbox = (tile) => {
  const start=tile.getBoundingClientRect();
  playSlides.hidden=galleryTiles.length<2;
  lastFocusedTile = tile;
  lightbox.inert=false;
  thumbs.replaceChildren(...galleryTiles.map((entry,i)=>{
    const button=document.createElement('button');
    button.setAttribute('aria-label',(pavaEnglish?'Frame ':'Кадр ')+(i+1));
    const image=new Image();
    image.loading='lazy';
    image.decoding='async';
    image.src='/thumb/'+photoId(entry);
    button.append(image);
    button.onclick=()=>navigateLightbox(i-currentIndex);
    return button;
  }));
  currentIndex = galleryTiles.indexOf(tile);
  renderLightboxTile(tile);

  lightbox.classList.add('is-open');
  lightbox.setAttribute('aria-hidden', 'false');
  document.body.classList.add('no-scroll');
  lightboxClose.focus();
  if(start.width && start.top<innerHeight && start.bottom>0 && !navigator.connection?.saveData && !matchMedia('(prefers-reduced-motion:reduce)').matches){
    const end=lightboxPreview.getBoundingClientRect();
    const dx=start.left+start.width/2-end.left-end.width/2;
    const dy=start.top+start.height/2-end.top-end.height/2;
    const scale=Math.min(1,start.height/end.height);
    lightboxPreview.animate([{transform:'translate('+dx+'px,'+dy+'px) scale('+scale+')',opacity:.5,filter:'brightness(1)'},
      {filter:'brightness(1.16)',offset:.38},
      {transform:'none',opacity:1,filter:'brightness(1)'}],{duration:360,easing:'cubic-bezier(.2,.7,.24,1)'});
  }
};

const navigateLightbox = (dir,automatic=false) => {
  if(!automatic)setPlaying(false);
  const tiles = galleryTiles;
  currentIndex = (currentIndex + dir + tiles.length) % tiles.length;
  const nextTile = tiles[currentIndex];
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    renderLightboxTile(nextTile);
    return;
  }

  window.clearTimeout(lightboxTransitionTimer);
  lightboxPreview.classList.add('is-switching');

  lightboxTransitionTimer = window.setTimeout(() => {
    renderLightboxTile(nextTile);
    lightboxPreview.classList.add('is-switching');

    window.requestAnimationFrame(() => {
      lightboxPreview.classList.remove('is-switching');
    });
  }, 140);
};

lightboxPrev.addEventListener('click', (e) => { e.stopPropagation(); navigateLightbox(-1); });
lightboxNext.addEventListener('click', (e) => { e.stopPropagation(); navigateLightbox(1); });

let gesture, zoom=1, x=0, y=0;
function paintZoom(){ lightboxImage.style.transform='translate('+x+'px,'+y+'px) scale('+zoom+')'; }
function resetZoom(){zoom=1;x=y=0;paintZoom();}
const distance=t=>Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY);
lightboxPreview.addEventListener('touchstart',e=>{
  clearTimeout(tapTimer);
  setPlaying(false);
  const t=e.touches;
  gesture={x:t[0].clientX,y:t[0].clientY,ox:x,oy:y,scale:zoom,d:t.length===2?distance(t):0};
},{passive:true});
lightboxPreview.addEventListener('touchmove',e=>{
  if(!gesture)return;
  const t=e.touches;
  if(gesture.d && t.length===2) zoom=Math.min(4,Math.max(1,gesture.scale*distance(t)/gesture.d));
  if(zoom===1) return resetZoom();
  if(!gesture.d){
    const bound=(v,n)=>Math.min(n,Math.max(-n,v));
    x=bound(gesture.ox+t[0].clientX-gesture.x,lightboxImage.clientWidth*(zoom-1)/2);
    y=bound(gesture.oy+t[0].clientY-gesture.y,lightboxImage.clientHeight*(zoom-1)/2);
  }
  paintZoom();
},{passive:true});
lightboxPreview.addEventListener('touchcancel',()=>{gesture=lastTap=null;});
lightboxPreview.addEventListener('touchend',e=>{
  const g=gesture;gesture=null;
  if(e.cancelable)e.preventDefault();
  if(!g||g.d){lastTap=null;return;}
  const dx=e.changedTouches[0].clientX-g.x,dy=e.changedTouches[0].clientY-g.y;
  if(Math.hypot(dx,dy)<12){
    const now=performance.now();
    if(lastTap&&now-lastTap.time<310&&Math.hypot(g.x-lastTap.x,g.y-lastTap.y)<40){
      lastTap=null;
      toggleZoom(g.x,g.y);
    }else{
      lastTap={time:now,x:g.x,y:g.y};
      tapTimer=setTimeout(()=>{lastTap=null;singleTap(g.x);},310);
    }
    return;
  }
  lastTap=null;
  if(zoom>1)return;
  if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)) navigateLightbox(dx<0?1:-1);
  else if(dy>80) closeLightbox();
});
function toggleZoom(cx,cy){
  setPlaying(false);
  if(zoom>1)return resetZoom();
  const r=lightboxImage.getBoundingClientRect();
  zoom=2;
  x=Math.max(-r.width/2,Math.min(r.width/2,r.left+r.width/2-cx));
  y=Math.max(-r.height/2,Math.min(r.height/2,r.top+r.height/2-cy));
  paintZoom();
}
lightboxPreview.ondblclick=e=>{clearTimeout(tapTimer);toggleZoom(e.clientX,e.clientY);};
lightboxPreview.onclick=e=>{tapTimer=setTimeout(()=>singleTap(e.clientX),310);};
function singleTap(cx){
  if(zoom===1&&matchMedia('(max-width: 900px)').matches){
    if(cx<innerWidth*.3)navigateLightbox(-1);
    else if(cx>innerWidth*.7)navigateLightbox(1);
    else cleanView.click();
  }
};
function clearExtras(){
  onlySaved=monochrome=curated=false;
  collection=null;
  if(location.hash.startsWith('#set='))history.replaceState(null,'','#gallery');
}
function filterGallery(expanded=false){
  selection.hidden=!collection;
  selection.textContent=(pavaEnglish?'Collection · show all ×':'Добірка · показати всі ×');
  shareSet.hidden=!allTiles.some(t=>favorites.has(photoId(t)));
  resume.hidden=!allTiles.some(t=>photoId(t)===lastPhoto);
  chips.forEach(({chip,field,option})=>chip.setAttribute('aria-pressed',String(field.value===option.value)));
  savedFilter.setAttribute('aria-pressed',String(onlySaved));
  const filtered=!!(collection||toneFilter.value||genreFilter.value||monochrome||curated);
  document.querySelector('[data-panel="filters"]').textContent=filtered?(pavaEnglish?'Filters •':'Фільтри •'):(pavaEnglish?'Filters':'Фільтри');
  monoFilter.setAttribute('aria-pressed',String(monochrome));
  picksFilter.setAttribute('aria-pressed',String(curated));
  galleryTiles=allTiles.filter(t=>(!onlySaved||favorites.has(photoId(t)))&&(!monochrome||bwFiles.has(photoId(t))||t.dataset.mono==='true')&&(!curated||picks.has(photoId(t)))&&(!toneFilter.value||toneFilter.value===t.dataset.tone)&&(!genreFilter.value||genreFilter.value===t.dataset.genre));
  if(collection)galleryTiles=galleryTiles.filter(t=>collection.has(photoId(t)));
  photoMode.disabled=!galleryTiles.length;
  const previous=new Map(allTiles.filter(t=>t.offsetWidth).map(t=>[t,t.getBoundingClientRect()]));
  expanded=strip||(expanded&&galleryTiles.length>6);
  allTiles.forEach(t=>t.classList.toggle('tile-hidden',!(expanded?galleryTiles:galleryTiles.slice(0,6)).includes(t)));
  more.style.display=galleryTiles.length>6&&!expanded?'inline-flex':'none';
  less.style.display=expanded&&!strip?'inline-flex':'none';
  if(strip)galleryHost.scrollLeft=0;
  if(previous.size&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    galleryTiles.slice(0,6).forEach(tile=>{
      const old=previous.get(tile),now=tile.getBoundingClientRect();
      tile.animate([old?{translate:(old.x-now.x)+'px '+(old.y-now.y)+'px'}:{opacity:0,scale:.97},{opacity:1,translate:'0 0',scale:1}],{duration:320,easing:'ease-out'});
    });
  }
  document.querySelector('#matches').textContent=galleryTiles.length?(pavaEnglish?'Photos: ':'Кадрів: ')+galleryTiles.length:(pavaEnglish?'No photos. Try another combination.':'Немає фото. Спробуй інше поєднання.');
  document.querySelector('#no-matches').hidden=galleryTiles.length>0||(onlySaved&&!favorites.size);
  if(onlySaved&&!galleryTiles.length)document.querySelector('#matches').textContent=(pavaEnglish?'No favourites match these filters. Tap ♡ while viewing a photo.':'Обраних кадрів за цими фільтрами немає. Натисни ♡ під час перегляду.');
  document.querySelector('#empty-selection').hidden=!(onlySaved&&!galleryTiles.length&&!favorites.size);
  if(!document.querySelector('#empty-selection').hidden)document.querySelector('#matches').textContent='';
}
document.querySelector('#empty-selection button').onclick=()=>{
  clearExtras();toneFilter.value=genreFilter.value='';applyFilters();savedFilter.focus();
};
more.onclick=()=>{filterGallery(true);galleryTiles[6]?.querySelector('.open-frame').focus({preventScroll:true});};
less.onclick=()=>{filterGallery();more.focus();};
toneFilter.onchange=genreFilter.onchange=applyFilters;
document.querySelectorAll('.bg-item').forEach((el,i)=>{
  const img=el.querySelector('img');
  const name=el.querySelector('h3').textContent;
  framePhoto(img);
  const open=makeButton('',()=>{
    clearExtras();toneFilter.value=palette[i];genreFilter.value='';applyFilters();
    location.hash='gallery';document.querySelector('[data-panel="filters"]').focus({preventScroll:true});
  });
  open.setAttribute('aria-label',(pavaEnglish?'View → ':'Переглянути → ')+name);
  open.className='open-tone';
  const next=makeButton('',()=>{
    const frames=allTiles.filter(tile=>tile.dataset.tone===palette[i]);
    const index=frames.findIndex(tile=>img.src.endsWith('/'+photoId(tile)));
    const source=frames[(index+1)%frames.length]?.querySelector('img');
    if(!source)return;
    img.alt=source.alt;
    img.src=source.src;
    img.srcset=source.closest('picture').querySelector('source')?.srcset||source.srcset;
    framePhoto(img);
    if(!matchMedia('(prefers-reduced-motion:reduce)').matches)img.animate([{opacity:.45},{opacity:1}],320);
  });
  next.className='next-tone';
  next.setAttribute('aria-label',(pavaEnglish?'Another example: ':'Інший приклад: ')+name);
  setIcon(next,'next');
  el.append(open);
  el.querySelector('div').append(next);
  const description=el.querySelector('p');
  description.id='tone-'+palette[i];
  open.setAttribute('aria-describedby',description.id);
});
document.querySelector('#share-photo').onclick=e=>shareLink(e.currentTarget,location.origin+location.pathname+'?photo='+encodeURIComponent(photoId(galleryTiles[currentIndex])));
async function shareLink(btn,url){
  const original=btn.textContent;
  try{
    if(navigator.share)await navigator.share({title:'PAVA',url});
    else{await navigator.clipboard.writeText(url);btn.textContent=(pavaEnglish?'Copied':'Скопійовано');setTimeout(()=>btn.textContent=original,1800);}
  }catch(err){if(err.name!=='AbortError')studioDialog((pavaEnglish?'PAVA link':'Посилання PAVA'),url);}
};
document.querySelector('#book-photo').onclick=()=>{
  const notes=document.querySelector('[name=notes]');
  notes.value=(notes.value+(pavaEnglish?'\nReference: ':'\nПриклад: ')+photoId(galleryTiles[currentIndex])).trim().slice(0,500);
  closeLightbox();
  document.querySelector('.hero-actions a').click();
};
function bindTile(tile){
  const source=tile.querySelector('img');
  framePhoto(source);
  source.addEventListener('error',()=>{
    if(!source.src.includes('/images/gallery/')&&!source.src.includes('/media/'))return;
    source.parentElement.querySelector('source')?.remove();
    source.removeAttribute('srcset');
    source.src='/photo/640/'+photoId(tile);
  },{once:true});
  const ready=()=>tile.classList.add('loaded');
  source.addEventListener('load',ready,{once:true});
  source.addEventListener('error',ready,{once:true});
  if(source.complete)ready();
  const open=makeButton('',()=>openLightbox(tile));
  open.className='open-frame';
  open.setAttribute('aria-label',source.alt||(pavaEnglish?'Open gallery photo':'Відкрити фото галереї'));
  const heart=makeButton('',()=>{
    const index=galleryTiles.indexOf(tile);
    toggleFavorite(tile);
    shareSet.hidden=!favorites.size;
    if(onlySaved){
      filterGallery(less.style.display==='inline-flex');
      const remaining=galleryTiles[Math.min(index,galleryTiles.length-1)];
      (remaining?.querySelector('.tile-heart')||savedFilter).focus({preventScroll:true});
    }
  });
  heart.className='tile-heart';
  updateHeart(heart,tile);
  tile.append(open,heart);
}
allTiles.forEach(bindTile);
restoreFilters();
filterGallery();
function sharedPhoto(){
  if(location.hash.startsWith('#set=')){
    if(lightbox.classList.contains('is-open'))closeLightbox();
    collection=new Set(location.hash.slice(5).split(','));
    onlySaved=monochrome=curated=false;
    toneFilter.value=genreFilter.value='';
    filterGallery(true);
    document.getElementById('gallery').scrollIntoView({behavior:'instant'});
    return;
  }
  if(collection){collection=null;filterGallery();}
  const linkedPhoto=new URLSearchParams(location.search).get('photo');
  if(!location.hash&&allTiles.some(t=>photoId(t)===linkedPhoto)){
    history.replaceState(null,'',location.pathname+'#photo='+linkedPhoto);
  }
  const tile=allTiles.find(t=>location.hash==='#photo='+photoId(t));
  if(tile){clearExtras();toneFilter.value=genreFilter.value='';filterGallery();openLightbox(tile);}
  else if(lightbox.classList.contains('is-open'))closeLightbox();
}
window.addEventListener('hashchange',sharedPhoto);
sharedPhoto();

lightbox.addEventListener('click', (event) => {
  if (event.target === lightbox) {
    closeLightbox();
  }
});

if (lightboxClose) {
  lightboxClose.addEventListener('click', closeLightbox);
}

document.addEventListener('keydown', (event) => {
  if (!lightbox.classList.contains('is-open')) return;
  trapLightboxFocus(event);
  if (event.key === 'Escape') closeLightbox();
  if(event.key==='+'||event.key==='='){
    setPlaying(false);
    zoom=Math.min(4,zoom+.5);
    paintZoom();
  }
  if(event.key==='-'||event.key==='0')resetZoom();
  if(event.key==='f'&&!event.ctrlKey&&!event.metaKey&&!event.repeat)cleanView.click();
  if (event.key === 'ArrowLeft') navigateLightbox(-1);
  if (event.key === 'ArrowRight') navigateLightbox(1);
});
