const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { kyivNow } = require('../config/booking');

Object.assign(process.env,{PORT:'0',DB_PATH:':memory:',ADMIN_TOKEN:'week-test',NODE_ENV:'test'});
const { server,db } = require('../server');
after(async () => {
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
  await new Promise(resolve => db.close(resolve));
});

test('copy opens only free half-hours, atomically skipping protected days', async () => {
  if(!server.listening)await require('node:events').once(server,'listening');
  const now = kyivNow();
  const date = days => now.plus({days}).toISODate();
  const url = 'http://127.0.0.1:' + server.address().port + '/api/admin/schedule';
  const request = async (path,body,status=200) => {
    const response = await fetch(url+path, {
      headers:{ Authorization:'Bearer week-test','Content-Type':'application/json' },
      method:body ? 'PUT' : 'GET', body:body && JSON.stringify(body)
    });
    assert.equal(response.status,status);
    return response.json();
  };
  const sql = (q,params=[]) => new Promise((resolve,reject) =>
    db.run(q,params,error => error ? reject(error) : resolve()));
  const preview = () => request('/week?date='+date(5));
  const copy = (version,status) => request('/week',{date:date(5),version},status);
  const day = n => request('?date='+date(n));
  assert.equal((await fetch(url+'/week?date='+date(5))).status,401);
  await request('/week?date='+date(-1),null,400);
  await request('/week?date='+date(91),null,400);
  for (let n=5;n<=11;n++) {
    await request('',{date:date(n),revision:0,free:['09:00','09:30'],busy:['11:00']});
  }
  const first = await preview();
  await request('',{date:date(13),revision:0,free:[],busy:[]});
  await copy(first.version,409);
  assert.equal((await day(12)).revision,0);
  await request('',{date:date(14),revision:0,free:[],busy:['13:00']});
  await sql('CREATE TABLE booking_orders(booking_date TEXT,start_minutes INTEGER,end_minutes INTEGER,status TEXT)');
  await sql("INSERT INTO booking_orders VALUES(?,540,570,'paid'),(?,810,840,'paid')",[date(5),date(15)]);
  const second = await preview();
  await sql('INSERT INTO blocked_slots(booking_date,start_minutes,end_minutes) VALUES(?,660,720)',[date(16)]);
  await copy(second.version,409);
  const final = await preview();
  assert.deepEqual((await copy(final.version,200)).copied,[12,17,18].map(date));
  await copy(final.version,409);
  const target = await day(12);
  assert.deepEqual(target.times.filter(t => t.status !== 'closed'),[{time:'09:30',status:'free'}]);
  assert.deepEqual(target.unfilled,[]);
  assert.equal((await day(13)).revision,1);
  assert.equal((await day(14)).times.find(t => t.time==='13:00').status,'busy');
  assert.equal((await day(15)).revision,0);
  assert.equal((await day(16)).revision,0);
  const edge = await request('/week?date='+date(83));
  assert.match(edge.plan[1].skip,/90/);
});
