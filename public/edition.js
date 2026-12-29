(() => {
  const hero=document.querySelector('.hero');
  const nav=document.querySelector('.top-nav');
  const wordmark=hero.querySelector('.hero-logo');
  const home=nav.querySelector('.nav-brand');
  const mark=home.querySelector('.nav-logo');
  const topButton=el('to-top');
  const footer=document.querySelector('.footer');
  const narrowDesktop=matchMedia('(min-width:901px) and (max-width:1340px)');
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const studioPhoto=document.querySelector('.intro-photo');
  const reduced=()=>motion.matches||document.documentElement.classList.contains('light-effects');
  const pointer=matchMedia('(hover:hover) and (pointer:fine)');
  for(const button of document.querySelectorAll('.hero-actions a,.footer-cta,.price-cta')){
    button.addEventListener('pointermove',event=>{
      if(reduced()||!pointer.matches)return;
      const box=button.getBoundingClientRect();
      const dx=(event.clientX-box.left)/box.width-.5;
      const dy=(event.clientY-box.top)/box.height-.5;
      button.style.translate=dx*8+'px '+dy*5+'px';
    });
    button.addEventListener('pointerleave',()=>button.style.removeProperty('translate'));
  }
  let pending=false;
  let previousY=0;
  let resizedAt=0;
  window.addEventListener('resize',()=>{
    resizedAt=performance.now();
    nav.classList.remove('receding');
    previousY=scrollY;
    schedule();
  });
  // The original print stays in the page flow. Its identical SVG in the home
  // link travels from that rectangle to the header without moving the menu.
  function placeBrand(y,height){
    const source=y<height && wordmark.getBoundingClientRect();
    const distance=source ? source.top+y+source.height*.45 : 0;
    const moving=!reduced() && y>0 && y<distance;
    if(moving){
      const slot=home.getBoundingClientRect();
      const remaining=1-y/distance;
      const dx=(source.left+source.width/2-slot.left-slot.width/2)*remaining**1.5;
      const dy=(source.top+y+source.height/2-slot.top-slot.height/2)*remaining;
      const scale=1+(source.width/slot.width-1)*remaining**1.5;
      mark.style.transform=`translate(${dx}px,${dy}px) scale(${scale})`;
    }else if(mark.style.transform){
      mark.style.removeProperty('transform');
    }
    nav.classList.toggle('carrying-logo',moving);
    nav.classList.toggle('at-cover',!reduced() && y===0);
    nav.classList.toggle('brand-lands',!reduced() && y>=distance);
    return distance;
  }
  function paint(){
    pending=false;
    const y=Math.max(scrollY,0);
    const height=hero.offsetHeight;
    const distance=placeBrand(y,height);
    if(y<distance+100||Math.abs(y-previousY)>12){
      nav.classList.toggle('receding',y>distance+100&&y>previousY&&!reduced()&&performance.now()-resizedAt>600);
      previousY=y;
    }
    const fraction=Math.min(1,y/height);
    const rect=studioPhoto.getBoundingClientRect();
    if(rect.top<innerHeight&&rect.bottom>0){
      const progress=(innerHeight-rect.top)/(innerHeight+rect.height);
      studioPhoto.style.setProperty('--float',reduced()?'0%':(progress-.5)*7+'%');
    }
    nav.classList.toggle('compact',y>(reduced()?70:distance));
    topButton.hidden=y<innerHeight;
    topButton.style.bottom=narrowDesktop.matches
      ? Math.max(24,innerHeight-footer.getBoundingClientRect().top+12)+'px' : '';
    hero.style.setProperty('--shift',reduced()?'0px':fraction*48+'px');
    hero.style.setProperty('--dim',reduced()?0:fraction*.68);
  }
  function schedule(){
    if(!pending)requestAnimationFrame(paint);
    pending=true;
  }
  addEventListener('scroll',schedule,{passive:true});
  const resize=new ResizeObserver(schedule);
  for(const element of [document.body,hero,wordmark,home,nav])resize.observe(element);
  paint();
  motion.addEventListener('change',schedule);
  topButton.onclick=()=>{
    scrollTo({top:0,behavior:motion.matches?'instant':'smooth'});
    home.focus({preventScroll:true});
  };
  const frame=document.querySelector('.split-frame');
  const control=document.querySelector('.compare-controls');
  const compareSize=lightEffects?320:matchMedia('(max-width:600px)').matches?640:960;
  const photos=Array.from(document.querySelectorAll('.bg-item img'),img=>
    '/photo/'+compareSize+'/'+img.src.split('/').pop());
  const labels=[...document.querySelectorAll('.bg-item h3')];
  const pickers=[0,1].map(i=>{
    const select=document.createElement('select');
    select.setAttribute('aria-label',i?(pavaEnglish?'Right backdrop':'Правий фон'):(pavaEnglish?'Left backdrop':'Лівий фон'));
    labels.forEach((label,n)=>select.add(new Option(label.textContent,n)));
    select.value=String(i*2);
    control.append(select);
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

  const plans=document.querySelectorAll('.price-item');
  const examples={'30':'4103','60':'4463','90':'5978','120':'1305'};
  for(const plan of plans){
    const picture=new Image();
    picture.alt='';
    picture.className='rate-example';
    picture.decoding='async';
    const show=()=>{
      if(!picture.src&&matchMedia('(min-width:1100px)').matches)picture.src='/photo/320/IMG_'+examples[plan.querySelector('a').dataset.packageId]+'.webp';
    };
    plan.append(picture);
    plan.addEventListener('pointerenter',show);
    plan.addEventListener('focusin',show);
  }
  const from=el('plan-from'),to=el('plan-to');
  const durations=Array.from(plans,card=>Number(card.querySelector('a').dataset.packageId));
  const rates=Array.from(plans,(card,i)=>{
    for(const select of [from,to])select.add(new Option(durations[i]+(pavaEnglish?' min':' хв'),i));
    const rate=document.createElement('small');
    rate.className='minute-rate';
    el('minute-prices').append(rate);
    return rate;
  });
  from.selectedIndex=1;
  to.selectedIndex=2;
  let selected=-1;
  function comparePlans(){
    const totals=Array.from(plans,card=>Number(card.querySelector('.price-line').textContent.replace(/\D/g,'')));
    const perMinute=totals.map((sum,i)=>sum/durations[i]);
    rates.forEach((rate,i)=>{
      const best=perMinute[i]===Math.min(...perMinute);
      rate.classList.toggle('best-rate',best);
      rate.textContent=durations[i]+(pavaEnglish?' min · ':' хв · ')+perMinute[i].toFixed(2).replace('.',pavaEnglish?'.':',')+(pavaEnglish?' UAH/min':' грн/хв')+(best?(pavaEnglish?' · Best value':' · Найвигідніше'):'');
    });
    const a=from.selectedIndex,b=to.selectedIndex;
    const delta=totals[b]-totals[a];
    const unit=Math.round(100*(1-perMinute[b]/perMinute[a]));
    el('plan-difference').textContent=a===b?(pavaEnglish?'Choose different sessions to compare.':'Обери різні тарифи для порівняння.'):
      durations[b]+(pavaEnglish?' min instead of ':' хв замість ')+durations[a]+(pavaEnglish?' min: ':' хв: ')+(delta>0?'+':'')+delta+(pavaEnglish?' UAH per session. ':' грн за сеанс. ')+
      (unit?(pavaEnglish?'Per minute: ':'Хвилина на ')+Math.abs(unit)+'% '+(unit>0?(pavaEnglish?'less.':'дешевша.'):(pavaEnglish?'more.':'дорожча.')):(pavaEnglish?'Same price per minute.':'Ціна хвилини однакова.'));
  }
  from.onchange=to.onchange=comparePlans;
  comparePlans();
  const prices=new MutationObserver(()=>{
    comparePlans();
    if(selected>=0)recommend(selected);
  });
  plans.forEach(card=>prices.observe(card.querySelector('.price-line'),{childList:true}));
  let byCount=false;
  function recommend(i){
      selected=i;
      const card=plans[i];
      plans.forEach(p=>p.classList.toggle('recommended',p===card));
      const result=document.querySelector('.plan-result');
      const select=makeButton((pavaEnglish?'Book now':'Забронювати'),()=>{
        if(byCount){
          el('party-size').value=el('people-count').value;
          el('party-under-three').value='0';
        }
        card.querySelector('a').click();
      });
      const extra=byCount&&Number(el('people-count').value)>4?(pavaEnglish?' + 149 UAH per guest beyond four. Children under 3 are free.':' + 149 грн за кожного гостя понад чотирьох. Діти до 3 років — безкоштовно.'):'';
      select.classList.add('arrow-right');
      result.replaceChildren((pavaEnglish?'We recommend ':'Рекомендуємо ')+card.querySelector('h3').textContent+' · '+card.querySelector('.price-line').textContent+extra+' ',select);
      document.querySelectorAll('.plan-options button').forEach((b,j)=>b.setAttribute('aria-pressed',String(!byCount&&j===i)));
  }
  function matchPlan(){
    byCount=true;
    const people=Number(el('people-count').value);
    recommend(Math.min(3,Number(el('look-count').value)-1+Math.floor(people/2)));
  }
  el('match-plan').onclick=el('people-count').onchange=el('look-count').onchange=matchPlan;
  document.querySelectorAll('.plan-options button').forEach((btn,i)=>{
    btn.onclick=()=>{
      byCount=false;
      recommend(i);
    };
  });

  document.querySelectorAll('.faq-list details, details.guide').forEach(details=>{
    const title=details.querySelector('summary');
    let animation;
    title.addEventListener('click',event=>{
      if(motion.matches)return;
      event.preventDefault();
      if(animation)return;
      const closing=details.open;
      const start=details.offsetHeight;
      details.open=!closing;
      const end=details.offsetHeight;
      details.open=true;
      animation=details.animate([{height:start+'px'},{height:end+'px'}],{duration:260,easing:'ease-out'});
      animation.onfinish=()=>{details.open=!closing;animation=null;};
    });
  });
  const meter=document.createElement('ol');
  meter.className='stages';
  meter.setAttribute('aria-label',(pavaEnglish?'Booking steps':'Етапи бронювання'));
  [(pavaEnglish?'Time':'Час'),(pavaEnglish?'Details & Telegram':'Деталі й Telegram')].forEach(label=>{
    const li=document.createElement('li');
    li.textContent=label;meter.append(li);
  });
  form.before(meter);
  function stageChange(){
    [...meter.children].forEach((item,i)=>{
      const stage=Number(form.dataset.stage);
      item.classList.toggle('reached',i<stage);
      item.setAttribute('aria-current',i+1===stage?'step':'false');
    });
  }
  new MutationObserver(stageChange).observe(form,{attributes:true,attributeFilter:['data-stage']});
  stageChange();
})();
