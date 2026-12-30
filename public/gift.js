document.getElementById('gift-window').addEventListener('pava:prepare', () => {
  const dialog=document.querySelector('#gift-window');
  const envelope=dialog.querySelector('.envelope');
  const preview=dialog.querySelector('#gift-preview');
  const fields=dialog.querySelector('.gift-fields');
  const name=dialog.querySelector('#gift-name');
  const duration=dialog.querySelector('#gift-time');
  const format=dialog.querySelector('#gift-format');
  const wish=dialog.querySelector('#gift-wish');
  const download=dialog.querySelector('#gift-download');
  const order=dialog.querySelector('#gift-order');
  const text=dialog.querySelector('#gift-text');
  dialog.querySelector('#copy-gift').onclick=()=>copyRequest(text);
  order.onclick=event=>{
    if(navigator.onLine!==false)return;
    event.preventDefault();
    // Keep the sheet open and don't count a handoff that did not happen.
    event.stopPropagation();
    text.hidden=false;
    text.focus();
    text.select();
    notifyUser(en?'You’re offline. Copy the message or try again when connected.':
      'Немає інтернету. Скопіюйте повідомлення або повторіть спробу після підключення.','info');
  };
  const ctx=preview.getContext('2d');
  const en=pavaEnglish;
  const sample=en?'SAMPLE':'ЗРАЗОК';
  const designs={
    graphite:{base:'#191b20',light:'#373a40',ink:'#fffaf0',foil:'#dfc7a3'},
    cream:{base:'#edddc4',light:'#fff9ec',ink:'#47262a',foil:'#81592f'},
    burgundy:{base:'#49101f',light:'#872f43',ink:'#fff4e6',foil:'#f3d49d'}
  };
  const serif='"Cormorant Garamond Variable", Georgia, serif';
  const sans='"Manrope Variable", Arial, sans-serif';
  const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter():null;
  const glyphs=text=>segmenter?Array.from(segmenter.segment(text),g=>g.segment):Array.from(text);

  // Fit the greeting without cropping words, including long names with no spaces.
  function fit(text,width,height,size,family,weight){
    const words=text.split(/\s+/);
    for(;;size-=2){
      ctx.font=weight+' '+size+'px '+family;
      const lines=[];
      let line='';
      for(const word of words){
        if(line && ctx.measureText(line+' '+word).width>width){
          lines.push(line);
          line='';
        }
        if(ctx.measureText(word).width>width){
          for(const c of glyphs(word)){
            if(line && ctx.measureText(line+c).width>width){
              lines.push(line);
              line='';
            }
            line+=c;
          }
        }else line+=(line?' ':'')+word;
      }
      if(line)lines.push(line);
      const step=size*1.16;
      if(step*lines.length<=height || size<=20)return {lines,step};
    }
  }
  function centered(text,y,width,height,size,family,weight){
    const {lines,step}=fit(text,width,height,size,family,weight);
    lines.forEach((line,i)=>ctx.fillText(line,800,y+(i-(lines.length-1)/2)*step,width));
  }
  function render(){
    const radio=fields.querySelector('input:checked');
    const tone=radio.value;
    const {base,light,ink,foil}=designs[tone];
    const recipient=name.value.trim().replace(/\s+/g,' ');
    const who=recipient || (en?'For you':'Для тебе');
    const note=wish.value.trim().replace(/\s+/g,' ');
    const design=radio.parentElement.textContent.trim();
    const title=en?'GIFT CERTIFICATE':'ПОДАРУНКОВИЙ СЕРТИФІКАТ';
    const time=duration.value;
    const message=[
      en?'Hello! I’d like to order a PAVA gift certificate.':'Вітаю! Хочу замовити подарунковий сертифікат PAVA.',
      (en?'Format: ':'Формат: ')+format.selectedOptions[0].textContent,
      (en?'Duration: ':'Тривалість: ')+time,
      recipient&&(en?'Recipient: ':'Отримувач: ')+recipient,
      (en?'Design: ':'Дизайн: ')+design,
      note&&(en?'Message: ':'Побажання: ')+note,
      en?'Could you confirm the price and delivery options?':'Підкажіть, будь ласка, вартість і як можна отримати сертифікат.'
    ].filter(Boolean).join('\n');
    order.href=telegramURL(message);
    text.value=message;
    dialog.querySelector('#gift-counter').textContent=wish.value.length+' / '+wish.maxLength;
    preview.setAttribute('aria-label',[title,design,who,time,note,sample].filter(Boolean).join(' · '));
    envelope.dataset.design=tone;
    const paper=ctx.createLinearGradient(0,0,1600,1040);
    paper.addColorStop(0,base);
    paper.addColorStop(.48,light);
    paper.addColorStop(1,base);
    ctx.fillStyle=paper;
    ctx.fillRect(0,0,1600,1040);
    ctx.strokeStyle=foil;
    ctx.lineWidth=3;
    ctx.globalAlpha=.74;
    ctx.strokeRect(42,42,1516,956);
    ctx.lineWidth=2;
    if(tone==='burgundy')ctx.strokeRect(56,56,1488,928);
    for(const [x,y] of [[0,0],[1600,1040]]){
      ctx.save();
      ctx.translate(x,y);
      if(x)ctx.rotate(Math.PI);
      if(tone==='graphite'){
        for(const d of [152,174,235]){
          ctx.beginPath();ctx.moveTo(0,d);ctx.lineTo(d,0);ctx.stroke();
        }
      }else if(tone==='cream'){
        for(const r of [185,206]){
          ctx.beginPath();ctx.arc(-15,-15,r,0,Math.PI/2);ctx.stroke();
        }
      }else{
        ctx.beginPath();ctx.arc(55,55,85,0,Math.PI/2);ctx.stroke();
      }
      ctx.restore();
    }
    ctx.globalAlpha=1;
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    ctx.fillStyle=ink;
    ctx.font='600 106px '+serif;
    ctx.fillText('PAVA',800,155);
    ctx.fillStyle=foil;
    ctx.font='700 35px '+sans;
    ctx.fillText(title,800,256);
    ctx.fillStyle=ink;
    centered(who,note?407:454,1310,210,126,serif,600);
    if(note)centered(note,633,1270,220,52,sans,500);
    ctx.font='700 55px '+sans;
    const timeY=note?815:682;
    ctx.fillText(time,800,timeY);
    ctx.fillStyle=foil;
    for(const x of [470,960])ctx.fillRect(x,timeY,170,2);
    ctx.font='700 38px '+sans;
    ctx.fillText(sample,800,929);
    ctx.strokeRect(660,885,280,83);
  }
  function openGift(open){
    envelope.setAttribute('aria-expanded',String(open));
    envelope.querySelector('.gift-front span').textContent=open?
      (en?'Close envelope':'Закрити конверт'):(en?'Open envelope':'Відкрити конверт');
  }
  envelope.onclick=()=>openGift(envelope.getAttribute('aria-expanded')!=='true');
  fields.oninput=()=>{openGift(true);render();};
  // Render on demand for button opens and deep links, including older WebKit.
  new MutationObserver(()=>{
    if(!dialog.open)return;
    render();
    document.fonts.ready.then(()=>{if(dialog.open)render();});
  }).observe(dialog,{attributes:true,attributeFilter:['open']});
  download.onclick=()=>{
    render();
    const link=document.createElement('a');
    link.href=preview.toDataURL('image/png');
    link.download='PAVA-'+envelope.dataset.design+'-'+(en?'sample':'зразок')+'.png';
    link.click();
  };
},{once:true});
