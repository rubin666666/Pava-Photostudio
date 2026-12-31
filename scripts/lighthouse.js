// Local, disposable site. Never send an owner key or production data to Chrome.
const fs = require('node:fs');
const path = require('node:path');
const { once } = require('node:events');
const { execFile } = require('node:child_process');
const run = require('node:util').promisify(execFile);
const port = 31192;
const base = 'http://127.0.0.1:' + port;
const out = path.resolve('lighthouse-reports');
const cli = process.env.LIGHTHOUSE_CLI;
const command = cli ? [cli] : [process.env.npm_execpath, 'exec', '--yes', '--package=lighthouse@12.8.2', '--', 'lighthouse'];
Object.assign(process.env, {
  NODE_ENV:'test', PORT:String(port), PUBLIC_URL:base, DB_PATH:':memory:',
  ADMIN_TOKEN:'', GOOGLE_SITE_VERIFICATION:''
});
const { server, db } = require('../server');

async function audit(name, url, desktop=false) {
  const file = path.join(out, name);
  const args = [...command, base + url, '--quiet',
    '--chrome-flags=--headless --disable-background-networking --no-first-run',
    '--output=json', '--output=html', '--output-path='+file,
    '--only-categories=performance,accessibility,best-practices,seo',
    ...(desktop ? ['--preset=desktop'] : [])
  ];
  const launch = () => run(process.execPath, args, { windowsHide:true, timeout:150000 });
  try {
    await launch();
  } catch (error) {
    // Chrome occasionally misses the navigation start. Never retry a valid score.
    if (!error.stderr?.includes('NO_NAVSTART')) throw error;
    console.warn(name, 'No navigation trace. Retrying once.');
    await launch();
  }
  const result = JSON.parse(fs.readFileSync(file+'.report.json','utf8'));
  if (result.runtimeError || result.finalDisplayedUrl !== base+url) {
    throw Error(result.runtimeError?.message || 'Unexpected final URL: '+result.finalDisplayedUrl);
  }
  const scores = Object.entries(result.categories).map(([id,category])=>id+'='+Math.round(category.score*100));
  const metrics = ['first-contentful-paint','largest-contentful-paint','total-blocking-time','cumulative-layout-shift'];
  console.log(name, ...scores, ...metrics.map(id=>result.audits[id].displayValue));
}

async function main() {
  if (!server.listening) await once(server,'listening');
  fs.mkdirSync(out,{recursive:true});
  if (process.argv.includes('--baseline')) return audit('baseline','/');
  const only = process.argv.slice(2);
  const runs = [['mobile-1','/'],['mobile-2','/'],['mobile-3','/'],['desktop','/',true],['mobile-en','/en']];
  for (const name of only) {
    if (!runs.some(([id])=>id===name)) throw Error('Unknown report: '+name);
  }
  for (const job of runs) {
    if (!only.length || only.includes(job[0])) await audit(...job);
  }
}

main().catch(error=>{
  console.error(error.message, error.stderr || '');
  process.exitCode=1;
}).finally(()=>{
  server.closeAllConnections();
  server.close(()=>db.close());
});
