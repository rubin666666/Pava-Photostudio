module.exports = async function setup(){
  Object.assign(process.env,{PORT:'31172',DB_PATH:':memory:',ADMIN_TOKEN:'test-only',NODE_ENV:'test',SMTP_URL:'',LIQPAY_PRIVATE_KEY:''});
  const {server,db}=require('../server');
  return async()=>{
    server.closeAllConnections();
    await new Promise(resolve=>server.close(resolve));
    await new Promise(resolve=>db.close(resolve));
  };
};
