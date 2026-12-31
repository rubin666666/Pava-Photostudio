(() => {
  // A phone keyboard may resize only the visual viewport, leaving dvh unchanged.
  const viewport=window.visualViewport;
  if(viewport){
    let panel,frame;
    function fitForm(){
      frame=0;
      const field=document.activeElement;
      // Ignore browser toolbar changes and leave pinch zoom to the browser.
      const next=viewport.scale===1 && innerHeight-viewport.height>80
        ? field?.closest('#booking-modal.is-open,#gift-window[open]') : null;
      if(panel && panel!==next){
        panel.classList.remove('keyboard-open');
        panel.style.removeProperty('--visible-top');
        panel.style.removeProperty('--visible-height');
      }
      panel=next;
      if(!panel)return;
      panel.style.setProperty('--visible-top',viewport.offsetTop+'px');
      panel.style.setProperty('--visible-height',viewport.height+'px');
      panel.classList.add('keyboard-open');
      if(!field.matches('input,textarea,select'))return;
      const scroller=field.closest('.booking-modal-dialog,#gift-window');
      const rect=field.getBoundingClientRect();
      const bounds=scroller.getBoundingClientRect();
      if(rect.bottom>bounds.bottom-8 || rect.top<bounds.top+8)
        scroller.scrollTop+=(rect.top+rect.bottom-bounds.top-bounds.bottom)/2;
    }
    function scheduleFit(){
      if(!frame)frame=requestAnimationFrame(fitForm);
    }
    viewport.addEventListener('resize',scheduleFit);
    viewport.addEventListener('scroll',scheduleFit);
    document.addEventListener('focusin',scheduleFit);
  }

  el('atelier-window').addEventListener('pava:prepare',()=>{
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

    el('art-book').onclick=()=>{
      const notes=form.elements.notes;
      const line=(pavaEnglish?'PAVA look — ':'Образ PAVA — ')+describe().split(', ').slice(1).join(', ');
      const other=notes.value.split('\n').filter(s=>!s.startsWith((pavaEnglish?'PAVA look — ':'Образ PAVA — '))).join('\n');
      const value=[other,line].filter(Boolean).join('\n');
      if(value.length>notes.maxLength)return notifyUser((pavaEnglish?'Shorten your booking notes to add this look.':'Скороти коментар у бронюванні, щоб додати образ.'),true);
      notes.value=value;
      chooseExample(image.src.split('/').pop(),palette[selected[0]]);
      document.querySelector('.hero-actions a').click();
    };
  },{once:true});

  el('compare-window').addEventListener('pava:prepare',()=>{
    const frame=document.querySelector('.split-frame');
    const controls=document.querySelector('.compare-controls');
    const compareSize=lightEffects?320:matchMedia('(max-width:600px)').matches?640:960;
    const photos=Array.from(document.querySelectorAll('.bg-item img'),img=>
      '/photo/'+compareSize+'/'+img.src.split('/').pop());
    const labels=[...document.querySelectorAll('.bg-item h3')];
    const pickers=[0,1].map(i=>{
      const select=document.createElement('select');
      select.setAttribute('aria-label',i?(pavaEnglish?'Right backdrop':'Правий фон'):(pavaEnglish?'Left backdrop':'Лівий фон'));
      labels.forEach((label,n)=>select.add(new Option(label.textContent,n)));
      select.value=String(i*2);
      controls.append(select);
      return select;
    });
    function setFrames(){
      pickers.forEach((picker,i)=>{
        const image=frame.children[i],n=picker.selectedIndex;
        image.alt=labels[n].textContent;
        image.src=photos[n];
        [...picker.options].forEach(option=>option.disabled=option.value===pickers[1-i].value);
      });
    }
    pickers.forEach(p=>p.onchange=setFrames);
    setFrames();
    const divider=frame.querySelector('input');
    divider.oninput=()=>{
      const left=Number(divider.value);
      frame.style.setProperty('--split',left+'%');
      divider.setAttribute('aria-valuetext',pavaEnglish
        ? 'Left '+left+'%, right '+(100-left)+'%'
        : 'Ліворуч '+left+'%, праворуч '+(100-left)+'%');
    };
    divider.oninput();

    const lighting=makeButton((pavaEnglish?'Compare lighting':'Порівняти світло'),()=>{
      const enabled=frame.classList.toggle('lighting');
      const [first,second]=frame.querySelectorAll('img');
      if(enabled){
        second.src=first.src;
        second.alt=first.alt+(pavaEnglish?' · simulated high contrast':' · імітація контрастного світла');
      }else setFrames();
      pickers.forEach(select=>select.disabled=enabled);
      lighting.textContent=enabled?(pavaEnglish?'Compare backdrops':'Порівняти фони'):(pavaEnglish?'Compare lighting':'Порівняти світло');
      note.textContent=enabled?(pavaEnglish?'Original on the left, simulated high contrast on the right.':'Ліворуч — оригінал, праворуч — імітація контрастного світла.'):(pavaEnglish?'Choose two backdrops and drag the divider between the photos.':'Обери два фони й посунь межу між кадрами.');
    });
    const note=el('compare').querySelector('.section-text');
    lighting.className='lighting-switch';

    const [left,right]=pickers;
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
  },{once:true});

  const dock=document.querySelector('.dock');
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
  const addressText=Array.from(address.childNodes,node=>node.nodeName==='BR'?', ':node.textContent).join('').trim();
  addCopyButton(address,addressText,
    pavaEnglish?'Copy address':'Скопіювати адресу',pavaEnglish?'Address copied':'Адресу скопійовано');
  // A tap can leave a link focused after the jump. Only keyboard focus
  // should pin the dock; never blur a link while a user is navigating it.
  dock.addEventListener('pointerdown',()=>dock.classList.add('pointer-use'),{passive:true});
  document.addEventListener('keydown',()=>dock.classList.remove('pointer-use'),true);
})();
