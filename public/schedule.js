const el=id=>document.getElementById(id);
const makeButton=(label,action)=>{
  const button=document.createElement('button');
  button.type='button';button.textContent=label;button.onclick=action;
  return button;
};
const contactFields=[...form.querySelectorAll(':scope > label')].slice(1);
const calendar=document.createElement('div');
calendar.className='calendar';
calendar.innerHTML=`<div class="week-controls"><button type="button" aria-label="${pavaEnglish?'Previous week':'Попередній тиждень'}">‹</button><strong></strong><button type="button" aria-label="${pavaEnglish?'Next week':'Наступний тиждень'}">›</button></div>
<div class="week" role="group" aria-label="${pavaEnglish?'Choose a day':'Обери день'}"></div>
<p class="nearest" role="status"></p>
<div class="day-periods" role="group" aria-label="${pavaEnglish?'Time of day':'Частина дня'}"></div>
<div class="times" role="group" aria-label="${pavaEnglish?'Available times in Kyiv':'Вільні години за київським часом'}"></div>`;
const week=calendar.querySelector('.week'),times=calendar.querySelector('.times');
const periods=calendar.querySelector('.day-periods');
const periodLabels=pavaEnglish?['Morning','Afternoon','Evening']:['Ранок','День','Вечір'];
const slotPeriod=slot=>slot<'12:00'?0:slot<'17:00'?1:2;
const [previousWeek,weekHeading,nextWeek]=calendar.querySelector('.week-controls').children;
const nearest=calendar.querySelector('.nearest');
const inline=form.querySelector('.inline-fields');
inline.before(calendar);
inline.hidden=true;
const codeField=document.createElement('label');
codeField.innerHTML=(pavaEnglish?'Studio discount code':'Код знижки від студії')+'<input name="code" maxlength="20" autocomplete="off"><input type="hidden" name="expectedPrice">';
const code=codeField.firstElementChild;
form.querySelector('.booking-rules-notice').before(codeField);
const step=document.createElement('p');
step.className='intro-kicker';
form.before(step);
const forward=makeButton((pavaEnglish?'Next: contact details →':'Далі: контакти →'),()=>setStep(true));
const back=makeButton((pavaEnglish?'← Change time':'← Змінити час'),()=>{
  setStep(false);
  times.querySelector('[aria-pressed=true]')?.focus();
});
calendar.after(forward,back);
const summarySlot=document.createElement('p');
summaryPrice.after(summarySlot);
let firstDay='',requestId=0,quoteId=0;
function setStep(contacts){
  form.dataset.stage=contacts?'2':'1';
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
    form.animate([{opacity:.4,translate:'0 7px'},{opacity:1,translate:'0 0'}],{duration:240});
  step.textContent=contacts?(pavaEnglish?'02 / Contact details':'02 / Контакти'):(pavaEnglish?'01 / Session and time':'01 / Тариф і час');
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
    if(!response.ok)throw Error();
    const {price}=await response.json();
    if(id!==quoteId)return;
    if(!price){
      updatePackageSummary();
      statusEl.textContent=pavaEnglish?'Check the code or clear the field.':'Перевірте код або очистьте поле.';
      return;
    }
    form.elements.expectedPrice.value=price;
    summaryPrice.textContent=price.toLocaleString(pavaEnglish?'en-GB':'uk-UA')+(pavaEnglish?' UAH':' грн');
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
      summaryPrice.animate([{color:'#ee9aa9',transform:'translateY(5px)'},{transform:'translateY(0)'}],{duration:400});
    notifyUser((pavaEnglish?'Discount applied':'Знижку застосовано'));
    submitButton.disabled=false;
  }catch{if(id===quoteId){
    updatePackageSummary();
    statusEl.textContent=pavaEnglish?'Could not verify the discount. Try again or clear the code.':'Не вдалося перевірити знижку. Спробуйте ще раз або очистьте поле.';
  }}
}
code.onchange=updateQuote;
code.oninput=()=>{quoteId++;submitButton.disabled=true;if(!code.value)updateQuote();};
const plus=(date,n)=>new Date(Date.parse(date)+86400000*n).toISOString().slice(0,10);
const dayLabel=date=>new Date(date+'T12:00Z').toLocaleDateString(pavaEnglish?'en-GB':'uk-UA',{weekday:'short',day:'numeric',month:'short',timeZone:'Europe/Kyiv'});
const weekRange=new Intl.DateTimeFormat(pavaEnglish?'en-GB':'uk-UA',{day:'numeric',month:'short',year:'numeric',timeZone:'Europe/Kyiv'});
const weekday=new Intl.DateTimeFormat(pavaEnglish?'en-GB':'uk-UA',{weekday:'short',timeZone:'Europe/Kyiv'});
previousWeek.onclick=()=>{firstDay=plus(firstDay,-7);refreshSchedule();};
nextWeek.onclick=()=>{firstDay=plus(firstDay,7);refreshSchedule();};
function clearTime(){
  timeSelect.replaceChildren();
  forward.disabled=true;
  summarySlot.textContent='';
}
function showPeriod(index){
  for(const button of periods.children)button.setAttribute('aria-pressed',String(button===periods.children[index]));
  for(const hour of times.children)hour.classList.toggle('in-period',slotPeriod(hour.textContent)===index);
}
function showDay(day,button){
  dateInput.value=day.date;
  clearTime();
  timeSelect.disabled=false;
  for(const b of week.children)b.setAttribute('aria-pressed',String(b===button));
  nearest.textContent=(day.date===dateInput.min?(pavaEnglish?'Today':'Сьогодні'):dayLabel(day.date))
    +(pavaEnglish?' · Available times (Kyiv)':' · Вільний час (Київ)');
  times.replaceChildren(...day.slots.map(slot=>{
    const hour=makeButton(slot,()=>{
      showPeriod(slotPeriod(slot));
      timeSelect.replaceChildren(new Option(slot,slot,true,true));
      for(const b of times.children)b.setAttribute('aria-pressed',String(b===hour));
      forward.disabled=false;summarySlot.textContent=dayLabel(day.date)+' · '+slot+(pavaEnglish?' (Kyiv)':' (Київ)');
    });
    hour.setAttribute('aria-pressed','false');
    return hour;
  }));
  const available=new Set(day.slots.map(slotPeriod));
  periods.replaceChildren(...periodLabels.map((label,index)=>{
    const filter=makeButton(label,()=>{
      if(filter.getAttribute('aria-pressed')==='true')return;
      // A time hidden by a new filter must not be submitted by mistake.
      clearTime();
      for(const hour of times.children)hour.setAttribute('aria-pressed','false');
      showPeriod(index);
    });
    filter.disabled=!available.has(index);
    return filter;
  }));
  periods.hidden=available.size<2;
  showPeriod(slotPeriod(day.slots[0]));
}
async function fetchWeek(date,id){
  const response=await fetch('/api/booking/week?'+new URLSearchParams({date,package:id}));
  if(!response.ok)throw Error();
  return response.json();
}
window.refreshSchedule=async()=>{
  const id=++requestId;
  const pkg=packageSelect.value;
  calendar.hidden=!pkg;
  clearTime();
  dateInput.value='';
  if(!pkg)return;
  firstDay=firstDay>=dateInput.min?firstDay:dateInput.min;
  updateQuote();
  week.replaceChildren();periods.replaceChildren();times.replaceChildren();
  previousWeek.disabled=nextWeek.disabled=true;
  weekHeading.textContent='';
  nearest.textContent=(pavaEnglish?'Finding available times…':'Шукаємо вільні години…');
  try{
    const days=await fetchWeek(firstDay,pkg);
    if(id!==requestId)return;
    const first=days.find(day=>day.slots.length);
    weekHeading.textContent=weekRange.formatRange(new Date(firstDay),new Date(days.at(-1).date));
    previousWeek.disabled=firstDay===dateInput.min;
    nextWeek.disabled=days.length<7||plus(firstDay,7)>plus(dateInput.min,365);
    days.forEach(day=>{
      const btn=makeButton(weekday.format(new Date(day.date)),()=>{
        if(dateInput.value!==day.date)showDay(day,btn);
      });
      const number=document.createElement('strong');
      number.textContent=day.date.slice(-2);
      btn.append(number);
      btn.disabled=!day.slots.length;
      btn.setAttribute('aria-label',dayLabel(day.date)+(btn.disabled?(pavaEnglish?' · No availability':' · Немає місць'):''));
      btn.setAttribute('aria-pressed','false');
      if(day.date===dateInput.min)btn.setAttribute('aria-current','date');
      week.append(btn);
    });
    if(first)showDay(first,week.children[days.indexOf(first)]);
    else nearest.textContent=pavaEnglish?'No times available. Choose another week.':'Немає місць. Обери інший тиждень.';
  }catch{if(id===requestId)nearest.replaceChildren(makeButton((pavaEnglish?'Try again':'Повторити завантаження'),refreshSchedule));}
};
function showReservation(result){
  try {sessionStorage.setItem('manage:'+result.order.publicId,result.secret);} catch { /* email link remains available */ }
  const panel=document.createElement('div');
  panel.id='reservation';
  form.hidden=true;step.hidden=true;form.after(panel);
  form.dataset.stage='3';
  const countdown=document.createElement('strong');
  panel.append(countdown);
  const pay=makeButton((pavaEnglish?'Pay ':'Оплатити ')+result.order.priceUah+(pavaEnglish?' UAH':' грн'),()=>submitToLiqPay(result.payment));
  if(result.payment.mode==='liqpay')panel.append(pay);
  else panel.append((pavaEnglish?'Test reservation. Payments are not connected yet.':'Тестовий резерв. Оплата ще не підключена.'));
  const tick=()=>{
    const left=Math.max(0,Math.ceil((Date.parse(result.expiresAt.replace(' ','T')+'Z')-Date.now())/1000));
    countdown.textContent=(pavaEnglish?'Time left: ':'Резерв: ')+Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
    if(left)setTimeout(tick,1000);
    else panel.replaceChildren((pavaEnglish?'Reservation expired. ':'Резерв завершився. '),makeButton((pavaEnglish?'Choose another time':'Обрати інший час'),()=>location.reload()));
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
  panel.setAttribute('aria-live','polite');
  document.querySelector('.hero').before(panel);
  panel.textContent=(pavaEnglish?'Checking your booking…':'Перевіряємо запис…');
  panel.focus();
  const headers={Authorization:'Bearer '+secret,'Content-Type':'application/json'};
  const unavailable=pavaEnglish?'Could not check your booking. Please try again later.':'Не вдалося перевірити запис. Спробуйте пізніше.';
  const missing=pavaEnglish?'Booking not found. Please contact the studio.':'Запис не знайдено. Зверніться до студії.';
  const refresh=()=>makeButton(pavaEnglish?'Check again':'Перевірити ще раз',()=>location.reload());
  try{
    const response=await fetch('/api/booking/manage',{headers});
    if(!response.ok){
      if(!id){
        if(response.status!==404)throw Error();
        panel.textContent=missing;
        return;
      }
      const status=await fetch('/api/booking/orders/'+encodeURIComponent(id)+'/status');
      const result=await status.json();
      if(!status.ok)panel.textContent=bookingMessage(result?.error,status.status===404?missing:unavailable);
      else if(result.status==='paid')panel.textContent=(pavaEnglish?'Payment confirmed. ':'Оплату підтверджено. ')+result.date+' · '+result.time;
      else if(result.status==='pending_payment')panel.textContent=pavaEnglish?'Payment not yet confirmed.':'Оплату ще не підтверджено.';
      else if(result.status==='cancelled')panel.textContent=pavaEnglish?'Your booking has been cancelled.':'Ваш запис скасовано.';
      else if(result.status==='expired')panel.textContent=pavaEnglish?'Your reservation has expired. Choose another time.':'Час резервування минув. Оберіть інший час.';
      else panel.textContent=unavailable;
      panel.classList.toggle('confirmed',result.status==='paid');
      panel.append(' ',refresh());return;
    }
    const visit=await response.json();
    panel.classList.add('confirmed');
    const stamp=date=>date.replace(/[-:]/g,'').replace(/\.\d+Z/,'Z');
    const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//PAVA//Studio//UK','BEGIN:VEVENT','UID:'+visit.id+'@pava','DTSTAMP:'+stamp(new Date().toISOString()),'DTSTART:'+stamp(visit.start),'DTEND:'+stamp(visit.end),'SUMMARY:PAVA Photostudio',(pavaEnglish?'LOCATION:Dnipro — 16 Queen Elizabeth II Street':'LOCATION:Дніпро — Королеви Єлизавети II 16'),'END:VEVENT','END:VCALENDAR',''];
    const download=document.createElement('a');
    download.href=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/calendar'}));download.download='PAVA.ics';download.textContent=(pavaEnglish?'Add to calendar':'Додати в календар');
    panel.replaceChildren((pavaEnglish?'Booking confirmed: ':'Запис підтверджено: ')+visit.date+' · '+visit.time+(pavaEnglish?' (Kyiv) ':' (Київ) '),download);
    if(!visit.canMove){panel.append((pavaEnglish?'Less than 10 hours to go. Rescheduling is closed.':'До зйомки менш ніж 10 годин. Перенесення закрито.'));return;}
    const date=document.createElement('input');date.type='date';date.min=dateInput.min;date.setAttribute('aria-label',(pavaEnglish?'New date':'Нова дата'));
    const slots=document.createElement('div');slots.className='times';
    date.onchange=async()=>{
      const value=date.value;
      slots.textContent=(pavaEnglish?'Loading…':'Завантаження…');
      try{
        const [day]=await fetchWeek(value,visit.packageId);
        if(value!==date.value)return;
        slots.replaceChildren(...day.slots.map(time=>makeButton(time,async()=>{
          if(!await studioDialog((pavaEnglish?'Move your session to ':'Перенести запис на ')+value+(pavaEnglish?' at ':' о ')+time+'?'))return;
          try{
            const r=await fetch('/api/booking/manage',{method:'PATCH',headers,body:JSON.stringify({date:value,time})});
            if(!r.ok){
              const result=await r.json();
              slots.textContent=bookingMessage(result?.error,pavaEnglish?'Could not reschedule. Refresh the page.':'Не вдалося перенести. Оновіть сторінку.');
              return;
            }
            location.reload();
          }catch{slots.textContent=(pavaEnglish?'Could not reschedule. Refresh the page.':'Не вдалося перенести. Оновіть сторінку.');}
        })));
        if(!day.slots.length)slots.textContent=(pavaEnglish?'No slots available':'Немає місць');
      }catch{slots.textContent=(pavaEnglish?'Check the date.':'Перевірте дату.');}
    };
    panel.append((pavaEnglish?'Reschedule':'Перенести запис'),date,slots);
  }catch{panel.replaceChildren(unavailable,' ',refresh());}
}
manageVisit();
