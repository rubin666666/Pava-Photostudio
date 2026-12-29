module.exports = async function setup(){
  Object.assign(process.env,{PORT:'31172',PAVA_HOST:'127.0.0.1',DB_PATH:':memory:',ADMIN_TOKEN:'test-only',NODE_ENV:'test'});
  const {server,db}=require('../server');
  await new Promise(resolve=>server.listening?resolve():server.once('listening',resolve));
  const base='http://127.0.0.1:31172/api/';
  const {today}=await (await fetch(base+'booking/config')).json();
  const date=new Date(Date.parse(today)+86400000).toISOString().slice(0,10);
  const headers={Authorization:'Bearer test-only','Content-Type':'application/json'};
  const {times}=await (await fetch(base+'admin/schedule?date='+date,{headers})).json();
  const saved=await fetch(base+'admin/schedule',{method:'PUT',headers,body:JSON.stringify({
    date,revision:0,free:times.map(t=>t.time),busy:[]
  })});
  if(!saved.ok)throw Error('Test setup could not open tomorrow');
  return async()=>{
    server.closeAllConnections();
    await new Promise(resolve=>server.close(resolve));
    await new Promise(resolve=>db.close(resolve));
  };
};
