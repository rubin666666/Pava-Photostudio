(() => {
  const backgrounds=[
    ['Білий','4103','4106','4037'],
    ['Чорний','4463','8592','1488'],
    ['Червоний','1184','5978','0485'],
    ['Коричневий','1298','1305','3514']
  ];
  const choices=[
    ['Фон',...backgrounds.map(row=>row[0])],
    ['Світло','М’яке','Контрастне','Бічне'],
    ['Колір','Кольоровий','Чорно-білий']
  ];
  const selected=[0,0,0];
  const image=el('art-image');
  let frame=0;
  const rows=choices.map(([title,...labels],index)=>{
    const group=document.createElement('fieldset');
    const legend=document.createElement('legend');
    legend.textContent=title;
    group.className='chip-row';
    group.append(legend);
    labels.forEach((label,i)=>{
      const button=makeButton(label,()=>{
        selected[index]=i;
        if(index===0)frame=0;
        render();
      });
      if(index===0)button.dataset.color=palette[i];
      group.append(button);
    });
    el('art-options').append(group);
    return group;
  });
  function describe(){
    return choices.map((row,i)=>row[0]+': '+row[1+selected[i]].toLowerCase()).join(', ');
  }
  function render(){
    rows.forEach((group,i)=>group.querySelectorAll('button').forEach((button,j)=>{
      button.setAttribute('aria-pressed',String(j===selected[i]));
    }));
    const id=backgrounds[selected[0]][frame+1];
    el('atelier').style.setProperty('--ambient',['#dacdc0','#322e38','#be2439','#b06a42'][selected[0]]);
    image.src='/photo/'+(navigator.connection?.saveData?320:innerWidth<650?640:960)+'/IMG_'+id+'.webp';
    image.alt=describe();
    image.style.filter=['brightness(1.06) contrast(.91)','contrast(1.32)','contrast(1.09)'][selected[1]]+' grayscale('+selected[2]+')';
    image.parentElement.classList.toggle('side-lit',selected[1]===2);
    el('art-index').textContent='0'+(frame+1)+' / 03';
  }
  document.querySelectorAll('.art-preview button').forEach((button,i)=>{
    button.onclick=()=>{frame=(frame+(i?1:2))%3;render();};
  });
  render();
  el('art-book').onclick=()=>{
    const notes=form.elements.notes;
    const line='Образ PAVA — '+describe()+' · '+image.src.split('/').pop();
    const other=notes.value.split('\n').filter(s=>!s.startsWith('Образ PAVA — ')).join('\n');
    const value=[other,line].filter(Boolean).join('\n');
    if(value.length>notes.maxLength)return notifyUser('Скороти коментар у бронюванні, щоб додати образ.',true);
    notes.value=value;
    document.querySelector('.hero-actions a').click();
  };

  const envelope=document.querySelector('.envelope');
  function openGift(open){
    envelope.setAttribute('aria-expanded',String(open));
    envelope.querySelector('.gift-front span').textContent=open?'Закрити конверт':'Відкрити конверт';
  }
  function refreshGift(){
    const who=el('gift-name').value.trim();
    const duration=el('gift-time').value;
    el('gift-who').textContent=who||'Для тебе';
    el('gift-duration').textContent=duration;
    const text='Хочу замовити сертифікат PAVA на '+duration+(who?'. Отримувач: '+who:'');
    el('gift-order').href='https://t.me/pavaphoto?text='+encodeURIComponent(text);
  }
  envelope.onclick=()=>openGift(envelope.getAttribute('aria-expanded')!=='true');
  for(const input of [el('gift-name'),el('gift-time')]){
    input.oninput=()=>{refreshGift();openGift(true);};
  }
  refreshGift();
  const observer=new IntersectionObserver(entries=>{
    for(const entry of entries)if(entry.isIntersecting){
      entry.target.classList.add('developed');
      observer.unobserve(entry.target);
    }
  });
  document.querySelectorAll('.spread').forEach(section=>observer.observe(section));
  const dock=document.querySelector('.dock');
  const hero=document.querySelector('.hero');
  const desktop=matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
  if(desktop.matches&&!document.documentElement.classList.contains('light-effects')){
    hero.addEventListener('pointermove',event=>{
      if(!desktop.matches||hero.classList.contains('paused'))return;
      hero.style.setProperty('--dx',(event.clientX/innerWidth-.5)*14+'px');
      hero.style.setProperty('--dy',(event.clientY/innerHeight-.5)*10+'px');
    });
    hero.onpointerleave=()=>{
      hero.style.removeProperty('--dx');
      hero.style.removeProperty('--dy');
    };
    document.querySelectorAll('.hero-actions a,.price-cta,#art-book').forEach(link=>{
      link.onpointermove=e=>{
        if(!desktop.matches)return;
        const r=link.getBoundingClientRect();
        link.style.translate=(e.clientX-r.left-r.width/2)*.05+'px '+(e.clientY-r.top-r.height/2)*.12+'px';
      };
      link.onpointerleave=link.onblur=()=>link.style.removeProperty('translate');
    });
  }
  const sync=()=>{
    dock.classList.toggle('visible',document.querySelector('.hero').getBoundingClientRect().bottom<80);
    const active=[...dock.children].filter(a=>document.querySelector(a.hash)?.getBoundingClientRect().top<=160)
      .sort((a,b)=>document.querySelector(b.hash).offsetTop-document.querySelector(a.hash).offsetTop)[0];
    for(const a of dock.children)a.classList.toggle('current',a===active);
  };
  addEventListener('scroll',sync,{passive:true});
  addEventListener('resize',sync);
  sync();
})();
