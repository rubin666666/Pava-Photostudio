const { test,after }=require('node:test');
const assert=require('node:assert/strict');
const express=require('express');
const access=require('../config/admin-access');

const app=express();
const secret='local-unit-test-only'.repeat(3);
const requireAdmin=access(app,secret);
app.all('/api/admin/check',requireAdmin,(_,res)=>res.sendStatus(204));
app.get('/api/booking/config',(_,res)=>res.sendStatus(200));
const server=app.listen(0);
const base='http://127.0.0.1:'+server.address().port;
const send=(path,headers={},method='GET')=>fetch(base+path,{headers,method});
const login=key=>send('/api/admin/session',{Authorization:'Bearer '+key},'POST');
after(()=>server.close());

test('owner cookie expires on logout and requires a custom header on changes',async()=>{
  const res=await login(secret);
  assert.equal(res.status,204);
  const set=res.headers.get('set-cookie');
  assert.match(set,/HttpOnly/i);
  assert.match(set,/SameSite=Strict/i);
  assert.doesNotMatch(set,/local-unit-test-only/);
  const headers={Cookie:set.split(';')[0]};
  const current=async()=> (await send('/api/admin/session',headers)).json();
  assert.deepEqual(await current(),{active:true});
  assert.equal((await send('/api/admin/check',headers)).status,204);
  assert.equal((await send('/api/admin/check',headers,'PUT')).status,403);
  headers['X-Pava-Admin']='1';
  assert.equal((await send('/api/admin/check',headers,'PUT')).status,204);
  assert.equal((await send('/api/admin/session',headers,'DELETE')).status,204);
  assert.deepEqual(await current(),{active:false});
  assert.equal((await send('/api/admin/check',headers)).status,401);
});

test('consecutive failed sign-ins are limited, public availability remains accessible',async()=>{
  for(let i=0;i<6;i++)assert.equal((await login('wrong')).status,401);
  const limited=await send('/api/admin/check',{Authorization:'Bearer wrong'});
  assert.equal(limited.status,429);
  assert.ok(Number(limited.headers.get('Retry-After'))>0);
  assert.equal((await send('/api/booking/config')).status,200);
});
