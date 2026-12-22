const galleryHost=document.querySelector('#studio-gallery');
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
let onlySaved=false, strip=false;
for(const field of [toneFilter,genreFilter]){
  const group=document.createElement('div');
  group.className='chip-row';
  group.setAttribute('role','group');
  group.setAttribute('aria-label',field.getAttribute('aria-label'));
  for(const option of field.options){
    const chip=makeButton(option.text,()=>{field.value=option.value;filterGallery();});
    if(field===toneFilter)chip.dataset.color=option.value;
    chips.push({chip,field,option});
    group.append(chip);
  }
  field.hidden=true;
  field.after(group);
}
const savedFilter=makeButton('♡ Обране',()=>{onlySaved=!onlySaved;filterGallery();});
const stripFilter=makeButton('Фотоплівка',()=>{
  strip=!strip;
  galleryHost.classList.toggle('filmstrip',strip);
  filterGallery();
});
const filterTools=document.createElement('div');
filterTools.className='chip-row';
filterTools.append(savedFilter,stripFilter,document.querySelector('#matches'));
filters.append(filterTools);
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
  <div class="gallery-lightbox-dialog" role="dialog" aria-modal="true" aria-label="Перегляд фото">
    <button class="gallery-lightbox-close" type="button" aria-label="Закрити">×</button>
    <button class="gallery-lightbox-prev" type="button" aria-label="Попереднє фото">&#8249;</button>
    <button class="gallery-lightbox-next" type="button" aria-label="Наступне фото">&#8250;</button>
    <div class="gallery-lightbox-preview" id="gallery-lightbox-preview">
      <img class="gallery-lightbox-image" id="gallery-lightbox-image" alt="" />
    </div>
    <div class="gallery-lightbox-count" id="gallery-lightbox-count" aria-live="polite"></div>
  </div>
