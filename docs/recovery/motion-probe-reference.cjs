const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'../nummivio-recovered/mobile/dist-recovered');
(async()=>{const ch=(await import('@sparticuz/chromium')).default,b=await chromium.launch({executablePath:await ch.executablePath(),headless:true,args:['--disable-dev-shm-usage']});
try{for(const reduce of ['no-preference','reduce']){
const p=await b.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:reduce});
let errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.route('https://nummivio.test/**',async r=>{const u=new URL(r.request().url()),f=path.resolve(root,u.pathname==='/'?'index.html':'.'+decodeURIComponent(u.pathname));if(!f.startsWith(root+path.sep)||!fs.existsSync(f))return r.fulfill({status:404});return r.fulfill({status:200,path:f,contentType:f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':f.endsWith('.ttf')?'font/ttf':'application/octet-stream'})});
const btn=n=>p.getByRole('button',{name:n,exact:typeof n==='string'}),tab=n=>p.getByRole('tab',{name:n,exact:true});
const frames=()=>p.evaluate(()=>Array.from(document.querySelectorAll('div')).map(e=>({o:e.style.opacity,t:e.style.transform})).filter(x=>x.t&&x.t.includes('translate')&&x.o&&+x.o<.999).slice(0,30));
await p.goto('https://nummivio.test/');await p.getByText('Xem thử với dữ liệu mẫu',{exact:true}).click();await tab('Báo cáo').waitFor();await p.waitForTimeout(500);
// Trigger DOM click without waiting for CSS motion to finish, sample transitional style.
await tab('Báo cáo').evaluate(el=>el.click());await p.waitForTimeout(45);let tabSample=await frames();await p.waitForTimeout(240);
await btn('Ghi khoản').evaluate(el=>el.click());await p.waitForTimeout(45);let editorSample=await frames();await btn('5').waitFor();await p.waitForTimeout(350);
await btn('5').click();await btn('000').click();await btn('Thu bàn phím số').click();
await p.waitForTimeout(220);await btn(/^Danh mục,/).click();await btn('Ăn uống').waitFor();await p.waitForTimeout(330);
await btn('Ăn uống').click();await p.waitForTimeout(300);await btn(/^Chọn nhanh.*Ăn ngoài/).click();
await btn('Lưu khoản chi').click();await p.waitForTimeout(350);
await tab('Báo cáo').waitFor();
await tab('Ví').click();await p.waitForTimeout(230);await btn(/^Tiền mặt,/).click();await btn('Trở về danh sách ví').waitFor();await p.waitForTimeout(250);await btn('Trở về danh sách ví').click();await p.waitForTimeout(300);await btn('Tạo ví mới').waitFor();
for(let i=0;i<5;i++){await tab(i%2?'Ví':'Báo cáo').evaluate(el=>el.click());await p.waitForTimeout(25)}await p.waitForTimeout(350);
assert.deepEqual(errors,[]);if(reduce==='no-preference'){assert.ok(tabSample.length>0,'tab must animate');assert.ok(editorSample.length>0,'editor must animate')}else{assert.equal(tabSample.length,0);assert.equal(editorSample.length,0)}
console.log(reduce,'PASS',JSON.stringify({tabSample,editorSample}));await p.close()
}}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
