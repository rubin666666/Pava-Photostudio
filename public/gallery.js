const galleryHost=document.querySelector('#studio-gallery');
const handheldViewer=matchMedia('(max-width:900px), (pointer:coarse) and (orientation:landscape) and (max-height:500px)');
const compactPhotos=document.documentElement.classList.contains('light-effects');
// Native lazy loading may fetch several screens of portraits over a slow
// connection. Keep the grid and its controls available during the first paint.
if((compactPhotos || matchMedia('(max-width:900px)').matches) && 'IntersectionObserver' in window){
  const nearby=new IntersectionObserver(entries=>{
    if(!entries.some(entry=>entry.isIntersecting))return;
    nearby.disconnect();
    document.documentElement.classList.remove('defer-portraits');
    galleryHost.classList.remove('waiting-for-scroll');
  },{rootMargin:'700px 0px'});
  galleryHost.classList.add('waiting-for-scroll');
  nearby.observe(galleryHost);
}
const galleryMotion=()=>!compactPhotos&&!matchMedia('(prefers-reduced-motion:reduce)').matches;
const iconPaths={
  filters:'M3 7H8M12 7H21M3 17H12M16 17H21M12 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M16 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  pair:'M2 4H10V20H2ZM14 4H22V20H14Z',
  heart:'M12 21 3.8 13C-2 7 6 0 12 6 18 0 26 7 20.2 13Z',
  close:'M6 6 18 18M6 18 18 6', next:'M9 5 16 12 9 19',prev:'M15 5 8 12 15 19',
  expand:'M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15',
  collapse:'M9 3V9H3M21 9H15V3M15 21V15H21M3 15H9V21',
  grid:'M3 3H21V21H3ZM12 3V21M3 12H21',
  film:'M2 4H22V20H2ZM2 8H22M2 16H22M7 4V8M17 4V8M7 16V20M17 16V20',
  play:'M7 4 20 12 7 20Z',pause:'M9 5V19M15 5V19',up:'M5 11 12 4 19 11M12 4V20'
};
function setIcon(button,name){
  button.innerHTML='<svg class="line-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="'+iconPaths[name]+'"/></svg>';
}
for(const [selector,name] of Object.entries({
  'header [data-dismiss],.booking-modal-close':'close',
  '.art-preview button:first-of-type,[data-reviews-prev],.week-controls button:first-child':'prev',
  '.art-preview button:last-of-type,[data-reviews-next],.week-controls button:last-child':'next',
  '#to-top':'up','[data-panel="layouts"]':'grid','.film-toggle':'pause'
}))document.querySelectorAll(selector).forEach(button=>setIcon(button,name));
// Focal height stays with the original photograph across reordering and filters.
const focusY={
  '9679':5,'8421':30,'9680':19,'8423':0,
  '4103':12,'0243':65,'0485':5,'1298':4,'9583':17,'1488':83,
  '4106':22,'4463':24,'4699':72,'5950':32,'5978':14,'6118':37,
  '8400':39,'8588':47,'8592':42,'8593':88,'9506':8,'9863':25,
  '1485':17,'1546':12,'3512':8,'3514':24,'4028':68,'4029':31,
  '4037':7,'4041':36,'9836':0,'0486':20,'0565':63,'0884':23,
  '9894':9,'1184':32,'1302':4,'1305':39,'9984':10,'4323-2':15
};
function framePhoto(img){
  const id=img.getAttribute('src').split('IMG_')[1]?.split('.')[0];
  img.style.setProperty('--gallery-focus-y',(focusY[id]??30)+'%');
}
const allTiles=[...galleryHost.children];
let galleryTiles=allTiles.slice();
const galleryBar=document.querySelector('.gallery-bar');
const filterButton=galleryBar.querySelector('[data-panel="filters"]');
const layoutButton=galleryBar.querySelector('[data-panel="layouts"]');
const toneFilter=document.querySelector('#tone');
const genreFilter=document.querySelector('#genre');
const more=document.querySelector('#load-more-gallery');
const less=document.querySelector('#collapse-gallery');
const filters=toneFilter.parentElement;
const chips=[];
const favoritesKey='pava-favorites';
function readFavorites(){
  try{
    const ids=JSON.parse(localStorage.getItem(favoritesKey)||'[]');
    if(Array.isArray(ids))return new Set(ids.filter(id=>typeof id==='string'));
  }catch{}
  return new Set();
}
let favorites=readFavorites();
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
const modes=['journal','masonry','grid','filmstrip','contact-sheet'];
const layoutMotions=new Map();
function tilePositions(){
  if(!galleryMotion())return null;
  return new Map(allTiles.filter(tile=>tile.offsetWidth).map(tile=>[tile,tile.getBoundingClientRect()]));
}
function animateLayout(before,visible){
  for(const motion of layoutMotions.values())motion.cancel();
  layoutMotions.clear();
  if(!before?.size)return;
  // Read layout once per frame. Use uniform scale so portraits never stretch.
  const positions=visible.map(tile=>[tile,tile.getBoundingClientRect()]);
  for(const [tile,to] of positions){
    if(to.top>innerHeight||to.bottom<0||to.left>innerWidth||to.right<0)continue;
    const from=before.get(tile);
    const start={opacity:0,scale:.96};
    if(from&&from.top<innerHeight&&from.bottom>0&&from.left<innerWidth&&from.right>0){
      const dx=from.x-to.x+(from.width-to.width)/2;
      const dy=from.y-to.y+(from.height-to.height)/2;
      if(!dx&&!dy&&from.width===to.width&&from.height===to.height)continue;
      start.translate=dx+'px '+dy+'px';
      start.scale=Math.min(1.08,from.width/to.width,from.height/to.height);
      start.opacity=.75;
    }
    const motion=tile.animate([start,{opacity:1,translate:'0 0',scale:1}],{
      duration:380,easing:'cubic-bezier(.22,.72,.2,1)'
    });
    layoutMotions.set(tile,motion);
    motion.onfinish=()=>layoutMotions.delete(tile);
  }
}
function changeLayout(index){
  strip=index===3;
  if(!strip)previousLayout=index;
  const sizes=index===4?'min(24vw, 150px)':strip?'min(76vw, 375px)':'(max-width:900px) 49vw, (min-width:2100px) 500px, min(33vw, 385px)';
  const target='auto, '+sizes;
  galleryHost.querySelectorAll('source[sizes], img[sizes]').forEach(img=>{
    if(img.sizes!==target)img.sizes=target;
  });
  modes.forEach((mode,i)=>{
    galleryHost.classList.toggle(mode,i===index);
    layouts.children[i].setAttribute('aria-pressed',String(i===index));
  });
}
[(pavaEnglish?'Journal':'Журнал'),(pavaEnglish?'Masonry':'Мозаїка'),(pavaEnglish?'Grid':'Сітка'),(pavaEnglish?'Filmstrip':'Фотоплівка'),(pavaEnglish?'Contact sheet':'Контактний аркуш')].forEach((label,i)=>{
  layouts.append(makeButton(label,()=>{
    const before=tilePositions();
    const expanded=less.style.display==='inline-flex';
    changeLayout(i);
    filterGallery(expanded,before);
  }));
});
let preferredMode=0,lastPhoto,previousLayout=0;
const stripToggle=makeButton('',()=>layouts.children[strip?previousLayout:3].click());
stripToggle.className='strip-toggle';
stripToggle.setAttribute('aria-label',(pavaEnglish?'Horizontal filmstrip':'Горизонтальна стрічка фото'));
setIcon(stripToggle,'film');
galleryBar.append(stripToggle);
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
  const files=savedTiles().map(photoId);
  if(files.length)shareLink(shareSet,location.origin+location.pathname+'#set='+files.join(','));
});
const resume=makeButton((pavaEnglish?'Last photo':'Останній кадр'),()=>{
  const tile=byFile.get(lastPhoto);
  if(!tile)return;
  if(!galleryTiles.includes(tile)){clearExtras();toneFilter.value=genreFilter.value='';filterGallery();}
  openLightbox(tile);
});
resume.addEventListener('click',()=>document.querySelector('#filters-window').close(),true);
filterTools.append(selection,shareSet,resume);
filters.append(filterTools);
document.querySelector('#filter-controls').append(filters);
document.querySelector('#layout-controls').append(layouts);
galleryBar.insertBefore(savedFilter,layoutButton);
savedFilter.setAttribute('aria-label',(pavaEnglish?'♡ Favourites':'♡ Обране'));
setIcon(savedFilter,'heart');
savedFilter.title=(pavaEnglish?'Favourites':'Обране');
layouts.addEventListener('click',e=>{
  if(e.target.closest('button')&&layouts.closest('dialog').open)layouts.closest('dialog').close();
});
const palette=['white','black','red','brown'];
const groups=['solo','pair','family','pets','group'];
const tones='012321010122221201303300000200023300';
allTiles.filter(tile=>!tile.dataset.tone).forEach((tile,i)=>{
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
      <img class="viewer-placeholder" alt="" hidden draggable="false">
      <picture class="viewer-frame"></picture>
      <button class="viewer-retry" type="button" hidden>${pavaEnglish?'Try loading again':'Завантажити ще раз'}</button>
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
  // The viewer can advance beyond the tiles currently shown in the grid.
  const heart=tile.querySelector('.tile-heart');
  if(heart)updateHeart(heart,tile);
  updateFavouriteActions();
  try{
    localStorage.setItem(favoritesKey,JSON.stringify([...favorites]));
    notifyUser(saved?(pavaEnglish?'Removed from favourites':'Видалено з обраного'):(pavaEnglish?'Added to favourites':'Додано до обраного'));
  }catch{notifyUser((pavaEnglish?'Favourites will only last until you reload':'Обране збережено лише до оновлення сторінки'),'info');}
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
  if(button===savePhoto)button.title=button.getAttribute('aria-label');
}
function updateSaved(){updateHeart(savePhoto,galleryTiles[currentIndex]);}

const lightboxPreview = document.getElementById('gallery-lightbox-preview');
let framePicture=lightboxPreview.querySelector('picture');
const placeholder=lightboxPreview.querySelector('.viewer-placeholder');
const retryPhoto=lightboxPreview.querySelector('.viewer-retry');
let lightboxImage=null, upgradeImage=null, warmTimer, frameTimer, zoomTimer;
const warmFrames=new Map();
const thumbObserver=new IntersectionObserver(entries=>{
  for(const {target,isIntersecting} of entries){
    if(!isIntersecting||!thumbs.contains(target))continue;
    thumbObserver.unobserve(target);
    target.src=target.dataset.src;
  }
},{root:thumbs,rootMargin:'0px 60px'});

function cancelWarmup(){
  clearTimeout(warmTimer);
  for(const image of warmFrames.values())image.removeAttribute('src');
  warmFrames.clear();
}
function warmNeighbours(image){
  if(compactPhotos||galleryTiles.length<2||!image.currentSrc.includes('/images/viewer/'))return;
  const avif=image.currentSrc.endsWith('.avif');
  warmTimer=setTimeout(()=>{
    if(document.hidden||lightboxImage!==image)return;
    for(const step of [1,-1]){
      const tile=galleryTiles[(currentIndex+step+galleryTiles.length)%galleryTiles.length];
      if(warmFrames.has(tile)||!tile.querySelector('img').src.includes('/images/gallery/'))continue;
      const next=new Image();
      next.fetchPriority='low';
      next.src='/images/viewer/'+(avif?photoId(tile).replace(/\.webp$/,'.avif'):photoId(tile));
      warmFrames.set(tile,next);
    }
  },650);
}
function cancelUpgrade(){
  clearTimeout(zoomTimer);
  zoomTimer=null;
  if(!upgradeImage)return;
  upgradeImage.onload=upgradeImage.onerror=null;
  upgradeImage.parentElement.replaceChildren();
  upgradeImage.removeAttribute('src');
  upgradeImage=null;
}
function requestDetail(){
  if(!compactPhotos)return;
  if(zoom<=1)return cancelUpgrade();
  if(zoomTimer||upgradeImage||!lightboxImage.currentSrc.includes('/photo/640/'))return;
  // Wait out transient pinch gestures. Keep the decoded frame while HD loads.
  zoomTimer=setTimeout(()=>{
    zoomTimer=null;
    if(zoom>1&&lightboxImage?.naturalWidth)loadFrame(galleryTiles[currentIndex],true);
  },180);
}
function clearFrame(){
  cancelUpgrade();
  clearTimeout(frameTimer);
  clearTimeout(warmTimer);
  if(lightboxImage){
    lightboxImage.onload=lightboxImage.onerror=null;
    framePicture.replaceChildren();
    lightboxImage.removeAttribute('src');
    lightboxImage=null;
  }
  placeholder.hidden=true;
  placeholder.removeAttribute('src');
  retryPhoto.hidden=true;
  lightboxPreview.removeAttribute('aria-busy');
}
function revealFrame(image){
  lightboxPreview.removeAttribute('aria-busy');
  if(placeholder.hidden)return;
  if(matchMedia('(prefers-reduced-motion:reduce)').matches){
    placeholder.hidden=true;
    return;
  }
  const fade=image.animate([{opacity:0},{opacity:1}],{duration:220,easing:'ease-out'});
  fade.onfinish=()=>{if(image===lightboxImage)placeholder.hidden=true;};
}
function loadFrame(tile,upgrade=false,rapid=false){
  if(!upgrade)clearFrame();
  const original=tile.querySelector('img');
  const file=photoId(tile);
  const builtIn=original.src.includes('/images/gallery/');
  const cached=original.naturalWidth?original:thumbs.children[currentIndex]?.querySelector('img');
  if(!upgrade&&cached?.naturalWidth){
    placeholder.src=cached.currentSrc;
    placeholder.hidden=false;
  }
  // Replace the request as well as the URL. A late decode or failure for a
  // previous frame must never replace the selected photo or its background.
  const image=new Image();
  const picture=upgrade?framePicture.cloneNode(false):framePicture;
  if(upgrade)upgradeImage=image;
  else{
    lightboxImage=image;
    image.id='gallery-lightbox-image';
    lightboxPreview.setAttribute('aria-busy','true');
  }
  const current=()=>image===(upgrade?upgradeImage:lightboxImage);
  image.className='gallery-lightbox-image';
  image.decoding='async';
  image.fetchPriority='high';
  image.draggable=false;
  image.alt=original.alt||(pavaEnglish?'Gallery photo':'Фото галереї');
  image.style.display='block';
  image.onload=async()=>{
    try{await image.decode();}catch{}
    if(!current())return;
    if(upgrade){
      placeholder.src=lightboxImage.currentSrc;
      placeholder.hidden=false;
      image.id=lightboxImage.id;
      image.style.transform=lightboxImage.style.transform;
      framePicture.replaceWith(picture);
      framePicture=picture;
      lightboxImage=image;
      upgradeImage=null;
    }
    revealFrame(image);
    requestDetail();
    if(!compactPhotos&&!handheldViewer.matches){
      const background=cached?.naturalWidth?cached.currentSrc:image.currentSrc;
      lightbox.style.setProperty('--current-photo','url("'+background+'")');
    }
    warmNeighbours(image);
  };
  image.onerror=()=>{
    if(!current())return;
    const source=picture.querySelector('source');
    if(source&&image.currentSrc.endsWith('.avif')){
      source.remove();
      return;
    }
    if(upgrade)return cancelUpgrade();
    if(image.src!==original.src){
      source?.remove();
      image.src=original.src;
      return;
    }
    stopUnfold();
    setPlaying(false);
    image.style.display='none';
    lightboxPreview.removeAttribute('aria-busy');
    retryPhoto.hidden=false;
  };
  picture.append(image);
  function start(){
    const preview=compactPhotos&&!upgrade;
    if(!preview&&builtIn){
      const source=document.createElement('source');
      source.type='image/avif';
      source.srcset='/images/viewer/'+file.replace(/\.webp$/,'.avif');
      picture.prepend(source);
    }
    image.src=preview?'/photo/640/'+file:builtIn?'/images/viewer/'+file:original.src;
    // Keep any matching in-flight request alive until the new image adopts it.
    warmFrames.delete(tile);
    cancelWarmup();
  }
  // Reuse a preloaded neighbour immediately, but don't fetch every full
  // portrait along a fast swipe sequence, even when the tile isn't loaded.
  if(rapid&&!warmFrames.has(tile))frameTimer=setTimeout(start,cached?.naturalWidth?130:80);
  else start();
}
retryPhoto.onclick=e=>{
  e.stopPropagation();
  lightboxClose.focus({preventScroll:true});
  renderLightboxTile(galleryTiles[currentIndex]);
};
window.addEventListener('online',()=>{
  if(!retryPhoto.hidden && lightbox.classList.contains('is-open'))loadFrame(galleryTiles[currentIndex]);
  // Only retry failed images; keep decoded photos and unopened tiles intact.
  for(const img of document.querySelectorAll('#studio-gallery img,.intro-photo img,#services img')){
    if(img.complete && !img.naturalWidth && img.hasAttribute('src'))img.src=img.src;
  }
});
const lightboxClose = lightbox.querySelector('.gallery-lightbox-close');
const lightboxPrev = lightbox.querySelector('.gallery-lightbox-prev');
const lightboxNext = lightbox.querySelector('.gallery-lightbox-next');
lightboxClose.title=lightboxClose.getAttribute('aria-label')+' (Esc)';
lightboxClose.setAttribute('aria-keyshortcuts','Escape');
for(const [arrow,dir] of [[lightboxPrev,-1],[lightboxNext,1]]){
  arrow.title=arrow.getAttribute('aria-label');
  arrow.setAttribute('aria-keyshortcuts',dir<0?'ArrowLeft':'ArrowRight');
  const peek=new Image();
  peek.alt='';
  arrow.append(peek);
  arrow.onmouseenter=()=>{
    if(!compactPhotos&&galleryTiles.length>1&&matchMedia('(hover:hover)').matches)
      peek.src='/thumb/'+photoId(galleryTiles[(currentIndex+dir+galleryTiles.length)%galleryTiles.length]);
  };
}
const lightboxCount = lightbox.querySelector('#gallery-lightbox-count');
const cleanView=makeButton('⛶',()=>{
  const clean=!lightbox.classList.contains('clean');
  showCleanView(clean);
  if(clean) lightbox.requestFullscreen?.().catch(()=>{});
  else exitViewerFullscreen();
});
function showCleanView(clean){
  lightbox.classList.toggle('clean',clean);
  cleanView.setAttribute('aria-pressed',String(clean));
  cleanView.title=(clean?(pavaEnglish?'Exit fullscreen':'Вийти з повноекранного перегляду'):cleanView.getAttribute('aria-label'))+' (F)';
  setIcon(cleanView,clean?'collapse':'expand');
}
function exitViewerFullscreen(){
  if(document.fullscreenElement===lightbox)document.exitFullscreen().catch(()=>{});
}
document.addEventListener('fullscreenchange',()=>{
  if(!document.fullscreenElement)showCleanView(false);
});
cleanView.className='clean-view';
cleanView.setAttribute('aria-label',(pavaEnglish?'Fullscreen':'Повноекранний перегляд'));
cleanView.setAttribute('aria-keyshortcuts','f');
showCleanView(false);
lightbox.firstElementChild.append(cleanView);
const photoMode=makeButton('⛶',()=>{
  openLightbox(galleryTiles[0]);
  lastFocusedTile=photoMode;
  cleanView.click();
});
photoMode.title=(pavaEnglish?'Photo mode':'Фоторежим');
setIcon(photoMode,'expand');
photoMode.setAttribute('aria-label',photoMode.title);
galleryBar.append(photoMode);
setIcon(filterButton,'filters');
for(const [button,label] of [
  [filterButton,pavaEnglish?'Filters':'Фільтри'],
  [savedFilter,savedFilter.title],
  [layoutButton,pavaEnglish?'Layout':'Розкладка'],
  [stripToggle,pavaEnglish?'Filmstrip':'Стрічка'],
  [photoMode,photoMode.title]
]){
  const caption=document.createElement('span');
  caption.textContent=label;
  button.title=button.title||button.getAttribute('aria-label')||label;
  button.append(caption);
}
let slideTimer, tapTimer, lastTap;
const playSlides=makeButton('▶',()=>setPlaying(!slideTimer));
playSlides.className='play-slides';
lightbox.firstElementChild.append(playSlides);
function setPlaying(playing){
  if(slideTimer!==undefined && Boolean(slideTimer)===playing)return;
  clearInterval(slideTimer);
  slideTimer=playing ? setInterval(()=>{
    if(lightboxImage?.complete)navigateLightbox(1,true);
  },5000) : null;
  setIcon(playSlides,playing?'pause':'play');
  playSlides.setAttribute('aria-label',playing?(pavaEnglish?'Pause slideshow':'Призупинити слайд-шоу'):(pavaEnglish?'Start slideshow':'Запустити слайд-шоу'));
  playSlides.title=playSlides.getAttribute('aria-label');
  playSlides.setAttribute('aria-pressed',String(playing));
}
setPlaying(false);
document.addEventListener('visibilitychange',()=>{if(document.hidden)setPlaying(false);});
const photoProgress=document.createElement('progress');
photoProgress.setAttribute('aria-label',(pavaEnglish?'Gallery progress':'Прогрес галереї'));
lightbox.firstElementChild.prepend(photoProgress);

let currentIndex = 0;
let lastFocusedTile = null;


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
  stopUnfold();
  releasePull();
  setPlaying(false);
  clearTimeout(tapTimer);
  lastTap=null;
  exitViewerFullscreen();
  cancelWarmup();
  thumbObserver.disconnect();
  lightbox.inert=true;
  thumbs.replaceChildren();
  clearFrame();
  lightbox.style.removeProperty('--current-photo');
  lightbox.classList.remove('is-open');
  lightbox.classList.remove('photo-only');
  showCleanView(false);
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

const renderLightboxTile = (tile,rapid=false) => {
  lastPhoto=photoId(tile);
  try{localStorage.setItem('pava-last',lastPhoto);}catch{}
  for(const arrow of [lightboxPrev,lightboxNext]){
    arrow.querySelector('img').removeAttribute('src');
    if(arrow.matches(':hover'))arrow.onmouseenter();
  }
  photoProgress.max=galleryTiles.length;
  photoProgress.value=currentIndex+1;
  loadFrame(tile,false,rapid);
  resetZoom();
  thumbs.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false');
  const active=thumbs.children[currentIndex];
  if(active){
    active.setAttribute('aria-pressed','true');
    thumbs.scrollLeft=active.offsetLeft-thumbs.clientWidth/2+active.offsetWidth/2;
  }
  updateSaved();
  lightboxCount.textContent = `${currentIndex + 1} / ${galleryTiles.length}`;
};

let unfolding;
function stopUnfold(){
  if(!unfolding)return;
  unfolding?.remove();
  unfolding=null;
  if(lightboxImage)lightboxImage.style.visibility='';
  placeholder.style.visibility='';
}
function unfold(tile,start){
  const src=tile.querySelector('img');
  if(!src.naturalWidth || !start.width || start.top>=innerHeight || start.bottom<=0 ||
     start.left>=innerWidth || start.right<=0 || !galleryMotion())return;
  const end=lightboxPreview.getBoundingClientRect();
  const ratio=src.naturalWidth/src.naturalHeight;
  const w=Math.min(end.width,end.height*ratio),h=w/ratio;
  if(!w)return;
  const scale=Math.max(start.width/w,start.height/h);
  const left=(w-start.width/scale)/2;
  const vertical=Math.max(0,h-start.height/scale);
  const top=vertical*(parseFloat(src.style.getPropertyValue('--gallery-focus-y'))||0)/100;
  const proxy=unfolding=new Image();
  proxy.alt='';
  proxy.src=src.currentSrc;
  Object.assign(proxy.style,{position:'absolute',pointerEvents:'none',maxWidth:'none',maxHeight:'none',
    left:end.left+(end.width-w)/2+'px',top:end.top+(end.height-h)/2+'px',width:w+'px',height:h+'px'});
  lightbox.append(proxy);
  lightboxImage.style.visibility='hidden';
  placeholder.style.visibility='hidden';
  const dx=start.left+start.width/2-end.left-end.width/2;
  const dy=start.top+start.height/2-end.top-end.height/2;
  const motion=proxy.animate([
    {transform:`translate(${dx}px,${dy}px) scale(${scale})`,
      clipPath:`inset(${top}px ${left}px ${vertical-top}px round ${10/scale}px)`},
    {transform:'none',clipPath:'inset(0 round var(--modal-radius))'}
  ],{duration:390,easing:'cubic-bezier(.2,.75,.25,1)',fill:'both'});
  motion.onfinish=()=>{if(unfolding===proxy)stopUnfold();};
}
const openLightbox = (tile) => {
  lastStep=-Infinity;
  stopUnfold();
  const start=tile.getBoundingClientRect();
  playSlides.hidden=lightboxPrev.hidden=lightboxNext.hidden=galleryTiles.length<2;
  lastFocusedTile = tile;
  lightbox.inert=false;
  thumbs.hidden=compactPhotos;
  thumbObserver.disconnect();
  thumbs.replaceChildren(...(compactPhotos?[]:galleryTiles).map((entry,i)=>{
    const button=document.createElement('button');
    button.setAttribute('aria-label',(pavaEnglish?'Frame ':'Кадр ')+(i+1));
    button.setAttribute('aria-pressed','false');
    const image=new Image();
    image.decoding='async';
    image.fetchPriority='low';
    image.alt='';
    const original=entry.querySelector('img');
    image.dataset.src=original.naturalWidth?original.currentSrc:'/thumb/'+photoId(entry);
    thumbObserver.observe(image);
    button.append(image);
    button.onclick=()=>navigateLightbox(i-currentIndex);
    return button;
  }));
  lightbox.classList.add('is-open');
  lightbox.setAttribute('aria-hidden', 'false');
  currentIndex = galleryTiles.indexOf(tile);
  renderLightboxTile(tile);
  document.body.classList.add('no-scroll');
  lightboxClose.focus();
  unfold(tile,start);
};

let lastStep=-Infinity;
const navigateLightbox = (dir,automatic=false) => {
  releasePull();
  clearTimeout(tapTimer);
  lastTap=null;
  stopUnfold();
  if(!automatic)setPlaying(false);
  const tiles = galleryTiles;
  currentIndex = (currentIndex + dir + tiles.length) % tiles.length;
  // First step is immediate; bursts show cached previews until the user pauses.
  const now=performance.now();
  renderLightboxTile(tiles[currentIndex],now-lastStep<280);
  lastStep=now;
};

lightboxPrev.addEventListener('click', (e) => { e.stopPropagation(); navigateLightbox(-1); });
lightboxNext.addEventListener('click', (e) => { e.stopPropagation(); navigateLightbox(1); });

let gesture, drag, settlingFrame, zoom=1, x=0, y=0;
function paintZoom(){
  const bound=(v,n)=>Math.min(n,Math.max(-n,v));
  if(zoom>1){
    x=bound(x,lightboxImage.clientWidth*(zoom-1)/2);
    y=bound(y,lightboxImage.clientHeight*(zoom-1)/2);
  }else x=y=0;
  lightboxPreview.classList.toggle('zoomed',zoom>1);
  lightboxImage.style.transform='translate('+x+'px,'+y+'px) scale('+zoom+')';
  placeholder.style.transform=lightboxImage.style.transform;
  requestDetail();
}
// Keep the point under the pointer or pinch midpoint in place as the scale changes.
function zoomAt(value,cx,cy,dx=0,dy=0){
  if(!lightboxImage)return;
  stopUnfold();
  setPlaying(false);
  const r=lightboxImage.getBoundingClientRect();
  const next=Math.max(1,Math.min(6,value));
  x+=dx+(cx-r.left-r.width/2)*(1-next/zoom);
  y+=dy+(cy-r.top-r.height/2)*(1-next/zoom);
  zoom=next;
  paintZoom();
}
lightboxPreview.addEventListener('wheel',e=>{
  if(!lightboxImage||!e.deltaY)return;
  e.preventDefault();
  const delta=e.deltaY*(e.deltaMode?16:1);
  zoomAt(zoom*Math.exp(-delta*.003),e.clientX,e.clientY);
},{passive:false});
lightboxPreview.addEventListener('pointerdown',e=>{
  if(e.pointerType!=='mouse'||e.button!==0||zoom===1)return;
  drag={id:e.pointerId,x:e.clientX-x,y:e.clientY-y};
  lightboxPreview.setPointerCapture(e.pointerId);
});
lightboxPreview.addEventListener('pointermove',e=>{
  if(drag?.id!==e.pointerId||!lightboxImage)return;
  x=e.clientX-drag.x;
  y=e.clientY-drag.y;
  paintZoom();
});
lightboxPreview.addEventListener('lostpointercapture',()=>{drag=null;});
function resetZoom(){zoom=1;x=y=0;paintZoom();}
const distance=t=>Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY);
function releasePull(){
  settlingFrame?.cancel();
  settlingFrame=null;
  gesture=null;
  lightboxPreview.style.translate='';
  lightboxPreview.style.scale='';
}
lightboxPreview.addEventListener('touchstart',e=>{
  if(e.target===retryPhoto)return;
  stopUnfold();
  releasePull();
  clearTimeout(tapTimer);
  setPlaying(false);
  const t=e.touches;
  gesture={x:t[0].clientX,y:t[0].clientY,ox:x,oy:y,scale:zoom,d:t.length===2?distance(t):0};
  if(gesture.d){
    gesture.x=(t[0].clientX+t[1].clientX)/2;
    gesture.y=(t[0].clientY+t[1].clientY)/2;
  }
},{passive:true});
lightboxPreview.addEventListener('touchmove',e=>{
  if(!gesture)return;
  const t=e.touches;
  if(gesture.d && t.length===2){
    const mx=(t[0].clientX+t[1].clientX)/2,my=(t[0].clientY+t[1].clientY)/2;
    zoomAt(gesture.scale*distance(t)/gesture.d,gesture.x,gesture.y,mx-gesture.x,my-gesture.y);
    gesture.x=mx;
    gesture.y=my;
    return;
  }
  if(zoom===1){
    if(!gesture.d && t.length===1 && galleryMotion()){
      const dy=t[0].clientY-gesture.y, dx=t[0].clientX-gesture.x;
      // Lock to one axis so a slightly diagonal swipe never starts a dismissal.
      if(!gesture.axis && Math.max(Math.abs(dx),Math.abs(dy))>8){
        if(Math.abs(dx)>Math.abs(dy))gesture.axis='x';
        else if(dy>Math.abs(dx)*1.2)gesture.axis='y';
      }
      if(gesture.axis==='x'){
        const limit=innerWidth*.42;
        lightboxPreview.style.translate=(dx/(1+Math.abs(dx)/limit))+'px 0';
      }else if(gesture.axis==='y'){
        const pull=Math.max(0,dy);
        lightboxPreview.style.translate='0 '+pull+'px';
        lightboxPreview.style.scale=String(1-Math.min(.18,pull/innerHeight*.5));
      }
    }
    return;
  }
  if(!gesture.d){
    x=gesture.ox+t[0].clientX-gesture.x;
    y=gesture.oy+t[0].clientY-gesture.y;
  }
  paintZoom();
},{passive:true});
lightboxPreview.addEventListener('touchcancel',()=>{releasePull();lastTap=null;});
lightboxPreview.addEventListener('touchend',e=>{
  if(e.target===retryPhoto)return;
  const g=gesture;
  const pull=lightboxPreview.style.translate;
  const scale=lightboxPreview.style.scale;
  releasePull();
  if(e.cancelable)e.preventDefault();
  if(g?.d && e.touches.length===1 && zoom>1){
    gesture={x:e.touches[0].clientX,y:e.touches[0].clientY,ox:x,oy:y,panning:true};
  }
  if(!g||g.d||g.panning){lastTap=null;return;}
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
  if(g.axis!=='y'&&Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)&&galleryTiles.length>1){
    const step=dx<0?1:-1;
    navigateLightbox(step);
    if(galleryMotion())settlingFrame=lightboxPreview.animate(
      [{translate:step*14+'% 0',opacity:.78},{translate:'0 0',opacity:1}],
      {duration:220,easing:'cubic-bezier(.2,.8,.25,1)'}
    );
  }else if(g.axis!=='x'&&dy>Math.min(100,innerHeight*.12)&&dy>Math.abs(dx)*1.2){
    closeLightbox();
  }else if(pull && galleryMotion()){
    settlingFrame=lightboxPreview.animate([{translate:pull,scale:scale||'1'},{translate:'0 0',scale:1}],
      {duration:210,easing:'cubic-bezier(.2,.85,.3,1.12)'});
  }
});
function toggleZoom(cx,cy){
  setPlaying(false);
  if(zoom>1)return resetZoom();
  zoomAt(2.5,cx,cy);
}
// Idle controls wake on pointerdown, before the delayed single-tap handler.
let idleOnPress=false;
lightboxPreview.addEventListener('pointerdown',()=>{idleOnPress=lightbox.classList.contains('idle');});
lightboxPreview.ondblclick=e=>{clearTimeout(tapTimer);toggleZoom(e.clientX,e.clientY);};
lightboxPreview.onclick=e=>{
  clearTimeout(tapTimer);
  if(e.detail===1&&zoom===1)tapTimer=setTimeout(()=>singleTap(e.clientX),310);
};
function singleTap(cx){
  if(lightbox.classList.contains('photo-only')||idleOnPress){
    lightbox.classList.remove('photo-only');
    return;
  }
  if(zoom===1&&matchMedia('(max-width: 900px)').matches){
    if(cx<innerWidth*.3)return navigateLightbox(-1);
    if(cx>innerWidth*.7)return navigateLightbox(1);
  }
  lightbox.classList.add('photo-only');
}
function clearCollection(){
  collection=null;
  if(location.hash.startsWith('#set='))history.replaceState(null,'','#gallery');
}
function clearExtras(){
  onlySaved=monochrome=curated=false;
  clearCollection();
}
const galleryTools=document.createElement('div');
galleryTools.className='gallery-tools';
galleryBar.closest('.section-row').after(galleryTools);
const activeFilters=document.createElement('div');
activeFilters.className='gallery-active-filters';
activeFilters.setAttribute('role','group');
activeFilters.setAttribute('aria-label',pavaEnglish?'Active filters':'Активні фільтри');
galleryTools.append(activeFilters);
function showActiveFilters(){
  activeFilters.replaceChildren();
  function add(label,remove){
    const index=activeFilters.childElementCount;
    const chip=makeButton('',()=>{
      remove();
      applyFilters();
      (activeFilters.children[index]||activeFilters.lastElementChild||filterButton).focus({preventScroll:true});
    });
    chip.setAttribute('aria-label',(pavaEnglish?'Remove filter: ':'Зняти фільтр: ')+label);
    setIcon(chip,'close');
    chip.prepend(label);
    activeFilters.append(chip);
  }
  if(collection)add(pavaEnglish?'Shared collection':'Добірка за посиланням',clearCollection);
  for(const field of [toneFilter,genreFilter]){
    if(field.value)add(field.selectedOptions[0].text,()=>{field.value='';});
  }
  if(monochrome)add(monoFilter.textContent,()=>{monochrome=false;});
  if(curated)add(picksFilter.textContent,()=>{curated=false;});
  if(onlySaved)add(savedFilter.title,()=>{onlySaved=false;});
  activeFilters.hidden=!activeFilters.childElementCount;
  filterButton.classList.toggle('has-filters',!activeFilters.hidden);
}

