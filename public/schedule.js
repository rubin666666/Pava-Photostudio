const el=id=>document.getElementById(id);
const makeButton=(label,action)=>{
  const button=document.createElement('button');
  button.type='button';button.textContent=label;button.onclick=action;
  return button;
};
const calendar=document.createElement('div');
calendar.className='calendar';
calendar.innerHTML=`<div class="week-controls"><button type="button" aria-label="${pavaEnglish?'Previous week':'Попередній тиждень'}">‹</button><strong></strong><button type="button" aria-label="${pavaEnglish?'Next week':'Наступний тиждень'}">›</button></div>
<div class="week" role="group" aria-label="${pavaEnglish?'Choose a day':'Обери день'}"></div>
<p class="nearest" role="status"></p>
<div class="day-periods" role="group" aria-label="${pavaEnglish?'Time of day':'Частина дня'}"></div>
<div class="times" role="group" aria-label="${pavaEnglish?'Available times in Dnipro':'Вільні години у Дніпрі'}"></div>`;
const week=calendar.querySelector('.week'),times=calendar.querySelector('.times');
const periods=calendar.querySelector('.day-periods');
const periodLabels=pavaEnglish?['Morning','Afternoon','Evening']:['Ранок','День','Вечір'];
const slotPeriod=slot=>slot<'12:00'?0:slot<'17:00'?1:2;
const [previousWeek,weekHeading,nextWeek]=calendar.querySelector('.week-controls').children;
const nearest=calendar.querySelector('.nearest');
const details=el('session-details');
const tone=el('session-tone'), party=el('party-size'), draft=el('session-message');
const reference=el('session-reference');
let example='';
function chooseExample(file='',color=''){
  example=file;
  reference.hidden=!file;
  if(file){
    reference.querySelector('img').src='/photo/320/'+file;
    tone.value=color||'';
  }
  refreshDraft();
}
reference.querySelector('button').onclick=()=>chooseExample();
function telegramURL(message){
  return 'https://t.me/pavaphoto?text='+encodeURIComponent(message);
}
async function copyRequest(field){
  try{
    await navigator.clipboard.writeText(field.value);
    notifyUser(pavaEnglish?'Message copied':'Повідомлення скопійовано');
  }catch{
    field.hidden=false;
    field.focus();
    field.select();
    notifyUser(pavaEnglish?'Select and copy the message for @pavaphoto':'Скопіюйте виділений текст для @pavaphoto');
  }
}
el('copy-session').onclick=()=>copyRequest(draft);
function refreshDraft(){
  const pkg=packages.find(p=>p.id===packageSelect.value);
  if(!pkg||!timeSelect.value)return;
  const time=timeSelect.value;
  const end=new Date('2000-01-01T'+time+':00Z');
  end.setUTCMinutes(end.getUTCMinutes()+pkg.durationMinutes);
  draft.value=[
    pavaEnglish?'Hello! I’d like to book a session at PAVA.':'Вітаю! Хочу забронювати фотосесію в PAVA.',
    pkg.label+' · '+summaryPrice.textContent,
    dateInput.value.split('-').reverse().join('.')+' · '+time+'–'+end.toISOString().slice(11,16)+(pavaEnglish?' (Dnipro)':' (Дніпро)'),
    (pavaEnglish?'Backdrop: ':'Фон: ')+tone.selectedOptions[0].textContent,
    (pavaEnglish?'Guests: ':'Кількість людей: ')+party.value,
    example&&(pavaEnglish?'Reference: ':'Приклад: ')+location.origin+(pavaEnglish?'/en':'/')+'?photo='+encodeURIComponent(example),
    form.elements.notes.value.trim(),
    pavaEnglish?'Could you confirm this time?':'Підтвердите, будь ласка, цей час?'
  ].filter(Boolean).join('\n');
  el('copy-session').disabled=!party.validity.valid;
}
details.addEventListener('input',refreshDraft);
calendar.hidden=true;
dateInput.before(calendar);
const step=document.createElement('p');
step.className='intro-kicker';
form.before(step);
const forward=makeButton(pavaEnglish?'Next: details →':'Далі: деталі →',()=>setStep(true));
const back=makeButton(pavaEnglish?'← Change time':'← Змінити час',()=>{
  setStep(false);
  times.querySelector('[aria-pressed=true]')?.focus();
});
calendar.after(forward,back);
const summarySlot=document.createElement('p');
summaryPrice.after(summarySlot);
let firstDay='',requestId=0;
function setStep(second){
  form.dataset.stage=second?'2':'1';
  statusEl.textContent='';
  packageSelect.parentElement.hidden=forward.hidden=second;
  calendar.hidden=second||!packageSelect.value;
  back.hidden=details.hidden=!second;
  if(second){
    refreshDraft();
    tone.focus();
  }else forward.disabled=!timeSelect.value;
}
setStep(false);
form.onsubmit=async event=>{
  event.preventDefault();
  if(details.hidden||!timeSelect.value||submitButton.disabled)return;
  const id=requestId;
  const query=new URLSearchParams({date:dateInput.value,packageId:packageSelect.value});
  submitButton.disabled=true;
  statusEl.textContent=pavaEnglish?'Checking the time…':'Перевіряємо час…';
  try{
    const res=await fetch('/api/booking/availability?'+query,{cache:'no-store',signal:AbortSignal.timeout(7000)});
    if(!res.ok)throw Error();
    const day=await res.json();
    if(id!==requestId||details.hidden||!bookingModal.classList.contains('is-open'))return;
    if(!day.slots.includes(timeSelect.value)){
      setStep(false);
      refreshSchedule();
      statusEl.textContent=pavaEnglish?'That time is no longer available. Choose another.':'Цей час уже недоступний. Оберіть інший.';
      return;
    }
    if(!form.reportValidity())return;
    refreshDraft();
    statusEl.textContent=pavaEnglish?'If Telegram does not open, copy the message for @pavaphoto.':'Якщо Telegram не відкрився, скопіюйте повідомлення для @pavaphoto.';
    document.dispatchEvent(new Event('pava:telegram-booking'));
    location.assign(telegramURL(draft.value));
  }catch{
    if(id===requestId)statusEl.textContent=pavaEnglish?'Could not check availability. Retry or message @pavaphoto.':'Не вдалося перевірити час. Повторіть спробу або напишіть @pavaphoto.';
  }finally{submitButton.disabled=false;}
};
const plus=(date,n)=>new Date(Date.parse(date)+86400000*n).toISOString().slice(0,10);
const dayLabel=date=>new Date(date+'T12:00Z').toLocaleDateString(pavaEnglish?'en-GB':'uk-UA',{weekday:'short',day:'numeric',month:'short',timeZone:'Europe/Kyiv'});
const weekRange=new Intl.DateTimeFormat(pavaEnglish?'en-GB':'uk-UA',{day:'numeric',month:'short',year:'numeric',timeZone:'Europe/Kyiv'});
const weekday=new Intl.DateTimeFormat(pavaEnglish?'en-GB':'uk-UA',{weekday:'short',timeZone:'Europe/Kyiv'});
previousWeek.onclick=()=>{firstDay=plus(firstDay,-7);refreshSchedule();};
nextWeek.onclick=()=>{firstDay=plus(firstDay,7);refreshSchedule();};
function clearTime(){
  timeSelect.value='';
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
  for(const b of week.children)b.setAttribute('aria-pressed',String(b===button));
  nearest.textContent=(day.date===dateInput.min?(pavaEnglish?'Today':'Сьогодні'):dayLabel(day.date))
    +(pavaEnglish?' · Dnipro local time · Unavailable times are crossed out':' · Час у Дніпрі · Недоступні години закреслено');
  const starts=[...day.slots,...day.busy].sort();
  times.replaceChildren(...starts.map(slot=>{
    const hour=makeButton(slot,()=>{
      showPeriod(slotPeriod(slot));
      timeSelect.value=slot;
      for(const b of times.children)b.setAttribute('aria-pressed',String(b===hour));
      forward.disabled=false;summarySlot.textContent=dayLabel(day.date)+' · '+slot+(pavaEnglish?' (Dnipro)':' (Дніпро)');
    });
    hour.disabled=!day.slots.includes(slot);
    if(hour.disabled)hour.setAttribute('aria-label',slot+(pavaEnglish?' unavailable':' недоступно'));
    hour.setAttribute('aria-pressed','false');
    return hour;
  }));
  const available=new Set(starts.map(slotPeriod));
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
  showPeriod(slotPeriod(day.slots[0]||starts[0]));
}
async function fetchWeek(date,id){
  const response=await fetch('/api/booking/week?'+new URLSearchParams({date,packageId:id}));
  if(!response.ok)throw Error();
  return (await response.json()).days;
}
window.refreshSchedule=async()=>{
  const id=++requestId;
  const pkg=packageSelect.value;
  calendar.hidden=!pkg;
  clearTime();
  dateInput.value='';
  if(!pkg)return;
  firstDay=firstDay>=dateInput.min?firstDay:dateInput.min;
  statusEl.textContent='';
  week.replaceChildren();periods.replaceChildren();times.replaceChildren();
  previousWeek.disabled=nextWeek.disabled=true;
  weekHeading.textContent='';
  nearest.textContent=(pavaEnglish?'Finding available times…':'Шукаємо вільні години…');
  try{
    const days=await fetchWeek(firstDay,pkg);
    if(id!==requestId)return;
    const first=days.find(day=>day.slots.length)||days.find(day=>day.busy.length);
    weekHeading.textContent=weekRange.formatRange(new Date(firstDay),new Date(days.at(-1).date));
    previousWeek.disabled=firstDay===dateInput.min;
    nextWeek.disabled=days.length<7||plus(firstDay,7)>dateInput.max;
    days.forEach(day=>{
      const btn=makeButton(weekday.format(new Date(day.date)),()=>{
        if(dateInput.value!==day.date)showDay(day,btn);
      });
      const number=document.createElement('strong');
      number.textContent=day.date.slice(-2);
      btn.append(number);
      btn.disabled=!day.slots.length&&!day.busy.length;
      btn.classList.toggle('unavailable',!day.slots.length);
      btn.setAttribute('aria-label',dayLabel(day.date)+(!day.slots.length?(pavaEnglish?' · No availability':' · Немає місць'):''));
      btn.setAttribute('aria-pressed','false');
      if(day.date===dateInput.min)btn.setAttribute('aria-current','date');
      week.append(btn);
    });
    if(first)showDay(first,week.children[days.indexOf(first)]);
    else nearest.textContent=pavaEnglish?'No times available. Choose another week.':'Немає місць. Обери інший тиждень.';
  }catch{if(id===requestId)nearest.replaceChildren(makeButton((pavaEnglish?'Try again':'Повторити завантаження'),refreshSchedule));}
};
