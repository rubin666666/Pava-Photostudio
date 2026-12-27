(() => {
  const backgrounds=[
    [(pavaEnglish?'White':'Білий'),'4103','4106','4037'],
    [(pavaEnglish?'Black':'Чорний'),'4463','8592','1488'],
    [(pavaEnglish?'Red':'Червоний'),'1184','5978','0485'],
    [(pavaEnglish?'Brown':'Коричневий'),'1298','1305','3514']
  ];
  const choices=[
    [(pavaEnglish?'Backdrop':'Фон'),...backgrounds.map(row=>row[0])],
    [(pavaEnglish?'Lighting':'Світло'),(pavaEnglish?'Soft':'М’яке'),(pavaEnglish?'High contrast':'Контрастне'),(pavaEnglish?'Side':'Бічне')],
    [(pavaEnglish?'Colour':'Колір'),(pavaEnglish?'Colour':'Кольоровий'),(pavaEnglish?'Black and white':'Чорно-білий')]
  ];
  const selected=[0,0,0];
  const image=el('art-image');
  image.loading='lazy';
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
    image.src='/photo/'+(lightEffects?320:innerWidth<650?640:960)+'/IMG_'+id+'.webp';
    image.alt=describe();
    image.style.filter=['brightness(1.06) contrast(.91)','contrast(1.32)','contrast(1.09)'][selected[1]]+' grayscale('+selected[2]+')';
    image.parentElement.classList.toggle('side-lit',selected[1]===2);
    el('art-index').textContent='0'+(frame+1)+' / 03';
  }
  document.querySelectorAll('.art-preview button').forEach((button,i)=>{
    button.onclick=()=>{frame=(frame+(i?1:2))%3;render();};
  });
  render();

  // Keep the split and lighting tools as the source of truth for the two images.
  document.addEventListener('DOMContentLoaded',()=>{
    const comparison=el('compare');
    const controls=comparison.querySelector('.compare-controls');
    const [left,right]=controls.querySelectorAll('select');
    const frame=comparison.querySelector('.split-frame');
    const divider=frame.querySelector('input');
    const lighting=comparison.querySelector('.lighting-switch');
    const note=comparison.querySelector('.section-text');
    const pairHint=note.textContent;
    const grid=document.createElement('div');
    grid.id='backdrop-grid';
    grid.hidden=true;
    grid.setAttribute('role','group');
    grid.setAttribute('aria-label',pavaEnglish?'Choose two backdrops':'Обери два фони');
    note.setAttribute('role','status');
    const toggle=makeButton(pavaEnglish?'All four backdrops':'Усі чотири фони',()=>showAll(grid.hidden));
    toggle.className='backdrop-toggle';
    toggle.setAttribute('aria-controls',grid.id);
    toggle.setAttribute('aria-expanded','false');
    const actions=document.createElement('div');
    actions.className='compare-actions';
    controls.after(actions);
    actions.append(toggle,lighting);
    frame.after(grid);
    let first=null;
    function showAll(all){
      if(frame.classList.contains('lighting'))lighting.click();
      grid.hidden=!all;
      controls.hidden=frame.hidden=lighting.hidden=all;
      first=null;
      for(const tile of grid.children)tile.setAttribute('aria-pressed','false');
      toggle.setAttribute('aria-expanded',String(all));
      toggle.textContent=all?(pavaEnglish?'Back to the slider':'Назад до повзунка'):(pavaEnglish?'All four backdrops':'Усі чотири фони');
      note.textContent=all?(pavaEnglish?'Pick two photos to compare them side by side.':'Обери два кадри, щоб порівняти їх повзунком.'):pairHint;
    }
    document.querySelectorAll('.bg-item').forEach((item,index)=>{
      const name=item.querySelector('h3').textContent;
      const photo=new Image();
      photo.alt='';
      photo.loading='lazy';
      photo.decoding='async';
      photo.src='/photo/'+(lightEffects?320:640)+'/'+item.querySelector('img').src.split('/').pop();
      const tile=makeButton(name,()=>{
        if(first===index){showAll(true);return;}
        if(first===null){
          first=index;
          tile.setAttribute('aria-pressed','true');
          note.textContent=name+(pavaEnglish?' selected. Choose another backdrop.':' обрано. Вибери другий фон.');
          return;
        }
        // A previous pair may have disabled one of these options.
        left.value=String(first);
        right.value=String(index);
        left.dispatchEvent(new Event('change'));
        divider.value='50';
        divider.dispatchEvent(new Event('input'));
        showAll(false);
        divider.focus();
      });
      tile.prepend(photo);
      tile.setAttribute('aria-pressed','false');
      grid.append(tile);
    });
  });

  el('art-book').onclick=()=>{
    const notes=form.elements.notes;
    const line=(pavaEnglish?'PAVA look — ':'Образ PAVA — ')+describe()+' · '+image.src.split('/').pop();
    const other=notes.value.split('\n').filter(s=>!s.startsWith((pavaEnglish?'PAVA look — ':'Образ PAVA — '))).join('\n');
    const value=[other,line].filter(Boolean).join('\n');
    if(value.length>notes.maxLength)return notifyUser((pavaEnglish?'Shorten your booking notes to add this look.':'Скороти коментар у бронюванні, щоб додати образ.'),true);
    notes.value=value;
    document.querySelector('.hero-actions a').click();
  };

  const envelope=document.querySelector('.envelope');
  function openGift(open){
    envelope.setAttribute('aria-expanded',String(open));
    envelope.querySelector('.gift-front span').textContent=open?(pavaEnglish?'Close envelope':'Закрити конверт'):(pavaEnglish?'Open envelope':'Відкрити конверт');
  }
  function refreshGift(){
    const who=el('gift-name').value.trim();
    const duration=el('gift-time').value;
    el('gift-who').textContent=who||(pavaEnglish?'For you':'Для тебе');
    el('gift-who').classList.toggle('long-name',who.length>19);
    el('gift-duration').textContent=duration;
    const text=(pavaEnglish?'I’d like to order a PAVA gift certificate for ':'Хочу замовити сертифікат PAVA на ')+duration+(who?(pavaEnglish?'. Recipient: ':'. Отримувач: ')+who:'');
    el('gift-order').href='https://t.me/pavaphoto?text='+encodeURIComponent(text);
  }
  envelope.onclick=()=>openGift(envelope.getAttribute('aria-expanded')!=='true');
  for(const input of [el('gift-name'),el('gift-time')]){
    input.oninput=()=>{refreshGift();openGift(true);};
  }
  refreshGift();
  const dock=document.querySelector('.dock');
  const hero=document.querySelector('.hero');
  const footer=document.querySelector('.footer');
  function addCopyButton(source,value,label,confirmation){
    let reset;
    const button=makeButton('',async()=>{
      try{
        await navigator.clipboard.writeText(value);
      }catch{
        return studioDialog(label,value);
      }
      notifyUser(confirmation);
      button.classList.add('copied');
      clearTimeout(reset);
      reset=setTimeout(()=>button.classList.remove('copied'),2200);
    });
    button.className='copy-contact';
    button.title=label;
    button.setAttribute('aria-label',label);
    button.innerHTML=`<svg class="line-icon" aria-hidden="true" viewBox="0 0 24 24">
      <path d="M9 8h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2V9q0-1 1-1M5 15a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2"/>
      <path d="m4 12 5 5L20 6"/>
    </svg>`;
    source.after(button);
  }
  const phone=footer.querySelector('a[href^="tel:"]');
  const address=footer.querySelector('address');
  addCopyButton(phone,phone.getAttribute('href').slice(4),
    pavaEnglish?'Copy phone number':'Скопіювати номер телефону',pavaEnglish?'Phone number copied':'Номер телефону скопійовано');
  addCopyButton(address,address.innerText.trim().replace(/\s*\n\s*/g,', '),
    pavaEnglish?'Copy address':'Скопіювати адресу',pavaEnglish?'Address copied':'Адресу скопійовано');
  const mobile=matchMedia('(max-width:900px)');
  const links=[...dock.children].filter(a=>!a.hasAttribute('data-open-booking'));
  const sync=()=>{
    const visible=mobile.matches&&hero.getBoundingClientRect().bottom<80&&footer.getBoundingClientRect().top>innerHeight-80;
    dock.classList.toggle('visible',visible);
    if(!visible)return;
    const active=links.filter(a=>document.querySelector(a.hash)?.getBoundingClientRect().top<=160)
      .sort((a,b)=>document.querySelector(b.hash).offsetTop-document.querySelector(a.hash).offsetTop)[0];
    for(const a of dock.children)a.classList.toggle('current',a===active);
  };
  addEventListener('scroll',sync,{passive:true});
  addEventListener('resize',sync);
  new ResizeObserver(sync).observe(document.body);
  sync();
})();
