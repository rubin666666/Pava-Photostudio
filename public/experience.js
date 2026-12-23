(() => {
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const slow=document.documentElement.classList.contains('light-effects');
  const $=s=>document.querySelector(s);
  const home=!!$('#quiz-panel');
  if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
  // Send only fixed event names. Never collect paths, inputs or exception strings.
  const sent=new Set();
  function signal(name){
    if(window.self!==window.top||sent.has(name)||navigator.doNotTrack==='1')return;
    sent.add(name);
    fetch('/api/public-event/'+name,{method:'POST',keepalive:true,referrerPolicy:'no-referrer',credentials:'omit'}).catch(()=>{});
  }
  window.addEventListener('error',e=>signal(e.target instanceof HTMLImageElement?'image-error':'script-error'),true);
  window.addEventListener('unhandledrejection',()=>signal('script-error'));
  if(!home){signal(document.documentElement.lang==='en'?'english':'ideas');return;}
  const reveal=new IntersectionObserver(entries=>{
    for(const entry of entries)if(entry.isIntersecting){
      entry.target.classList.add('in-frame');
      reveal.unobserve(entry.target);
    }
  });
  document.querySelectorAll('.main-page h2:not(.sr-heading)').forEach(title=>{
    if(title.children.length)return;
    const words=title.textContent.trim().split(/\s+/);
    title.replaceChildren();
    words.forEach((word,i)=>{
      const span=document.createElement('span');
      span.textContent=word;
      span.style.setProperty('--word',i);
      if(/^(кадр|фони|фотосесію|дзеркала)$/i.test(word))span.className='ink';
      title.append(i?' ':'',span);
    });
    reveal.observe(title);
  });
  document.querySelectorAll('#studio-gallery .tile,.art-preview').forEach(tile=>reveal.observe(tile));
  if(slow)document.querySelectorAll('#studio-gallery source').forEach(source=>{
    const id=source.nextElementSibling.getAttribute('src').split('/').pop();
    source.srcset='/photo/320/'+id;
  });
  try{
    if(!slow&&!sessionStorage.getItem('pava-intro')&&!location.hash&&!location.search&&!reduced.matches){
      document.body.classList.add('first-visit');
      sessionStorage.setItem('pava-intro','1');
    }
  }catch{}
  document.addEventListener('click',event=>{
    if(event.target.closest('a[href="#gallery"]'))signal('gallery');
    if(event.target.closest('#footer-contacts a'))signal('contact');
  });
  const questions=[
    ['Для кого зйомка?','Для мене','Для двох','Для родини','З улюбленцем'],
    ['Який настрій ближчий?','Спокій','Драма','Рух'],
    ['Які відтінки подобаються?','Світлі','Темні','Червоні','Теплі'],
    ['Скільки образів плануєш?','Один','Два','Три й більше'],
    ['Уже доводилось зніматися?','Це вперше','Маю досвід']
  ];
  const panel=$('#quiz-panel');
  const answers=[];
  const button=(label,action)=>{
    const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=action;return b;
  };
  function draw(focus){
    const index=answers.length;
    const title=document.createElement('h3');
    title.tabIndex=-1;
    panel.replaceChildren(title);
    if(index<questions.length){
      const [q,...opts]=questions[index];
      title.textContent=(index+1)+' / 5 · '+q;
      for(const [i,label] of opts.entries())panel.append(button(label,()=>{answers.push(i);draw(true);}));
    }else{
      const [who,mood,tone,looks,experience]=answers;
      const duration=Math.min(120,30+looks*30+(who>0?30:0)+(experience===0?30:0));
      const light=['м’яке','контрастне','бічне'][mood];
      const names=['білий','чорний','червоний','коричневий'];
      title.textContent=duration+' хв · '+names[tone]+' фон · '+light+' світло';
      const p=document.createElement('p');
      p.textContent=['Почни з портрета біля дзеркала.','Станьте плечем до плеча й поверніться одне до одного.','Почніть зі спільної гри, поки діти ще не втомилися.','Візьми знайому іграшку й попередь студію про тварину.'][who]+' '+['Дай собі час звикнути до камери.','Залиши кілька хвилин на імпровізацію.'][experience];
      panel.append(p);
      const sample=document.createElement('div');sample.className='samples';
      const ids=[['4103','0565','3514','9506'][who],['4037','4463','1184','1298'][tone],['0243','1488','5978'][mood]];
      for(const id of ids){
        const a=document.createElement('a');
        a.href='#photo=IMG_'+id+'.webp';
        const img=new Image();
        img.src='/photo/320/IMG_'+id+'.webp';
        img.alt=$('#studio-gallery img[src$="IMG_'+id+'.webp"]').alt;
        a.append(img);sample.append(a);
      }
      panel.append(sample,button('Спробувати ще раз',()=>{answers.length=0;draw(true);}));
      signal('quiz');
    }
    if(index)panel.append(button('← Назад',()=>{answers.pop();draw(true);}));
    if(focus)title.focus();
  }
  draw(false);

  const frame=$('.split-frame');
  const comparison=$('.compare-controls');
  const mode=button('Порівняти світло',()=>{
    const enabled=frame.classList.toggle('lighting');
    const [first,second]=frame.querySelectorAll('img');
    if(enabled){
      second.src=first.src;
      second.alt=first.alt+' · імітація контрастного світла';
    }else comparison.querySelector('select').dispatchEvent(new Event('change'));
    comparison.querySelectorAll('select').forEach(select=>select.disabled=enabled);
    mode.textContent=enabled?'Порівняти фони':'Порівняти світло';
    note.textContent=enabled?'Ліворуч — оригінал, праворуч — імітація контрастного світла.':'Обери два фони й посунь межу між кадрами.';
  });
  const note=$('#compare .section-text');
  comparison.after(mode);mode.className='lighting-switch';

  const ribbon=$('.ribbon');
  const pause=$('#ribbon-pause');
  let playing=!reduced.matches&&!slow,inside=false,direction=1,offset=0,previous=0;
  function tick(time){
    if(inside&&playing&&!document.hidden&&!ribbon.matches(':hover,:focus-within')){
      const limit=ribbon.scrollWidth-ribbon.clientWidth;
      if(limit>0){
        offset=Math.min(limit,Math.max(0,offset+direction*Math.min(50,time-previous)*.022));
        ribbon.scrollLeft=offset;
        if(offset>=limit||offset<=0)direction*=-1;
      }
    }
    previous=time;
    if(inside&&playing)requestAnimationFrame(tick);
  }
  const update=()=>{pause.textContent=playing?'Призупинити':'Запустити стрічку';};
  update();
  pause.onclick=()=>{playing=!playing;offset=ribbon.scrollLeft;update();if(inside&&playing)requestAnimationFrame(tick);};
  for(const name of ['pointerdown','wheel','focusin'])ribbon.addEventListener(name,()=>{playing=false;update();},{passive:true});
  new IntersectionObserver(([entry])=>{
    inside=entry.isIntersecting;
    if(inside&&playing)requestAnimationFrame(tick);
  }).observe(ribbon);

  const sections=[...document.querySelectorAll('.main-page>section')];
  const tint=new IntersectionObserver(entries=>{
    for(const e of entries)if(e.isIntersecting)document.body.dataset.mood=['gallery','atelier','reviews','quiz'].includes(e.target.id)?'wine':'coal';
  },{rootMargin:'-28% 0px -28% 0px'});
  sections.forEach(section=>tint.observe(section));
})();