`;
lightbox.inert=true;
document.body.appendChild(lightbox);
const toolsBar=document.createElement('div');
toolsBar.className='viewer-tools';
toolsBar.innerHTML='<div id="thumbs"></div><div><button id="share-photo">Поділитися</button><button id="book-photo">Хочу таку фотосесію</button></div>';
lightbox.firstElementChild.append(toolsBar);
const thumbs=toolsBar.querySelector('#thumbs');
const photoId=tile=>tile.querySelector('img').getAttribute('src').split('/').pop();
const savePhoto=makeButton('♡',()=>{
  const key=photoId(galleryTiles[currentIndex]);
  const saved=favorites.has(key);
  if(saved)favorites.delete(key);else favorites.add(key);
  updateSaved();
  try{
    localStorage.setItem('pava-favorites',JSON.stringify([...favorites]));
    notifyUser(saved?'Видалено з обраного':'Додано до обраного');
  }catch{notifyUser('Обране збережено лише до оновлення сторінки');}
});
savePhoto.className='save-photo';
lightbox.firstElementChild.append(savePhoto);
function updateSaved(){
  const saved=favorites.has(photoId(galleryTiles[currentIndex]));
  savePhoto.textContent=saved?'♥':'♡';
  savePhoto.setAttribute('aria-pressed',String(saved));
  savePhoto.setAttribute('aria-label',saved?'Вилучити з обраного':'Додати до обраного');
}

const lightboxPreview = document.getElementById('gallery-lightbox-preview');
const lightboxImage = document.getElementById('gallery-lightbox-image');
const lightboxClose = lightbox.querySelector('.gallery-lightbox-close');
const lightboxPrev = lightbox.querySelector('.gallery-lightbox-prev');
const lightboxNext = lightbox.querySelector('.gallery-lightbox-next');
const lightboxCount = lightbox.querySelector('#gallery-lightbox-count');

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
  window.clearTimeout(lightboxTransitionTimer);
  lightbox.inert=true;
  lightbox.classList.remove('is-open');
  document.body.classList.remove('no-scroll');
  lightbox.setAttribute('aria-hidden', 'true');
  const position=galleryHost.scrollLeft;
  filterGallery(less.style.display==='inline-flex');
  if(strip)galleryHost.scrollLeft=position;
  (lastFocusedTile?.offsetWidth ? lastFocusedTile : savedFilter).focus({preventScroll:true});
  if(location.hash.startsWith('#photo=')) history.replaceState(null,'','#gallery');
};

const renderLightboxTile = (tile) => {
  resetZoom();
  [...thumbs.children].forEach((el,i)=>el.setAttribute('aria-pressed',String(i===currentIndex)));
  const active=thumbs.children[currentIndex];
  thumbs.scrollLeft=active.offsetLeft-thumbs.clientWidth/2+active.offsetWidth/2;
  const next=galleryTiles[(currentIndex+1)%galleryTiles.length];
  if(!navigator.connection?.saveData) (new Image()).src=next.querySelector('img').src;
  const tileVariantClass = Array.from(tile.classList).find((className) => /^tile-\d+$/.test(className));
  const isPhotoTile = tile.classList.contains('photo-tile');
  const tileImageElement = tile.querySelector('img');
  const tileImageUrl = tileImageElement?.currentSrc || tileImageElement?.getAttribute('src') || '';
  lightboxPreview.className = 'gallery-lightbox-preview';
  lightboxPreview.style.backgroundImage = 'none';

  if (tileVariantClass && !isPhotoTile) {
    lightboxPreview.classList.add(tileVariantClass);
  }

  if (isPhotoTile && tileImageUrl && lightboxImage) {
    lightboxImage.src = tileImageUrl;
    lightbox.style.setProperty('--current-photo','url("'+tileImageElement.src+'")');
    updateSaved();
    lightboxImage.alt = tileImageElement?.alt || 'Фото галереї';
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
  lastFocusedTile = tile;
  lightbox.inert=false;
  thumbs.replaceChildren(...galleryTiles.map((entry,i)=>{
    const button=document.createElement('button');
    button.setAttribute('aria-label','Кадр '+(i+1));
    const image=new Image();
    image.src='/thumb/'+photoId(entry);
    image.loading='lazy';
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
};

const navigateLightbox = (dir) => {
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
lightboxPreview.addEventListener('touchend',e=>{
  const g=gesture;gesture=null;
  if(!g||g.d||zoom>1)return;
  const dx=e.changedTouches[0].clientX-g.x,dy=e.changedTouches[0].clientY-g.y;
  if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)) navigateLightbox(dx<0?1:-1);
  else if(dy>80) closeLightbox();
});
lightboxPreview.ondblclick=()=>{if(zoom>1)resetZoom();else{zoom=2;paintZoom();}};
function filterGallery(expanded=false){
  chips.forEach(({chip,field,option})=>chip.setAttribute('aria-pressed',String(field.value===option.value)));
  savedFilter.setAttribute('aria-pressed',String(onlySaved));
  stripFilter.setAttribute('aria-pressed',String(strip));
  galleryTiles=allTiles.filter(t=>(!onlySaved||favorites.has(photoId(t)))&&(!toneFilter.value||toneFilter.value===t.dataset.tone)&&(!genreFilter.value||genreFilter.value===t.dataset.genre));
  const previous=new Map(allTiles.filter(t=>t.offsetWidth).map(t=>[t,t.getBoundingClientRect()]));
  allTiles.forEach(t=>t.classList.toggle('saved',favorites.has(photoId(t))));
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
  document.querySelector('#matches').textContent=galleryTiles.length?'Кадрів: '+galleryTiles.length:'Немає фото. Спробуй інше поєднання.';
  if(onlySaved&&!galleryTiles.length)document.querySelector('#matches').textContent='Обраних кадрів за цими фільтрами немає. Натисни ♡ під час перегляду.';
}
more.onclick=()=>{filterGallery(true);galleryTiles[6]?.focus({preventScroll:true});};
less.onclick=()=>{filterGallery();more.focus();};
toneFilter.onchange=genreFilter.onchange=()=>filterGallery();
document.querySelectorAll('.bg-item').forEach((el,i)=>{
  const button=document.createElement('button');
  button.textContent='Переглянути →';
  button.setAttribute('aria-label','Галерея: '+el.querySelector('h3').textContent);
  el.lastElementChild.append(button);
  el.onclick=()=>{onlySaved=false;toneFilter.value=palette[i];genreFilter.value='';filterGallery();location.hash='gallery';chips[i+1].chip.focus({preventScroll:true});};
});
document.querySelector('#share-photo').onclick=async e=>{
  const btn=e.currentTarget;
  const url=location.origin+'/#photo='+photoId(galleryTiles[currentIndex]);
  try{
    if(navigator.share)await navigator.share({title:'PAVA',url});
    else{await navigator.clipboard.writeText(url);btn.textContent='Скопійовано';setTimeout(()=>btn.textContent='Поділитися',1800);}
  }catch(err){if(err.name!=='AbortError')studioDialog('Посилання на кадр',url);}
};
document.querySelector('#book-photo').onclick=()=>{
  const notes=document.querySelector('[name=notes]');
  notes.value=(notes.value+'\nПриклад: '+photoId(galleryTiles[currentIndex])).trim().slice(0,500);
  closeLightbox();
  document.querySelector('.hero-actions a').click();
};
function bindTile(tile){
  const source=tile.querySelector('img');
  const ready=()=>tile.classList.add('loaded');
  source.addEventListener('load',ready,{once:true});
  source.addEventListener('error',ready,{once:true});
  if(source.complete)ready();
  tile.setAttribute('role', 'button');
  tile.setAttribute('tabindex', '0');
  tile.setAttribute('aria-label', tile.querySelector('img')?.alt || 'Відкрити фото галереї');

  tile.addEventListener('click', () => openLightbox(tile));
  tile.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openLightbox(tile);
    }
  });
}
allTiles.forEach(bindTile);
filterGallery();
function sharedPhoto(){
  const tile=allTiles.find(t=>location.hash==='#photo='+photoId(t));
  if(tile){onlySaved=false;toneFilter.value=genreFilter.value='';filterGallery();openLightbox(tile);}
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
  if (event.key === 'ArrowLeft') navigateLightbox(-1);
  if (event.key === 'ArrowRight') navigateLightbox(1);
});
