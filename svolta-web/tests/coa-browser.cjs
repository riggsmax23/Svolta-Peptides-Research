const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
 const context=await browser.newContext({permissions:['clipboard-read','clipboard-write']});
 await context.addInitScript(()=>localStorage.setItem('svolta-research-ack-v1',String(Date.now()+86400000)));
 const page=await context.newPage();
 await page.goto('http://localhost:3000/coa/');
 await page.getByRole('button',{name:/View COA:/}).first().waitFor();
 await page.getByRole('button',{name:'Essential only',exact:true}).click();
 assert.equal(await page.getByRole('button',{name:/View COA:/}).count(),17);
 const buttons=page.getByRole('button',{name:/View COA:/});
 for(let i=0;i<17;i++){
  const opener=buttons.nth(i); await opener.click();const dialog=page.getByRole('dialog');await dialog.waitFor();
  await dialog.locator('img').evaluate(img=>img.decode());
  const pdf=await dialog.getByRole('link',{name:'Open original PDF'}).getAttribute('href');
  const response=await context.request.get('http://localhost:3000'+pdf);assert.equal(response.status(),200);assert.ok((await response.body()).subarray(0,5).toString()==='%PDF-');
  const download=await dialog.getByRole('link',{name:'Download PDF'}).getAttribute('href');
  const downloaded=await context.request.get('http://localhost:3000'+download);assert.match(downloaded.headers()['content-disposition'],/^attachment/);
  if(i===0){await dialog.getByRole('button',{name:'Copy code'}).click();await page.getByText('Code copied',{exact:true}).waitFor();await page.keyboard.press('Shift+Tab');assert.ok(await page.evaluate(()=>!!document.activeElement.closest('dialog')));}
  await page.keyboard.press('Escape'); await dialog.waitFor({state:'detached'});assert.ok(await opener.evaluate(el=>document.activeElement===el));
 }
 await page.getByRole('searchbox').fill('BC20001');assert.equal(await buttons.count(),1);await page.getByRole('searchbox').fill('zznotfound');assert.equal(await buttons.count(),0);await page.getByRole('searchbox').fill('');
 await page.locator('.coa-filters select').selectOption('bpc-157');assert.equal(await buttons.count(),2);
 for(const product of JSON.parse(fs.readFileSync('src/data/catalog.json')).products){
  await page.goto('http://localhost:3000/compounds/'+product.id+'/');
  const select=page.getByLabel(product.name+' vial size',{exact:true});
  for(const variant of product.variants){
   if(product.variants.length>1) await select.selectOption(variant.id);
   const section=page.locator('.strength-reports');assert.ok((await section.textContent()).includes(variant.massMg+' mg'));
   const expected=JSON.parse(fs.readFileSync('src/data/catalog.json')).reports.filter(r=>r.productId===product.id&&r.strengthMg===variant.massMg);
   assert.equal(await section.getByRole('button',{name:/View COA:/}).count(),expected.length);
   for(const report of expected)assert.ok((await section.textContent()).includes(report.reportNumber));
  }
 }
 await page.goto('http://localhost:3000/');assert.equal(await page.getByRole('link',{name:'Open the full library',exact:true}).getAttribute('href'),'/coa/');
 await page.setViewportSize({width:390,height:844});await page.goto('http://localhost:3000/coa/');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.screenshot({path:'/workspace/coa-mobile.png',fullPage:true});
 await buttons.first().click();await page.getByRole('dialog').locator('img').evaluate(img=>img.decode());
 assert.ok(await page.getByRole('dialog').evaluate(el=>el.scrollWidth<=el.clientWidth));
 await page.screenshot({path:'/workspace/coa-viewer.png'});
 await page.keyboard.press('Escape');await page.setViewportSize({width:1440,height:1000});await page.goto('http://localhost:3000/coa/');await page.screenshot({path:'/workspace/coa-desktop.png',fullPage:true});
 console.log('PASS: 17 dialogs, PDFs, previews, downloads, keyboard focus/Escape/copy, search/filter, all strength mappings, homepage link, mobile overflow.');
 await browser.close();
})().catch(error=>{console.error(error);process.exit(1)});
