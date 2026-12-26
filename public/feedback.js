const notifyUser = (() => {
  const notice = document.createElement('div');
  notice.className = 'notice';
  notice.setAttribute('role','status');
  document.body.append(notice);
  let timer;
  return (message,error=false) => {
    clearTimeout(timer);
    notice.textContent=message;
    notice.classList.toggle('error',error);
    timer=setTimeout(()=>notice.textContent='',4200);
  };
})();

function studioDialog(message, link=''){
  return new Promise(resolve=>{
    const dialog=document.createElement('dialog');
    dialog.className='studio-dialog';
    dialog.innerHTML='<form method="dialog"><h2 id="dialog-title"></h2><button value="cancel">'+(document.documentElement.lang==='en'?'Back':'Назад')+'</button> <button value="ok">'+(document.documentElement.lang==='en'?'Confirm':'Підтвердити')+'</button></form>';
    dialog.setAttribute('aria-labelledby','dialog-title');
    const title=dialog.querySelector('h2');
    title.textContent=message;
    if(link){
      const input=document.createElement('input');
      input.readOnly=true;
      input.value=link;
      input.setAttribute('aria-label',message);
      input.onclick=()=>input.select();
      title.after(input);
      dialog.querySelector('[value=ok]').remove();
    }
    dialog.onclose=()=>{resolve(dialog.returnValue==='ok');dialog.remove();};
    document.body.append(dialog);
    dialog.showModal();
    dialog.querySelector('input')?.select();
  });
}
