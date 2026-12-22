const el=id=>document.getElementById(id);
const makeButton=(label,action)=>{
  const button=document.createElement('button');
  button.type='button';button.textContent=label;button.onclick=action;
  return button;
};
const contactFields=[...form.querySelectorAll(':scope > label')].slice(1);
const calendar=document.createElement('div');
calendar.className='calendar';
calendar.innerHTML=`<div class="week-controls"><button type="button" aria-label="Попередній тиждень">‹</button><strong></strong><button type="button" aria-label="Наступний тиждень">›</button></div>
<div class="week"></div><p class="nearest" role="status"></p><div class="times"></div>`;
const week=calendar.querySelector('.week'),times=calendar.querySelector('.times');
const inline=form.querySelector('.inline-fields');
inline.before(calendar);
inline.hidden=true;
const codeField=document.createElement('label');
codeField.innerHTML='Код знижки від студії<input name="code" maxlength="20" autocomplete="off"><input type="hidden" name="expectedPrice">';
const code=codeField.firstElementChild;
form.querySelector('.booking-rules-notice').before(codeField);
const step=document.createElement('p');
step.className='intro-kicker';
form.before(step);
const forward=makeButton('Далі: контакти →',()=>setStep(true));
const back=makeButton('← Змінити час',()=>setStep(false));
calendar.after(forward,back);
const summarySlot=document.createElement('p');
summaryPrice.after(summarySlot);
let firstDay='',requestId=0,quoteId=0;
function setStep(contacts){
  form.dataset.stage=contacts?'2':'1';
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
    form.animate([{opacity:.4,translate:'0 7px'},{opacity:1,translate:'0 0'}],{duration:240});
  step.textContent=contacts?'02 / Контакти':'01 / Тариф і час';
  [packageSelect.parentElement,calendar,forward].forEach(e=>e.hidden=contacts);
  [...contactFields,back,codeField,form.querySelector('.booking-rules-notice'),submitButton].forEach(e=>e.hidden=!contacts);
  if(contacts)contactFields[0].querySelector('input').focus();
  else forward.disabled=!timeSelect.value;
}
setStep(false);
async function updateQuote(){
  const id=++quoteId;
  const selected=packages.find(p=>p.id===packageSelect.value);
  if(!selected)return;
  form.elements.expectedPrice.value=selected.priceUah;
  statusEl.textContent='';
  if(!code.value.trim()){updatePackageSummary();submitButton.disabled=false;return;}
  submitButton.disabled=true;
  try{
    const response=await fetch('/api/booking/quote',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({packageId:selected.id,code:code.value})});
    const {price}=await response.json();
    if(id!==quoteId)return;
    if(!price)throw Error();
    form.elements.expectedPrice.value=price;
    summaryPrice.textContent=price.toLocaleString('uk-UA')+' грн';
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
      summaryPrice.animate([{color:'#ee9aa9',transform:'translateY(5px)'},{transform:'translateY(0)'}],{duration:400});
    notifyUser('Знижку застосовано');
    submitButton.disabled=false;
  }catch{if(id===quoteId){updatePackageSummary();statusEl.textContent='Перевірте код або очистьте поле.';}}
}
code.onchange=updateQuote;
code.oninput=()=>{quoteId++;submitButton.disabled=true;if(!code.value)updateQuote();};
const plus=(date,n)=>new Date(Date.parse(date)+86400000*n).toISOString().slice(0,10);
const dayLabel=date=>new Date(date+'T12:00Z').toLocaleDateString('uk-UA',{weekday:'short',day:'numeric',month:'short',timeZone:'Europe/Kyiv'});
async function fetchWeek(date,id){
  const response=await fetch('/api/booking/week?'+new URLSearchParams({date,package:id}));
  if(!response.ok)throw Error();
  return response.json();
}
window.refreshSchedule=async()=>{
  const id=++requestId;
  const pkg=packageSelect.value;
  calendar.hidden=!pkg;
  forward.disabled=true;
  timeSelect.replaceChildren();dateInput.value='';summarySlot.textContent='';
  if(!pkg)return;
  firstDay=firstDay>=dateInput.min?firstDay:dateInput.min;
  updateQuote();
  week.replaceChildren();times.replaceChildren();
  const nearest=calendar.querySelector('.nearest');
  nearest.textContent='Шукаємо вільні години…';
  try{
    const days=await fetchWeek(firstDay,pkg);
    if(id!==requestId)return;
    const first=days.find(day=>day.slots.length);
    const controls=calendar.querySelector('.week-controls');
    controls.children[1].textContent=dayLabel(firstDay)+' — '+dayLabel(days.at(-1).date);
    controls.firstElementChild.disabled=firstDay===dateInput.min;
    controls.lastElementChild.disabled=days.length<7||plus(firstDay,7)>plus(dateInput.min,365);
    controls.firstElementChild.onclick=()=>{firstDay=plus(firstDay,-7);refreshSchedule();};
    controls.lastElementChild.onclick=()=>{firstDay=plus(firstDay,7);refreshSchedule();};
    nearest.textContent=first?'Найближчий час цього тижня: '+dayLabel(first.date)+' · '+first.slots[0]:'Немає місць. Оберіть наступний тиждень.';
    days.forEach(day=>{
      const btn=makeButton(dayLabel(day.date).slice(0,2)+'\n'+day.date.slice(-2),()=>{
        dateInput.value=day.date;
        timeSelect.replaceChildren();timeSelect.disabled=false;
        forward.disabled=true;summarySlot.textContent='';
        [...week.children].forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));
        times.replaceChildren(...day.slots.map(slot=>{
          const hour=makeButton(slot,()=>{
            timeSelect.replaceChildren(new Option(slot,slot,true,true));
            [...times.children].forEach(b=>b.setAttribute('aria-pressed',String(b===hour)));
            forward.disabled=false;summarySlot.textContent=dayLabel(day.date)+' · '+slot+' (Київ)';
          });
          return hour;
        }));
      });
      btn.disabled=!day.slots.length;btn.setAttribute('aria-label',dayLabel(day.date));week.append(btn);
      if(first===day)btn.click();
    });
  }catch{if(id===requestId)nearest.replaceChildren(makeButton('Повторити завантаження',refreshSchedule));}
};
function showReservation(result){
  try {sessionStorage.setItem('manage:'+result.order.publicId,result.secret);} catch { /* email link remains available */ }
  const panel=document.createElement('div');
  panel.id='reservation';
  form.hidden=true;step.hidden=true;form.after(panel);
  form.dataset.stage='3';
  const countdown=document.createElement('strong');
  panel.append(countdown);
  const pay=makeButton('Оплатити '+result.order.priceUah+' грн',()=>submitToLiqPay(result.payment));
  if(result.payment.mode==='liqpay')panel.append(pay);
  else panel.append('Тестовий резерв. Оплата ще не підключена.');
  const tick=()=>{
    const left=Math.max(0,Math.ceil((Date.parse(result.expiresAt.replace(' ','T')+'Z')-Date.now())/1000));
    countdown.textContent='Резерв: '+Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
    if(left)setTimeout(tick,1000);
    else panel.replaceChildren('Резерв завершився. ',makeButton('Обрати інший час',()=>location.reload()));
  };
  tick();
}
async function manageVisit(){
  const query=new URLSearchParams(location.search);
  const id=query.get('order');
  let secret=location.hash.startsWith('#manage=')?location.hash.slice(8):null;
  try {if(!secret&&id)secret=sessionStorage.getItem('manage:'+id);} catch { /* status only */ }
  if(!secret&&!id)return;
  const panel=document.createElement('section');
  panel.className='visit';panel.tabIndex=-1;
  document.querySelector('.hero').before(panel);
  panel.textContent='Перевіряємо запис…';
  panel.focus();
  const headers={Authorization:'Bearer '+secret,'Content-Type':'application/json'};
  try{
    const response=await fetch('/api/booking/manage',{headers});
    if(!response.ok){
      if(!id)throw Error();
      const result=await (await fetch('/api/booking/orders/'+encodeURIComponent(id)+'/status')).json();
      panel.textContent=result.status==='paid'?'Оплату підтверджено. '+result.date+' · '+result.time:'Оплату ще не підтверджено. ';
      panel.classList.toggle('confirmed',result.status==='paid');
      panel.append(makeButton('Перевірити ще раз',()=>location.reload()));return;
    }
    const visit=await response.json();
    panel.classList.add('confirmed');
    const stamp=date=>date.replace(/[-:]/g,'').replace(/\.\d+Z/,'Z');
    const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//PAVA//Studio//UK','BEGIN:VEVENT','UID:'+visit.id+'@pava','DTSTAMP:'+stamp(new Date().toISOString()),'DTSTART:'+stamp(visit.start),'DTEND:'+stamp(visit.end),'SUMMARY:PAVA Photostudio','LOCATION:Дніпро — Королеви Єлизавети II 16','END:VEVENT','END:VCALENDAR',''];
    const download=document.createElement('a');
    download.href=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/calendar'}));download.download='PAVA.ics';download.textContent='Додати в календар';
    panel.replaceChildren('Запис підтверджено: '+visit.date+' · '+visit.time+' (Київ) ',download);
    if(!visit.canMove){panel.append('До зйомки менш ніж 10 годин. Перенесення закрито.');return;}
    const date=document.createElement('input');date.type='date';date.min=dateInput.min;date.setAttribute('aria-label','Нова дата');
    const slots=document.createElement('div');slots.className='times';
    date.onchange=async()=>{
      const value=date.value;
      slots.textContent='Завантаження…';
      try{
        const [day]=await fetchWeek(value,visit.packageId);
        if(value!==date.value)return;
        slots.replaceChildren(...day.slots.map(time=>makeButton(time,async()=>{
          if(!await studioDialog('Перенести запис на '+value+' о '+time+'?'))return;
          try{
            const r=await fetch('/api/booking/manage',{method:'PATCH',headers,body:JSON.stringify({date:value,time})});
            if(!r.ok)throw Error();
            location.reload();
          }catch{slots.textContent='Не вдалося перенести. Оновіть сторінку.';}
        })));
        if(!day.slots.length)slots.textContent='Немає місць';
      }catch{slots.textContent='Перевірте дату.';}
    };
    panel.append('Перенести запис',date,slots);
  }catch{panel.textContent='Запис не знайдено. Зверніться до студії.';}
}
manageVisit();
