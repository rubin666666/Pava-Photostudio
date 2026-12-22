const { DateTime } = require('luxon');
const { TIME_ZONE } = require('./booking');
const nodemailer = require('nodemailer');

const instant = (date,time) => DateTime.fromISO(date+'T'+time,{zone:TIME_ZONE});
const key = req => String(req.headers.authorization||'').replace(/^Bearer /,'');
module.exports = function manage({app,dbGet,dbRun,catalog,isDateWithinBookingWindow,getAvailableSlots,minutesFromTime,bookingRateLimit,publicUrl}) {
  const mail = process.env.SMTP_URL && process.env.MAIL_FROM && publicUrl ?
    nodemailer.createTransport(process.env.SMTP_URL) : null;
  const find = secret => dbGet(`SELECT b.* FROM booking_orders b JOIN management m ON b.public_id=m.order_id
    WHERE m.secret=? AND b.status='paid'`,[secret]);
  async function notify(orderId) {
    if(!mail) return;
    const row=await dbGet('SELECT secret FROM management WHERE order_id=?',[orderId]);
    if(!row) return;
    const order=await find(row.secret);
    if(!order?.email) return;
    await mail.sendMail({from:process.env.MAIL_FROM,to:{address:order.email},subject:'PAVA · Ваш запис підтверджено',
      text:`Чекаємо на вас ${order.booking_date} о ${order.start_time} за Києвом. Тривалість: ${order.duration_minutes} хв. Дніпро, вул. Королеви Єлизавети II, 16.\nКалендар та перенесення: ${publicUrl}/#manage=${row.secret}\nНе передавайте це приватне посилання іншим.`});
  }
  async function quote(item,code,discounts) {
    if(!code) return item.priceUah;
    await dbRun(`UPDATE management SET voucher=NULL WHERE voucher=? AND order_id IN
      (SELECT public_id FROM booking_orders WHERE status='expired' OR (status='pending_payment' AND expires_at<=datetime('now')))`,[code]);
    const row=await dbGet(`SELECT category FROM vouchers WHERE code=? AND until>datetime('now')
      AND NOT EXISTS(SELECT 1 FROM management WHERE voucher=code)`,[code]);
    return row ? Math.round(item.priceUah*(100-discounts[row.category])/100) : null;
  }
  app.post('/api/booking/quote',async(req,res)=>{
    const data=await catalog();
    const item=data.packages.find(p=>p.id===req.body.packageId);
    if(!item) return res.sendStatus(400);
    const price=await quote(item,String(req.body.code||'').trim(),data.discounts);
    res.json({price});
  });
  app.get('/api/booking/week',async(req,res)=>{
    const {date}=req.query;
    const item=(await catalog()).packages.find(p=>p.id===req.query.package);
    if(!item||!isDateWithinBookingWindow(date)) return res.sendStatus(400);
    const days=[];
    for(let i=0;i<7;i++){
      const day=instant(date,'12:00').plus({days:i}).toISODate();
      if(!isDateWithinBookingWindow(day)) break;
      const slots=await getAvailableSlots(day,item.durationMinutes);
      days.push({date:day,slots});
    }
    res.json(days);
  });
  const canMove=order=>instant(order.booking_date,order.start_time).diffNow('hours').hours>=10;
  app.get('/api/booking/manage',async(req,res)=>{
    const order=await find(key(req));
    if(!order) return res.sendStatus(404);
    const start=instant(order.booking_date,order.start_time);
    res.set('Cache-Control','no-store').json({id:order.public_id,date:order.booking_date,time:order.start_time,
      packageId:order.package_id,canMove:canMove(order),start:start.toUTC().toISO(),end:start.plus({minutes:order.duration_minutes}).toUTC().toISO()});
  });
  app.patch('/api/booking/manage',bookingRateLimit,async(req,res)=>{
    const order=await find(key(req));
    if(!order) return res.sendStatus(404);
    const {date,time}=req.body;
    if(!canMove(order)||!isDateWithinBookingWindow(date)||!(await getAvailableSlots(date,order.duration_minutes)).includes(time))
      return res.status(409).json({error:'Перенесення недоступне або час зайнятий.'});
    const start=minutesFromTime(time),end=start+order.duration_minutes;
    const result=await dbRun(`UPDATE booking_orders SET booking_date=?,start_time=?,start_minutes=?,end_minutes=?
      WHERE public_id=? AND status='paid' AND booking_date=? AND start_time=?
      AND NOT EXISTS(SELECT 1 FROM booking_orders WHERE booking_date=? AND start_minutes<? AND end_minutes>?
      AND (status='paid' OR (status='pending_payment' AND expires_at>datetime('now'))))
      AND NOT EXISTS(SELECT 1 FROM blocked_slots WHERE booking_date=? AND start_minutes<? AND end_minutes>?)`,
      [date,time,start,end,order.public_id,order.booking_date,order.start_time,date,end,start,date,end,start]);
    if(!result.changes) return res.status(409).json({error:'Час щойно зайняли.'});
    notify(order.public_id).catch(()=>console.error('Mail delivery failed'));
    res.sendStatus(204);
  });
  return {notify,quote};
};
