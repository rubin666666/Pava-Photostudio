(() => {
  const hero=document.querySelector('.hero');
  const nav=document.querySelector('.top-nav');
  const topButton=el('to-top');
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  let pending=false;
  let previousY=0;
  let resizedAt=0;
  window.addEventListener('resize',()=>{
    resizedAt=performance.now();
    nav.classList.remove('receding');
    previousY=scrollY;
  });
  function paint(){
    pending=false;
    const y=Math.max(scrollY,0);
    if(y<120||Math.abs(y-previousY)>12){
      nav.classList.toggle('receding',y>160&&y>previousY&&!motion.matches&&performance.now()-resizedAt>600);
      previousY=y;
    }
    const fraction=Math.min(1,y/hero.offsetHeight);
    nav.style.setProperty('--progress',Math.min(1,y/Math.max(1,document.documentElement.scrollHeight-innerHeight)));
    nav.classList.toggle('compact',y>70);
    topButton.hidden=y<innerHeight;
    hero.style.setProperty('--shift',motion.matches?'0px':fraction*48+'px');
    hero.style.setProperty('--dim',motion.matches?0:fraction*.68);
  }
  function schedule(){
    if(!pending)requestAnimationFrame(paint);
    pending=true;
  }
  addEventListener('scroll',schedule,{passive:true});
  new ResizeObserver(schedule).observe(document.body);
  motion.addEventListener('change',schedule);
  topButton.onclick=()=>{
    scrollTo({top:0,behavior:motion.matches?'instant':'smooth'});
    document.querySelector('.nav-brand').focus({preventScroll:true});
  };
  const frame=document.querySelector('.split-frame');
  const control=document.querySelector('.compare-controls');
  const photos=[...document.querySelectorAll('.bg-item img')];
  const labels=[...document.querySelectorAll('.bg-item h3')];
  const pickers=[0,1].map(i=>{
    const select=document.createElement('select');
    select.setAttribute('aria-label',i?'Правий фон':'Лівий фон');
    labels.forEach((label,n)=>select.add(new Option(label.textContent,n)));
    select.value=String(i*2);
    control.append(select);
    return select;
  });
  function setFrames(){
    pickers.forEach((picker,i)=>{
      const image=frame.children[i],n=picker.selectedIndex;
      image.alt=labels[n].textContent;
      image.src=photos[n].src;
      [...picker.options].forEach(option=>option.disabled=option.value===pickers[1-i].value);
    });
  }
  pickers.forEach(p=>p.onchange=setFrames);
  setFrames();
  frame.querySelector('input').oninput=e=>frame.style.setProperty('--split',e.target.value+'%');

  const plans=document.querySelectorAll('.price-item');
  const from=el('plan-from'),to=el('plan-to');
  const durations=Array.from(plans,card=>Number(card.querySelector('a').dataset.packageId));
  const rates=Array.from(plans,(card,i)=>{
    for(const select of [from,to])select.add(new Option(durations[i]+' хв',i));
    const rate=document.createElement('small');
    rate.className='minute-rate';
    card.querySelector('.price-line').after(rate);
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
      rate.textContent=perMinute[i].toFixed(2).replace('.',',')+' грн/хв'+(best?' · Найнижча ціна за хвилину':'');
    });
    const a=from.selectedIndex,b=to.selectedIndex;
    const delta=totals[b]-totals[a];
    const unit=Math.round(100*(1-perMinute[b]/perMinute[a]));
    el('plan-difference').textContent=a===b?'Обери різні тарифи для порівняння.':
      durations[b]+' хв замість '+durations[a]+' хв: '+(delta>0?'+':'')+delta+' грн за сеанс. '+
      (unit?'Хвилина на '+Math.abs(unit)+'% '+(unit>0?'дешевша.':'дорожча.'):'Ціна хвилини однакова.');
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
      const select=makeButton('Забронювати →',()=>card.querySelector('a').click());
      const extra=byCount&&Number(el('people-count').value)>4?' + доплата за учасників понад чотири.':'';
      result.replaceChildren('Рекомендуємо '+card.querySelector('h3').textContent+' · '+card.querySelector('.price-line').textContent+extra+' ',select);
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
  meter.setAttribute('aria-label','Етапи бронювання');
  ['Час','Контакти','Оплата'].forEach(label=>{
    const li=document.createElement('li');
    li.textContent=label;meter.append(li);
  });
  step.before(meter);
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
