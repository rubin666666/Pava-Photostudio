(() => {
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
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
  el('plans-window').addEventListener('pava:prepare',()=>{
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
  },{once:true});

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
