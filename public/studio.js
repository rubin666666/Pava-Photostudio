const film=document.querySelector('.hero-film');
const pauseFilm=document.querySelector('.film-toggle');
let paused=prefersReducedMotion||navigator.connection?.saveData;
pauseFilm.hidden=!!paused;
pauseFilm.onclick=()=>{
  paused=!paused;
  film.parentElement.classList.toggle('paused',paused);
  pauseFilm.textContent=paused?'▷':'Ⅱ';
  pauseFilm.setAttribute('aria-label',paused?'Продовжити зміну фото':'Призупинити зміну фото');
};
if(!paused){
  const image=new Image();
  image.src='images/gallery/IMG_4463.webp';
  image.decode().then(()=>{
    film.style.backgroundImage='url('+image.src+')';
    setInterval(()=>{
      if(!paused&&!document.hidden&&scrollY<innerHeight)film.classList.toggle('show-frame');
    },8500);
  }).catch(()=>{pauseFilm.hidden=true;});
}
fetch('/api/view',{method:'POST'}).catch(()=>{});
async function loadStudio(){
  const response=await fetch('/api/studio',{signal:AbortSignal.timeout(8000)});
  const data=await response.json();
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
    document.querySelector('.nav-links a[href="#reviews"]').hidden=!data.reviews.length;
  }
  for(const item of data.media){
    const media=document.createElement(item.kind==='tour'?'video':'img');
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
  if(data.media.length&&!lightbox.classList.contains('is-open')){
    filterGallery(less.style.display==='inline-flex');
    sharedPhoto();
  }
}
loadStudio().catch(()=>console.warn('Використано базовий вміст студії')).finally(initReviews);