// Share the site's native dialog controls, including Escape and swipe-to-dismiss.
const compareSaved=makeButton('');
compareSaved.dataset.panel='compare-saved';
setIcon(compareSaved,'pair');
compareSaved.append(pavaEnglish?'Compare favourites':'Порівняти обране');
galleryTools.append(compareSaved);
const comparison=document.createElement('dialog');
comparison.className='sheet';
comparison.id='compare-saved-window';
comparison.setAttribute('aria-labelledby','saved-pair-title');
comparison.innerHTML=`
  <header>
    <h2 id="saved-pair-title">${pavaEnglish?'Compare favourites':'Порівняти обране'}</h2>
    <button type="button" data-dismiss aria-label="${pavaEnglish?'Close':'Закрити'}"></button>
  </header>
  <div class="saved-pair"></div>`;
setIcon(comparison.querySelector('button'),'close');
document.body.append(comparison);
// bindTile indexes both the initial gallery and photos added by the studio.
const byFile=new Map();
const orderedTiles=ids=>Array.from(ids,id=>byFile.get(id)).filter(Boolean);
const savedTiles=()=>orderedTiles(favorites);
const organize=makeButton(pavaEnglish?'My collection':'Моя добірка');
organize.dataset.panel='collection';
galleryTools.append(organize);
const album=document.createElement('dialog');
album.id='collection-window';
album.className='sheet';
album.setAttribute('aria-labelledby','album-title');
album.innerHTML=`<header><button type="button" data-dismiss aria-label="${pavaEnglish?'Close':'Закрити'}"></button></header>
  <div class="sheet-body"><h2 id="album-title">${organize.textContent}</h2>
  <p>${pavaEnglish?'Drag photos or use the arrows to change their order.':'Перетягуй фото або змінюй порядок стрілками.'}</p>
  <div class="album-grid"></div><div class="album-actions"></div><p role="status"></p></div>`;
