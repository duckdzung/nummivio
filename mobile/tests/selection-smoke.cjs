const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'../dist-audit'),out=path.resolve(__dirname,'../../../build-tools/review');
fs.mkdirSync(out,{recursive:true});
(async()=>{const ch=(await import('@sparticuz/chromium')).default,b=await chromium.launch({executablePath:await ch.executablePath(),headless:true,args:['--disable-dev-shm-usage']});try{
for(const [width,height,dark] of [[390,844,true],[360,690,false],[320,568,true]]){
 const p=await b.newPage({viewport:{width,height},deviceScaleFactor:1,isMobile:true,hasTouch:true,colorScheme:dark?'dark':'light'});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));const prefix=width+'-'+(dark?'dark':'light');
 await p.route('https://nummivio.test/**',async route=>{const u=new URL(route.request().url()),f=path.resolve(root,u.pathname==='/'?'index.html':'.'+decodeURIComponent(u.pathname));if(!f.startsWith(root+path.sep)||!fs.existsSync(f))return route.fulfill({status:404,body:'Not found'});return route.fulfill({status:200,path:f,contentType:f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':f.endsWith('.ttf')?'font/ttf':'application/octet-stream'})});
 const btn=n=>p.getByRole('button',{name:n,exact:typeof n==='string'}),tab=n=>p.getByRole('tab',{name:n,exact:true}),click=async l=>{await l.click({timeout:12000});await p.waitForTimeout(350)};
 const shot=async name=>{await p.waitForTimeout(200);await p.screenshot({path:path.join(out,prefix+'-'+name+'.png')});console.log(prefix,name)};
 try{
 await p.goto('https://nummivio.test/');await click(p.getByText('Xem thử với dữ liệu mẫu',{exact:true}));await tab('Báo cáo').waitFor();
 await click(btn('Ghi khoản'));await click(btn('5'));await click(btn('000'));await click(btn('Thu bàn phím số'));await click(btn(/^Danh mục,/));await click(btn('Di chuyển'));
 await click(btn('Thêm danh mục con'));await p.getByText('Thêm danh mục con',{exact:true}).waitFor();await shot('child-empty');assert.equal(await btn('Lưu danh mục').isVisible(),true);
 const footer=await btn('Lưu danh mục').boundingBox();assert(footer&&footer.y+footer.height<=height+1,'save inside viewport');
 await click(btn(/^Nhóm,/));await shot('parent-options');await click(btn('Ăn uống'));assert(await btn('Nhóm, Ăn uống').isVisible());await click(btn(/^Nhóm,/));await click(btn('Di chuyển'));
 await p.getByLabel('Tên danh mục',{exact:true}).fill('Bảo dưỡng');await p.getByLabel('Tên danh mục',{exact:true}).blur();await click(btn('Chọn biểu tượng'));await shot('icon-picker');await click(btn('Biểu tượng Xe máy'));await shot('child-ready');await click(btn('Lưu danh mục'));
 await btn(/Chọn nhanh.*Bảo dưỡng/).waitFor();await p.getByLabel('Ghi chú (tùy chọn)').fill('Demo test selection');await p.getByLabel('Ghi chú (tùy chọn)').blur();await click(btn('Lưu khoản chi'));await btn(/Demo test selection/).waitFor();
 await click(tab('Ví'));await click(btn('Tạo ví mới'));await p.getByLabel('Tên ví',{exact:true}).fill('ZaloPay');await p.getByLabel('Tên ví',{exact:true}).blur();await click(btn(/^Loại ví,/));await shot('wallet-menu');await click(btn('Ví điện tử').last());assert(await btn('Loại ví, Ví điện tử').isVisible());await shot('wallet-ready');await click(btn('Lưu ví'));await p.getByText('ZaloPay',{exact:true}).waitFor();await click(btn('Trở về danh sách ví'));
 await click(tab('Báo cáo'));await click(btn(/^Phân tích theo,/));await shot('report-group');await click(btn('Ngày'));await p.getByText('Theo ngày',{exact:true}).waitFor();await click(btn('Lọc báo cáo theo ví'));await shot('report-wallet');await click(btn('Tiền mặt'));
 await click(tab('Kế hoạch'));await click(btn(/^Chọn kỳ:/));await shot('budget-period');await click(btn('Đóng'));
 await click(tab('Sổ'));await click(btn('Cá nhân và cài đặt'));await click(btn(/^Danh mục/).first());await click(btn('Thêm danh mục'));await shot('settings-category');await p.getByLabel('Tên danh mục',{exact:true}).fill('Sách mới');await p.getByLabel('Tên danh mục',{exact:true}).blur();await click(btn('Lưu danh mục'));await btn('Sách mới').waitFor();assert.deepEqual(errors,[]);console.log(prefix,'PASS');
 }catch(e){console.error(prefix,e.message);console.error((await p.locator('body').innerText()).slice(-1800));await shot('FAIL');throw e}finally{await p.close()}
}
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
