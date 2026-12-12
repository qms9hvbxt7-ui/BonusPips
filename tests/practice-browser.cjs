const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const base=process.env.PRACTICE_BASE||'http://127.0.0.1:8765';
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base+'/trading/prototype/');await page.waitForFunction(()=>document.querySelector('#balance').textContent.includes('10,000'));
 assert.equal(await page.locator('.market-row').count(),3);
 await page.locator('#lots').fill('0');assert.equal(await page.locator('#review').isDisabled(),true);
 await page.locator('#lots').fill('0.10');await page.locator('#review').click();assert.equal(await page.locator('#confirm-dialog').evaluate(e=>e.open),true);
 await page.getByRole('button',{name:'Cancel',exact:true}).click();assert.equal(await page.locator('#position-count').textContent(),'0');
 await page.locator('#review').click();await page.locator('#confirm-action').click();assert.equal(await page.locator('#position-count').textContent(),'1');assert.equal(await page.locator('#unrealised').textContent(),'-$1.20');
 await page.reload();await page.waitForFunction(()=>document.querySelector('#position-count').textContent==='1');
 await page.locator('#step').click();assert.equal(await page.locator('#tick-label').textContent(),'Step 1');
 await page.locator('[data-close-position]').click();await page.locator('#confirm-action').click();assert.equal(await page.locator('#history-count').textContent(),'1');
 await page.locator('#history-tab').click();assert.equal(await page.locator('#history-body tr').count(),1);
 const csvPromise=page.waitForEvent('download');await page.locator('#export-csv').click();const csv=await csvPromise;assert.match(await fs.readFile(await csv.path(),'utf8'),/simulation_only/);
 const backupPromise=page.waitForEvent('download');await page.locator('#backup').click();const backup=await backupPromise;const backupContent=await fs.readFile(await backup.path());
 await page.locator('#reset').click();await page.locator('#confirm-action').click();assert.equal(await page.locator('#balance').textContent(),'$10,000.00');assert.equal(await page.locator('#history-count').textContent(),'0');
 await page.locator('#restore-file').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:backupContent});await page.locator('#confirm-action').click();assert.equal(await page.locator('#history-count').textContent(),'1');
 await page.locator('#restore-file').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{"balance":99999}')});await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('Invalid'));assert.equal(await page.locator('#history-count').textContent(),'1');
 await page.locator('[data-symbol="XAUUSD"]').click();await page.locator('#sell').click();await page.locator('#size-risk').click();assert.equal(await page.locator('#review').isDisabled(),false);
 await page.locator('#review').click();await page.locator('#confirm-action').click();assert.equal(await page.locator('#position-count').textContent(),'1');
 const second=await context.newPage();await second.goto(base+'/trading/prototype/');await second.locator('#step').click();await page.waitForFunction(()=>document.querySelector('#tick-label').textContent==='Step 2');await second.close();
 await page.locator('#close-all').click();await page.locator('#confirm-action').click();assert.equal(await page.locator('#position-count').textContent(),'0');
 await page.locator('#positions-tab').focus();await page.keyboard.press('ArrowRight');assert.equal(await page.locator('#history-tab').getAttribute('aria-selected'),'true');
 // Simulate assistant content to verify the existing navigation panel preserves the unfinished order.
 await page.route('**/assistant/index.html?area=fx',r=>r.fulfill({contentType:'text/html',body:'<p>Assistant integration fixture</p>'}));
 await page.locator('#lots').fill('0.23');await page.locator('.bp-switcher summary').click();await page.locator('[data-bp-chat]').click();assert.equal(await page.locator('#bp-dialog').evaluate(e=>e.open),true);await page.locator('[data-close]').click();assert.equal(await page.locator('#lots').inputValue(),'0.23');
 for(const width of [1440,900,768,390,320]){
  await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'horizontal overflow at '+width);
  await page.locator('#guide-open').click();assert.ok(await page.locator('#guide-dialog').evaluate(e=>e.getBoundingClientRect().width<=innerWidth));await page.locator('#guide-dialog [data-dismiss]').first().click();
 }
 await page.setViewportSize({width:390,height:844});await page.locator('#reset').click();await page.locator('#confirm-action').click();await page.locator('#buy').click();await page.locator('#lots').fill('.10');await page.locator('#review').click();await page.locator('#confirm-action').click();assert.equal(await page.locator('#position-count').textContent(),'1');
 await fs.mkdir('/tmp/bonuspips-checks',{recursive:true});await page.screenshot({path:'/tmp/bonuspips-checks/mobile.png',fullPage:true});
 await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:'/tmp/bonuspips-checks/desktop.png',fullPage:true});
 assert.deepEqual(errors,[]);
 const blocked=await browser.newContext();await blocked.addInitScript(()=>{Object.defineProperty(window,'localStorage',{get(){throw new DOMException('blocked','SecurityError');}});});const bp=await blocked.newPage();await bp.goto(base+'/trading/prototype/');await bp.waitForFunction(()=>document.querySelector('#balance').textContent.includes('10,000'));assert.equal(await bp.locator('#storage-warning').isVisible(),true);await bp.locator('#review').click();await bp.locator('#confirm-action').click();assert.equal(await bp.locator('#position-count').textContent(),'1');
 console.log('PASS: desktop/mobile orders, persistence, exits, CSV, backups, malformed import, multi-tab sync, keyboard tabs, assistant form preservation, 320–1440px overflow, blocked storage.');
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1);});
