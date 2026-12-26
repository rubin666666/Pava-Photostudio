const film=document.querySelector('.hero-film');
const pauseFilm=document.querySelector('.film-toggle');
const lightEffects=navigator.connection?.saveData||/2g/.test(navigator.connection?.effectiveType||'')||navigator.deviceMemory<=2;
document.documentElement.classList.toggle('light-effects',lightEffects);
let paused=prefersReducedMotion||lightEffects;
pauseFilm.hidden=!!paused;
pauseFilm.onclick=()=>{
  paused=!paused;
  film.parentElement.classList.toggle('paused',paused);
  setIcon(pauseFilm,paused?'play':'pause');
  pauseFilm.setAttribute('aria-label',paused?(pavaEnglish?'Resume background photos':'Продовжити зміну фото'):(pavaEnglish?'Pause background photos':'Призупинити зміну фото'));
};
if(!paused){
  const frames=['','4463','1184','1305'];
  const alternate=film.cloneNode(false);
  film.after(alternate);
  const mobile=matchMedia('(max-width:760px)');
  const source=name=>(mobile.matches?'/photo/960/':'/images/main/')+name;
  mobile.addEventListener('change',()=>{
    const image=document.querySelector('.hero-film.show-frame img');
    if(image)image.src=source(image.src.split('/').pop());
  });
  let visible=film;
  let frame=0;
  async function advance(){
    if(!paused&&!document.hidden&&scrollY<innerHeight){
      frame=(frame+1)%frames.length;
      const image=new Image();
      if(frame){
        image.fetchPriority='low';
        image.alt='';
        const name='IMG_'+frames[frame]+'.webp';
        image.src=source(name);
        try{await image.decode();}catch{setTimeout(advance,1000);return;}
      }
      if(!paused&&!document.hidden&&scrollY<innerHeight){
        visible.classList.remove('show-frame');
        if(frame){
          visible=visible===film?alternate:film;
          visible.replaceChildren(image);
          visible.classList.add('show-frame');
        }
      }
    }
    setTimeout(advance,8500);
  }
  setTimeout(advance,8500);
}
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
      media.srcset=(navigator.connection?.saveData||/2g/.test(navigator.connection?.effectiveType||'')?[320]:[320,640,960])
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
