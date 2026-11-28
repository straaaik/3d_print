/* eslint-disable @typescript-eslint/no-require-imports -- Standalone CommonJS audit tool, not application code. */
const { chromium } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
(async () => {
  const browser=await chromium.launch({headless:true}); const results=[];
  for(const [device,viewport] of [['desktop',{width:1440,height:1000}],['mobile',{width:390,height:844}]]) {
    const context=await browser.newContext({viewport,storageState:{cookies:[{name:'3d_dev_session',value:'true',domain:'localhost',path:'/',expires:-1,httpOnly:true,secure:false,sameSite:'Lax'}],origins:[{origin:'http://localhost:3000',localStorage:[{name:'3d_dev_session',value:'true'}]}]}});
    const page=await context.newPage(); const errors=[];page.on('pageerror',e=>errors.push(e.message));
    for(const route of ['/','/calculator','/orders','/products','/filaments','/printers','/settings','/stats','/workshop','/admin','/about']) {
      try {
        const before=errors.length;const start=Date.now();const response=await page.goto('http://localhost:3000'+route);
        await page.getByTestId('page-loading-overlay').waitFor({state:'detached',timeout:30000});
        await page.locator('main').waitFor({timeout:30000});
        await page.waitForFunction(()=>!document.querySelector('[data-transition-phase]')||document.querySelector('[data-transition-phase]').getAttribute('data-transition-phase')==='idle',{},{timeout:30000});
        const metrics=await page.evaluate(()=>{
          const visible=e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden';
          const buttons=[...document.querySelectorAll('button')].filter(visible);
          const fields=[...document.querySelectorAll('input:not([type=hidden]),textarea')].filter(visible);
          return {viewport:innerWidth,scrollWidth:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight,
            unnamedButtons:buttons.filter(b=>!b.textContent.trim()&&!b.getAttribute('aria-label')&&!b.getAttribute('aria-labelledby')).map(b=>({title:b.getAttribute('title'),html:b.outerHTML.slice(0,250)})),
            unlabeledFields:fields.filter(e=>!e.labels?.length&&!e.getAttribute('aria-label')&&!e.getAttribute('aria-labelledby')).map(e=>({placeholder:e.getAttribute('placeholder'),html:e.outerHTML.slice(0,200)})),
            brokenImages:[...document.images].filter(e=>visible(e)&&e.complete&&!e.naturalWidth).map(e=>e.getAttribute('src')),
            tinyButtons:buttons.filter(b=>{const r=b.getBoundingClientRect();return r.width<24||r.height<24}).length,buttons:buttons.length};
        });
        const basename=(route==='/'?'hub':route.slice(1))+'-'+device;
        await page.screenshot({path:path.join(__dirname,basename+'.png'),fullPage:true});
        fs.writeFileSync(path.join(__dirname,basename+'.yml'),await page.locator('body').ariaSnapshot());
        const row={device,route,status:response?.status(),url:page.url(),readyMs:Date.now()-start,...metrics,errors:errors.slice(before)};results.push(row);console.log(JSON.stringify(row));
      }catch(e){results.push({device,route,error:e.message});console.log(device,route,e.message);}
      fs.writeFileSync(path.join(__dirname,'browser-audit.json'),JSON.stringify(results,null,2));
    }
    await context.close();
  }
  await browser.close();
})().catch(e=>{console.error(e);process.exitCode=1;});
