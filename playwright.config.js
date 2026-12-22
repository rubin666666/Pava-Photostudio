const {defineConfig,devices}=require('@playwright/test');
const port=31172;
module.exports=defineConfig({
  testDir:'./browser-tests',
  workers:1,
  use:{baseURL:'http://127.0.0.1:'+port},
  projects:[
    {name:'desktop',use:{...devices['Desktop Chrome'],channel:'chrome'}},
    {name:'android',use:{...devices['Pixel 7'],channel:'chrome'}},
    {name:'iphone',use:{...devices['iPhone 13'],browserName:'webkit'}},
  ],
  globalSetup:require.resolve('./browser-tests/setup.js'),
});