setIcon(album.querySelector('button'),'close');
document.body.append(album);
function setupAlbum(){
  const grid=album.querySelector('.album-grid');
  const status=album.querySelector('[role=status]');
  const save=makeButton(pavaEnglish?'Save collage':'Зберегти колаж',exportAlbum);
  const actions=album.querySelector('.album-actions');
  const send=makeButton(pavaEnglish?'Share image':'Поділитися фото',async()=>{
    try{await navigator.share({files:[file]});}
    catch(e){if(e.name!=='AbortError')download();}
  });
  let drag,file,revision=0;
  actions.append(save,send);
  function draw(){
    revision++;
    send.hidden=true;
    save.disabled=false;
    status.textContent='';
    file=null;
    const tiles=savedTiles();
    grid.replaceChildren(...tiles.map((tile,i)=>{
      const item=document.createElement('div');
      const img=new Image();
      img.onerror=()=>{img.onerror=null;img.src=tile.querySelector('img').src;};
      img.src='/thumb/'+photoId(tile);
      img.draggable=false;
      img.alt=tile.querySelector('img').alt;
      framePhoto(img);
      const arrow=step=>{
        const button=makeButton('',()=>move(i,i+step));
        setIcon(button,step<0?'prev':'next');
        button.disabled=!tiles[i+step];
        button.setAttribute('aria-label',(step<0?(pavaEnglish?'Move earlier':'Пересунути раніше'):(pavaEnglish?'Move later':'Пересунути далі'))+' · '+(i+1));
        return button;
      };
      item.append(img,arrow(-1),arrow(1));
      return item;
    }));
  }
  function move(from,to){
    if(from===to||to<0)return;
    const ids=savedTiles().map(photoId);
    ids.splice(to,0,...ids.splice(from,1));
    favorites=new Set(ids);
    draw();
    try{localStorage.setItem(favoritesKey,JSON.stringify(ids));}
    catch{status.textContent=pavaEnglish?'Order saved for this visit only':'Порядок збережено лише до оновлення сторінки';}
    if(onlySaved)filterGallery(less.style.display==='inline-flex');
    grid.children[to].querySelector('button:enabled')?.focus({preventScroll:true});
  }
  grid.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary||e.target.tagName!=='IMG')return;
    const item=e.target.parentElement;
    drag={item,x:e.clientX,y:e.clientY,id:e.pointerId,scroll:album.scrollTop};
    grid.setPointerCapture(e.pointerId);
  };
  grid.onpointermove=e=>{
    if(drag?.id!==e.pointerId)return;
    const {item,x,y}=drag;
    item.classList.add('moving');
    item.style.translate=(e.clientX-x)+'px '+(e.clientY-y+album.scrollTop-drag.scroll)+'px';
    if(e.clientY>album.getBoundingClientRect().bottom-44)album.scrollTop+=14;
    if(e.clientY<album.getBoundingClientRect().top+72)album.scrollTop-=14;
    const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('.album-grid>div');
    if(target!==drag.target){
      drag.target?.classList.remove('drop');
      drag.target=target;
      target?.classList.add('drop');
    }
  };
  grid.onpointerup=grid.onlostpointercapture=grid.onpointercancel=e=>{
    if(drag?.id!==e.pointerId)return;
    const {item,target}=drag;
    drag=null;
    item.style.translate='';
    item.classList.remove('moving');
    target?.classList.remove('drop');
    const items=[...grid.children];
    if(e.type==='pointerup')move(items.indexOf(item),items.indexOf(target));
  };
  function download(){
    const link=document.createElement('a');
    link.href=URL.createObjectURL(file);
    link.download=file.name;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),60000);
  }
  async function exportAlbum(){
    if(file)return download();
    const job=revision,tiles=savedTiles();
    save.disabled=true;
    status.textContent=pavaEnglish?'Creating collage…':'Створюємо колаж…';
    try{
      const canvas=document.createElement('canvas');
      const cols=Math.ceil(Math.sqrt(tiles.length)),rows=Math.ceil(tiles.length/cols);
      const w=Math.floor(2160/cols),h=Math.floor(w*1.25);
      canvas.width=w*cols+12;
      canvas.height=h*rows+12;
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#f1ebe1';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      for(const [i,tile] of tiles.entries()){
        const img=new Image();
        const orig=tile.querySelector('img');
        img.src=w>960?orig.src:'/photo/960/'+photoId(tile);
        try{await img.decode();}catch{img.src=orig.src;await img.decode();}
        if(job!==revision)return;
        const width=w-12,height=h-12;
        const scale=Math.max(width/img.width,height/img.height);
        const sw=width/scale,sh=height/scale;
        const focus=parseFloat(orig.style.getPropertyValue('--gallery-focus-y'))/100;
        const count=Math.min(cols,tiles.length-Math.floor(i/cols)*cols);
        ctx.drawImage(img,(img.width-sw)/2,(img.height-sh)*focus,sw,sh,
          12+(i%cols+(cols-count)/2)*w,12+Math.floor(i/cols)*h,width,height);
      }
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.94));
      if(job!==revision)return;
      if(!blob)throw Error();
      file=new File([blob],'PAVA.jpg',{type:'image/jpeg'});
      send.hidden=!navigator.canShare?.({files:[file]});
      status.textContent=pavaEnglish?'Collage ready · JPEG':'Колаж готовий · JPEG';
      download();
    }catch{
      if(job===revision)status.textContent=pavaEnglish?'Unable to create collage. Try again.':'Не вдалося зібрати колаж. Спробуй ще раз.';
    }finally{if(job===revision)save.disabled=false;}
  }
  organize.addEventListener('click',draw);
  album.addEventListener('close',()=>{revision++;file=null;});
  return draw;
}
const redrawAlbum=setupAlbum();
function updateFavouriteActions(){
  const count=savedTiles().length;
  shareSet.hidden=!count;
  compareSaved.hidden=count<2;
  organize.hidden=!count;
  galleryTools.hidden=!count&&activeFilters.hidden;
}
function prepareComparison(){
  const tiles=savedTiles();
  const pair=comparison.querySelector('.saved-pair');
  pair.replaceChildren();
  if(tiles.length<2)return;
  const indexes=[0,1];
  for(const side of indexes.keys()){
    const figure=document.createElement('figure');
    const image=new Image();
    const controls=document.createElement('figcaption');
    const counter=document.createElement('span');
    const position=side?(pavaEnglish?'Right':'Праворуч'):(pavaEnglish?'Left':'Ліворуч');
    counter.setAttribute('role','status');
    function render(){
      const tile=tiles[indexes[side]];
      const original=tile.querySelector('img');
      image.alt=original.alt;
      image.onerror=()=>{image.onerror=null;image.src=original.src;};
      image.src='/photo/'+(compactPhotos?640:960)+'/'+photoId(tile);
      counter.textContent=(indexes[side]+1)+' / '+tiles.length;
      counter.setAttribute('aria-label',position+': '+counter.textContent+' · '+image.alt);
    }
    function arrow(step,label){
      const button=makeButton('',()=>{
        // Keep the other side pinned and never show the same frame twice.
        do{
          indexes[side]=(indexes[side]+step+tiles.length)%tiles.length;
        }while(indexes[side]===indexes[1-side]);
        render();
      });
      setIcon(button,step<0?'prev':'next');
      button.setAttribute('aria-label',position+': '+label);
      return button;
    }
    figure.append(image);
    if(tiles.length>2){
      controls.append(arrow(-1,pavaEnglish?'Previous photo':'Попереднє фото'),counter,
        arrow(1,pavaEnglish?'Next photo':'Наступне фото'));
      figure.append(controls);
    }
    render();
    pair.append(figure);
  }
}
compareSaved.addEventListener('click',prepareComparison);
window.addEventListener('storage',event=>{
  if(event.key!==favoritesKey&&event.key!==null)return;
  // Read the latest list, not an older queued event from a background tab.
  favorites=readFavorites();
  for(const tile of allTiles){
    const heart=tile.querySelector('.tile-heart');
    if(heart&&heart.getAttribute('aria-pressed')!==String(favorites.has(photoId(tile))))updateHeart(heart,tile);
  }
  updateFavouriteActions();
  // Keep the viewed frame and navigation stable; closeLightbox reapplies filters.
  if(lightbox.classList.contains('is-open'))updateSaved();
  else if(onlySaved)filterGallery(less.style.display==='inline-flex');
  if(album.open)organize.hidden?album.close():redrawAlbum();
  if(comparison.open)compareSaved.hidden?comparison.close():prepareComparison();
});
const emptySelection=document.querySelector('#empty-selection');
emptySelection.setAttribute('aria-live','polite');
const emptyPrints=emptySelection.querySelector('span');
setIcon(emptyPrints,'heart');
function showEmptyPrints(){
  if(compactPhotos||emptyPrints.querySelector('img'))return;
  for(const tile of allTiles.slice(0,3)){
    const print=new Image();
    print.alt='';
    print.loading='lazy';
    print.src='/thumb/'+photoId(tile);
    emptyPrints.append(print);
  }
}
function filterGallery(expanded=false,before=tilePositions()){
  selection.hidden=!collection;
  selection.textContent=(pavaEnglish?'Collection · show all ×':'Добірка · показати всі ×');
  showActiveFilters();
  updateFavouriteActions();
  resume.hidden=!byFile.has(lastPhoto);
  chips.forEach(({chip,field,option})=>chip.setAttribute('aria-pressed',String(field.value===option.value)));
  savedFilter.setAttribute('aria-pressed',String(onlySaved));
  monoFilter.setAttribute('aria-pressed',String(monochrome));
  picksFilter.setAttribute('aria-pressed',String(curated));
  galleryTiles=allTiles.filter(t=>(!onlySaved||favorites.has(photoId(t)))&&(!monochrome||bwFiles.has(photoId(t))||t.dataset.mono==='true')&&(!curated||picks.has(photoId(t)))&&(!toneFilter.value||toneFilter.value===t.dataset.tone)&&(!genreFilter.value||genreFilter.value===t.dataset.genre));
  if(collection||onlySaved)galleryTiles=orderedTiles(collection||favorites).filter(t=>galleryTiles.includes(t));
  photoMode.disabled=!galleryTiles.length;
  const full=strip||galleryHost.classList.contains('contact-sheet');
  expanded=full||(expanded&&galleryTiles.length>6);
  const visible=expanded?galleryTiles:galleryTiles.slice(0,6);
  const shown=new Set(visible);
  visible.forEach(ensureTileControls);
  allTiles.forEach(t=>t.classList.toggle('tile-hidden',!shown.has(t)));
  const order=collection||onlySaved?[...galleryTiles,...allTiles.filter(t=>!galleryTiles.includes(t))]:allTiles;
  if(order.some((tile,i)=>galleryHost.children[i]!==tile))galleryHost.append(...order);
  more.style.display=galleryTiles.length>6&&!expanded?'inline-flex':'none';
  less.style.display=expanded&&!full?'inline-flex':'none';
  if(strip)galleryHost.scrollLeft=0;
  document.querySelector('#matches').textContent=galleryTiles.length?(pavaEnglish?'Photos: ':'Кадрів: ')+galleryTiles.length:(pavaEnglish?'No photos. Try another combination.':'Немає фото. Спробуй інше поєднання.');
  document.querySelector('#no-matches').hidden=galleryTiles.length>0||(onlySaved&&shareSet.hidden);
  if(onlySaved&&!galleryTiles.length)document.querySelector('#matches').textContent=(pavaEnglish?'No favourites match these filters. Tap ♡ while viewing a photo.':'Обраних кадрів за цими фільтрами немає. Натисни ♡ під час перегляду.');
  emptySelection.hidden=!(onlySaved&&shareSet.hidden);
  if(!emptySelection.hidden){
    document.querySelector('#matches').textContent='';
    showEmptyPrints();
  }
  animateLayout(before,visible);
}
emptySelection.querySelector('button').onclick=()=>{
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
    location.hash='gallery';filterButton.focus({preventScroll:true});
  });
  open.setAttribute('aria-label',(pavaEnglish?'View: ':'Переглянути: ')+name);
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
  const tile=galleryTiles[currentIndex];
  chooseExample(photoId(tile),tile.dataset.tone);
  closeLightbox();
  document.querySelector('.hero-actions a').click();
};
function bindTile(tile){
  const source=tile.querySelector('img');
  byFile.set(photoId(tile),tile);
  framePhoto(source);
  source.addEventListener('error',()=>{
    if(!source.src.includes('/images/gallery/')&&!source.src.includes('/media/'))return;
    const fallback=source.currentSrc!==source.src?source.src:'/photo/640/'+photoId(tile);
    source.parentElement.querySelector('source')?.remove();
    source.removeAttribute('srcset');
    source.src=fallback;
  },{once:true});
  const ready=()=>tile.classList.add('loaded');
  source.addEventListener('load',ready,{once:true});
  source.addEventListener('error',ready,{once:true});
  if(source.complete)ready();
}
// Keep every image available for sharing, but build the controls only once,
// when filtering or expanding the gallery actually reveals its tile.
function ensureTileControls(tile){
  if(tile.querySelector('.open-frame'))return;
  const source=tile.querySelector('img');
  const open=makeButton('',()=>openLightbox(tile));
  open.className='open-frame';
  open.setAttribute('aria-label',source.alt||(pavaEnglish?'Open gallery photo':'Відкрити фото галереї'));
  const heart=makeButton('',()=>{
    const index=galleryTiles.indexOf(tile);
    toggleFavorite(tile);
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
// Nothing to animate on first paint. Measuring every unfiltered tile here
// forces synchronous layout before the six visible portraits are selected.
filterGallery(false,null);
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
  if(!location.hash&&byFile.has(linkedPhoto)){
    history.replaceState(null,'',location.pathname+'#photo='+linkedPhoto);
  }
  const tile=location.hash.startsWith('#photo=')&&byFile.get(location.hash.slice(7));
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
  if(event.key==='Tab'&&lightbox.classList.contains('photo-only')){
    event.preventDefault();
    lightbox.classList.remove('photo-only');
    lightboxClose.focus();
    return;
  }
  trapLightboxFocus(event);
  if (event.key === 'Escape') closeLightbox();
  if(event.key==='+'||event.key==='='){
    setPlaying(false);
    zoom=Math.min(6,zoom+.5);
    paintZoom();
  }
  if(event.key==='-'){zoom=Math.max(1,zoom-.5);paintZoom();}
  if(event.key==='0')resetZoom();
  if(event.key==='f'&&!event.ctrlKey&&!event.metaKey&&!event.repeat)cleanView.click();
  if (event.key === 'ArrowLeft') navigateLightbox(-1);
  if (event.key === 'ArrowRight') navigateLightbox(1);
});
