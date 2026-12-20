#!/usr/bin/env node
/* Release completeness check for Hesabyar. Exits non-zero with a clear list of problems. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const exists=f=>fs.existsSync(path.join(root,f));
const errors=[];
const fail=m=>errors.push(m);

for(const f of ['package.json','sw.js','manifest.webmanifest','README.md','index.html','cloud-config.js']){
  if(!exists(f))fail('required file missing: '+f);
}
if(errors.length){
  console.error('Release check FAILED:');
  for(const e of errors)console.error(' - '+e);
  process.exit(1);
}

let pkg,manifest;
try{pkg=JSON.parse(read('package.json'));}catch(e){fail('package.json invalid JSON: '+e.message);}
try{manifest=JSON.parse(read('manifest.webmanifest'));}catch(e){fail('manifest.webmanifest invalid JSON: '+e.message);}
if(!pkg||!manifest){
  console.error('Release check FAILED:');
  for(const e of errors)console.error(' - '+e);
  process.exit(1);
}
const sw=read('sw.js');
const readme=read('README.md');
const html=read('index.html');
const cloud=read('cloud-config.js');

/* 1) version + cache consistency */
const swVersion=(sw.match(/const APP_VERSION='([^']+)'/)||[])[1];
if(!swVersion)fail('sw.js: APP_VERSION missing');
if(swVersion&&swVersion!==pkg.version)fail(`version mismatch: package.json=${pkg.version} sw.js=${swVersion}`);
const cacheName=(sw.match(/const C='([^']+)'/)||[])[1];
if(!cacheName||!/^hesabyar-pwa-v\d+$/.test(cacheName))fail('sw.js: cache name invalid');

/* 2) every precached file exists on disk */
const listMatch=sw.match(/const A=\[(.*?)\];/s);
if(!listMatch)fail('sw.js: precache array not found');
else{
    const files=[...listMatch[1].matchAll(/['"](\.\/[^'"]+)['"]/g)].map(m=>m[1].slice(2)).filter(f=>f&&!f.endsWith('/'));
  for(const f of files)if(!exists(f))fail('precache missing file: '+f);
}

/* 3) manifest icons */
const icons=manifest.icons||[];
if(!icons.some(i=>String(i.purpose||'').includes('maskable')))fail('manifest: no maskable icon');
for(const icon of icons)if(icon.src&&!exists(icon.src))fail('manifest icon missing: '+icon.src);
if(!String(manifest.name||'').includes('پلتفرم حسابداری و مدیریت کسب‌وکار'))fail('manifest.name is not the release title');

/* 4) HTML title */
if(!html.includes('<title>پلتفرم حسابداری و مدیریت کسب‌وکار حساب‌یار</title>'))fail('index.html title not updated');

/* 5) README heading */
if(!readme.startsWith('# پلتفرم حسابداری و مدیریت کسب‌وکار حساب‌یار'))fail('README heading not updated');

/* 6) no privileged key / secrets in public config */
if(/service_role|sb_secret_|SUPABASE_SERVICE_ROLE/i.test(cloud))fail('cloud-config.js references a privileged key');
if(!/supabaseUrl\s*:\s*(""|'')/.test(cloud))fail('cloud-config.js supabaseUrl must be an empty placeholder');

/* 7) every root JS module is syntax-checked */
const syntax=pkg.scripts['test:syntax']||'';
const rootJs=fs.readdirSync(root).filter(f=>f.endsWith('.js'));
const missing=rootJs.filter(f=>!syntax.includes('node --check '+f));
if(missing.length)fail('test:syntax missing files: '+missing.join(', '));

if(errors.length){
  console.error('Release check FAILED:');
  for(const e of errors)console.error(' - '+e);
  process.exit(1);
}
console.log('Release check OK', JSON.stringify({version:pkg.version,cache:cacheName,icons:icons.length}));
