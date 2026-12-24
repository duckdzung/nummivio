// Exercise the production ApiClient + DemoStore code. Only native SecureStore
// and fetch are substituted; a fallback to either during the tour fails tests.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
function load(name, dependencies, fetch) {
  const source = fs.readFileSync(path.resolve(__dirname, "../src/" + name + ".ts"), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } });
  const mod = { exports: {} };
  new Function("module", "exports", "require", "fetch", outputText)(mod, mod.exports, k => {
    if (!Object.prototype.hasOwnProperty.call(dependencies, k)) throw Error("Unexpected dependency " + k);
    return dependencies[k];
  }, fetch);
  return mod.exports;
}
const { DemoStore } = load("demo", {});
const denied = () => assert.fail("unexpected network/native call");
const secure = { getItemAsync: denied, setItemAsync: denied, deleteItemAsync: denied };
function client(native=secure, network=denied) {
  const { ApiClient } = load("api", { "expo-secure-store": native, "./demo":{ DemoStore } }, network);
  return new ApiClient();
}
const day = () => {const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");};
const month = () => day().slice(0,7);
const totals = api => api.get("/reports/summary?from=0001-01-01&to=9999-12-31");
const start = () => {const api=client();api.startDemo();return api;};
const firstLeaf = (categories,type) => {
  const leaf=categories.find(c=>!c.archived && c.type===type && !categories.some(x=>x.parentId===c.id));
  assert.ok(leaf,"selectable "+type+" category");return leaf;
};
const rid = "aaac0579-128c-4cc0-b82e-21f1a4206c92";
function server(response, status=200) {return {status,ok:status>=200&&status<300,text:async()=>JSON.stringify(response)};}
function deferred(){let resolve; const promise=new Promise(r=>resolve=r);return {promise,resolve};}

test("demo can be opened and fully browsed without network or native storage",async()=>{
  const api=client(), changes=[];
  api.onAuth=s=>changes.push(s); api.startDemo();
  assert.equal(api.isDemo,true); assert.match(api.session.user.email,/\.example$/);
  assert.equal(api.session.accessToken,""); assert.equal(api.session.refreshToken,"");
  assert.equal(changes.length,1); await api.boot(); // does not read secure storage in demo
  for (const p of ["/wallets","/categories","/transactions","/tags","/budgets?month="+month(),"/goals","/recurring"]) assert((await api.get(p)).length>0,p);
  assert((await totals(api)).byDay.length>0);const g=(await api.get("/goals"))[0];
  assert((await api.get("/goals/"+g.id+"/contributions")).length>0);
  const copy=await api.get("/wallets");copy[0].name="mutated response";
  assert.notEqual((await api.get("/wallets"))[0].name,"mutated response");
  assert.equal((await api.get("/me")).currency,"VND");
  await api.patch("/me",{displayName:"Thử nghiệm",timezone:"Asia/Ho_Chi_Minh"});
  assert.equal((await api.get("/me")).displayName,"Thử nghiệm");
  for(const op of [()=>api.post("/auth/forgot-password",{}),()=>api.post("/auth/reset-password",{}),()=>api.auth("login",{}),()=>api.get("/backup"),()=>api.post("/backup/restore",{}),()=>api.del("/me")]) await assert.rejects(op,/tài khoản thật|Thoát chế độ dùng thử/);
  await api.logout();assert.equal(api.isDemo,false);assert.equal(api.session,null);assert.equal(changes.at(-1),null);
  await assert.rejects(()=>api.post("/transactions",{}),/đăng nhập/);
  api.startDemo();assert.equal((await api.get("/me")).displayName,"Bạn dùng thử");
});
test("correct income, expense, adjustments, transfers, filtering and idempotency",async()=>{
  const api=start(), wallets=await api.get("/wallets"), cats=await api.get("/categories"),[w,w2]=wallets;
  const cat=firstLeaf(cats,"EXPENSE"), inc=firstLeaf(cats,"INCOME");
  const before=await totals(api), getBalance=async id=>(await api.get("/wallets")).find(x=>x.id===id).balance;
  const originalW = await getBalance(w.id), originalW2 = await getBalance(w2.id);
  const t={walletId:w.id,categoryId:cat.id,type:"EXPENSE",date:day(),amount:45000,note:"offline-ledger-test",tagIds:[],clientRequestId:rid};
  const add=await api.post("/transactions",t);
  assert.equal((await api.post("/transactions",t)).id,add.id);
  assert.equal(await getBalance(w.id),originalW-45000);
  assert.equal((await totals(api)).expense,before.expense+45000);
  await api.patch("/transactions/"+add.id,{...t,amount:55000});
  assert.equal(await getBalance(w.id),originalW-55000);
  await api.post("/transactions",{...t,type:"INCOME",categoryId:inc.id,clientRequestId:undefined,amount:80000});
  await api.post("/transactions",{...t,type:"ADJUSTMENT",categoryId:null,clientRequestId:undefined,amount:-3000});
  const tr=await api.post("/transactions",{...t,type:"TRANSFER",categoryId:null,toWalletId:w2.id,clientRequestId:undefined,amount:20000});
  assert.equal(await getBalance(w.id),originalW-55000+80000-3000-20000);
  assert.equal(await getBalance(w2.id),originalW2+20000);
  const report=await totals(api);
  assert.equal(report.income,before.income+80000);assert.equal(report.expense,before.expense+55000);
  assert.equal(report.net,before.net+25000);assert.equal(report.balance,before.balance+22000);
  const rows=await api.get("/transactions?walletId="+w2.id+"&type=TRANSFER&from="+day()+"&to="+day()+"&q=offline-ledger");
  assert.deepEqual(rows.map(t=>t.id),[tr.id]);
  await api.del("/transactions/"+add.id);
  assert.equal(await getBalance(w.id),originalW+80000-3000-20000);
  await assert.rejects(()=>api.get("/transactions/"+add.id));
});
test("real local wallet, tag, category, budget, goal and recurring controls",async()=>{
  const api=start();
  const w=await api.post("/wallets",{name:"Ví test",type:"CASH",openingBalance:100000}),c=await api.post("/categories",{name:"Chi test",type:"EXPENSE"}),tag=await api.post("/tags",{name:"thử"});
  await api.patch("/wallets/"+w.id,{name:"Ví mới"});
  await api.patch("/categories/"+c.id,{name:"Hạng mục mới"});
  const entry={type:"EXPENSE",amount:35000,walletId:w.id,categoryId:c.id,date:day(),tagIds:[tag.id]};
  const tr=await api.post("/transactions",entry);
  const b=await api.post("/budgets",{month:month(),categoryId:c.id,limit:50000});
  assert.equal(b.spent,35000);assert.equal(b.remaining,15000);
  const b2=await api.patch("/budgets/"+b.id,{limit:30000});assert.equal(b2.remaining,-5000);
  await assert.rejects(()=>api.post("/budgets",{month:month(),categoryId:c.id,limit:90000}));
  const g=await api.post("/goals",{name:"Chuyến đi",targetAmount:6000000,targetDate:day()});
  const before=(await totals(api)).balance;
  assert.equal((await api.post("/goals/"+g.id+"/contributions",{date:day(),amount:1000000})).savedAmount,1000000);
  assert.equal((await totals(api)).balance,before);
  const cs=await api.get("/goals/"+g.id+"/contributions");await api.del("/goals/"+g.id+"/contributions/"+cs[0].id);
  assert.equal((await api.patch("/goals/"+g.id,{name:"Du lịch"})).savedAmount,0);
  const rule=await api.post("/recurring",{transaction:entry,nextDate:day(),frequency:"MONTHLY",active:true});
  assert.equal((await api.patch("/recurring/"+rule.id,{active:false,frequency:"WEEKLY"})).active,false);
  await api.del("/tags/"+tag.id);assert.deepEqual((await api.get("/transactions/"+tr.id)).tagIds,[]);
  assert.deepEqual((await api.get("/recurring")).find(r=>r.id===rule.id).transaction.tagIds,[]);
  await api.del("/recurring/"+rule.id);await api.del("/budgets/"+b.id);await api.del("/goals/"+g.id);
  await api.patch("/wallets/"+w.id,{archived:true});await api.patch("/categories/"+c.id,{archived:true});await assert.rejects(()=>api.post("/transactions",{...entry,tagIds:[]}));
  assert.equal((await api.get("/transactions/"+tr.id)).amount,35000);
});
test("invalid entries are atomic; reset or exit discards every mutation",async()=>{
  const api=start(),[w,w2]=await api.get("/wallets"),cs=await api.get("/categories");
  const b={walletId:w.id,categoryId:firstLeaf(cs,"EXPENSE").id,type:"EXPENSE",date:day(),amount:10000};
  const t0=await api.get("/transactions");
  for(const patch of [{amount:0},{amount:2.5},{amount:-2},{date:"2026-02-31"},{tagIds:["unknown"]},{categoryId:cs.find(c=>c.type==="INCOME").id},{toWalletId:w2.id},{type:"TRANSFER",categoryId:null,toWalletId:w.id},{walletId:"no-wallet"}]) await assert.rejects(()=>api.post("/transactions",{...b,...patch}));
  assert.deepEqual(await api.get("/transactions"),t0);
  await api.post("/transactions",b);assert.equal((await api.get("/transactions")).length,t0.length+1);
  api.resetDemo();assert.deepEqual(await api.get("/transactions"),t0);
  await api.post("/transactions",b);await api.clear();api.startDemo();assert.deepEqual(await api.get("/transactions"),t0);
});
test("seed dates stay current and valid at month/year/leap boundaries",()=>{
  for(const dayOf of [new Date(2028,1,29),new Date(2027,0,1),new Date(2027,2,1)]) {
    const store=new DemoStore(()=>dayOf),curr=[dayOf.getFullYear(),String(dayOf.getMonth()+1).padStart(2,"0")].join("-");
    const w=store.request("GET","/wallets");
    const tx=store.request("GET","/transactions");assert(tx.some(t=>t.date.slice(0,7)===curr));assert(tx.some(t=>t.date.slice(0,7)<curr));
    assert(tx.every(t=>new Date(t.date+"T12:00:00Z").toISOString().slice(0,10)===t.date));
    assert.equal(store.request("GET","/reports/summary").balance,w.reduce((a,x)=>a+x.balance,0));
  }
});
test("demo never replaces a real session or intercepts real network requests",async()=>{
  const real={user:{id:"real-user",email:"real@example.invalid",displayName:"Real"},accessToken:"test-access",refreshToken:"test-refresh"};
  let local=JSON.stringify(real);const calls=[],writes=[];
  const native={getItemAsync:async()=>local,setItemAsync:async(k,v)=>{writes.push("set");local=v;},deleteItemAsync:async()=>{writes.push("del");local=null;}};
  const api=client(native,async(url,init)=>{calls.push({url,init});return server(url.endsWith("/login")?real:[]);});
  await api.boot();assert.equal(api.session.user.id,"real-user");assert.throws(()=>api.startDemo());await api.get("/wallets");
  assert.equal(calls.length,1);assert.equal(calls[0].init.headers.Authorization,"Bearer test-access");
  await api.logout();assert.deepEqual(writes,["del"]);assert.equal(calls.length,2);
  api.startDemo();await api.get("/me");await api.logout();assert.equal(calls.length,2);assert.deepEqual(writes,["del"]);
  await api.auth("login",{});assert.equal(api.isDemo,false);assert.equal(api.session.user.id,"real-user");assert.deepEqual(writes,["del","set"]);
});
test("a pending real auth or secure boot cannot overwrite a later demo",async()=>{
  const real={user:{id:"real",email:"real@example.invalid",displayName:"Real"},accessToken:"test-access",refreshToken:"test-refresh"};
  const login=deferred();let count=0;
  const api=client(secure,()=>{count++;return login.promise;});const pending=api.auth("login",{});
  api.startDemo();login.resolve(server(real));await assert.rejects(pending,/đã thay đổi/);assert.equal(count,1);assert.equal(api.isDemo,true);assert.notEqual(api.session.user.id,"real");
  const boot=deferred();const another=client({...secure,getItemAsync:()=>boot.promise});const booting=another.boot();another.startDemo();boot.resolve(JSON.stringify(real));await booting;
  assert.equal(another.isDemo,true);assert.notEqual(another.session.user.id,"real");
});
test("a response to a previous real-account read is not returned after entering demo",async()=>{
  const real={user:{id:"real",email:"real@example.invalid",displayName:"Real"},accessToken:"test-access",refreshToken:"test-refresh"};
  const pending=deferred();
  const api=client({getItemAsync:async()=>JSON.stringify(real),deleteItemAsync:async()=>{},setItemAsync:denied},url=>url.endsWith("/logout")?Promise.resolve(server({})):pending.promise);
  await api.boot();const old=api.get("/wallets");await api.logout();api.startDemo();
  pending.resolve(server([{id:"real-wallet"}]));await assert.rejects(old,/đã thay đổi/);
  assert(!(await api.get("/wallets")).some(w=>w.id==="real-wallet"));
});

test("the Vietnamese sample ledger has distinct notes today and yesterday and valid two-level categories",()=>{
  const s=new DemoStore(()=>new Date(2028,2,1,9));
  const cats=s.request("GET","/categories"), rows=s.request("GET","/transactions");
  for(const c of cats.filter(c=>c.parentId!==null)) {
    const p=cats.find(p=>p.id===c.parentId);
    assert.ok(p);assert.equal(p.parentId,null);assert.equal(c.type,p.type);
  }
  const food=cats.find(c=>c.name==="Ăn uống"), transit=cats.find(c=>c.name==="Di chuyển");
  for(const name of ["Cà phê","Ăn ngoài","Đi chợ"])assert.ok(cats.some(c=>c.parentId===food.id&&c.name===name),name);
  assert.ok(cats.some(c=>c.parentId===transit.id&&c.name==="Gửi xe"));
  assert.ok(cats.some(c=>c.type==="INCOME"&&c.parentId!==null));
  const coffee=rows.find(t=>t.date==="2028-03-01" && t.note.includes("Cà phê sữa"));
  assert.equal(cats.find(c=>c.id===coffee.categoryId).name,"Cà phê");
  assert.ok(rows.some(t=>t.date==="2028-02-29"&&t.note.includes("Bún riêu")));
  for(const t of rows.filter(t=>t.categoryId!==null)) assert.ok(!cats.some(c=>c.parentId===t.categoryId),"new seed data is posted to leaves");
});

test("category mutations stay within two levels and preserve PATCH omission, explicit null and archive semantics",async()=>{
  const api=start(), add=(name,parentId,type="EXPENSE")=>api.post("/categories",{name,type,parentId});
  const a=await add("Nhóm A"), b=await add("Nhóm B"), income=await add("Thu",null,"INCOME");
  const leaf=await add("Bữa nhẹ",a.id);
  assert.equal((await api.patch("/categories/"+leaf.id,{name:"Ăn nhẹ"})).parentId,a.id);
  const snapshot=await api.get("/categories");
  for(const bad of [
    ()=>add("Cấp ba",leaf.id),
    ()=>add("Khác loại",income.id),
    ()=>add("Không tồn tại","11111111-1111-4111-8111-111111111111"),
    ()=>api.patch("/categories/"+a.id,{parentId:a.id}),
    ()=>api.patch("/categories/"+a.id,{parentId:b.id}),
    ()=>api.patch("/categories/"+a.id,{parentId:leaf.id}),
    ()=>api.patch("/categories/"+a.id,{archived:true}),
    ()=>api.patch("/categories/"+leaf.id,{type:"INCOME"}),
  ]) await assert.rejects(bad);
  assert.deepEqual(await api.get("/categories"),snapshot);
  assert.equal((await api.patch("/categories/"+leaf.id,{parentId:b.id})).parentId,b.id);
  await api.patch("/categories/"+leaf.id,{archived:true});
  await api.patch("/categories/"+b.id,{archived:true});
  await assert.rejects(()=>api.patch("/categories/"+leaf.id,{archived:false}));
  await assert.rejects(()=>add("Mới",b.id));
  assert.equal((await api.patch("/categories/"+leaf.id,{name:"Tên vẫn sửa được"})).archived,true);
  const detached=await api.patch("/categories/"+leaf.id,{parentId:null,archived:false});
  assert.equal(detached.archived,false);assert.equal(detached.parentId,null);
  await api.patch("/categories/"+leaf.id,{parentId:a.id});
  // UUIDs, not display names, identify distinct categories.
  assert.notEqual((await add("Tên vẫn sửa được",a.id)).id,leaf.id);
});

test("legacy direct postings, both child categories and archived history roll up exactly once; wallet moves never count",async()=>{
  const api=start(), [w,w2]=await api.get("/wallets");
  const add=(name,parentId)=>api.post("/categories",{name,type:"EXPENSE",parentId});
  const root=await add("Nhóm thử"), other=await add("Ngoài nhóm");
  const when="2040-04-12",period="?from=2040-04-01&to=2040-04-30";
  const post=(categoryId,amount,extra={})=>api.post("/transactions",{type:"EXPENSE",date:when,walletId:w.id,categoryId,amount,...extra});
  const legacy=await post(root.id,12000,{note:"Trước khi chia nhóm"});
  const c1=await add("Đồ uống",root.id), c2=await add("Bữa tối",root.id);
  const dayRows=()=>api.get("/transactions"+period+"&categoryId="+root.id);
  const historical=await api.patch("/transactions/"+legacy.id,{note:"Sửa ghi chú cũ",amount:15000});
  assert.equal(historical.categoryId,root.id);
  await assert.rejects(()=>post(root.id,100));
  const one=await post(c1.id,35000), two=await post(c2.id,25000);
  await assert.rejects(()=>api.patch("/transactions/"+one.id,{categoryId:root.id}));
  await post(c1.id,10000,{date:"2040-03-31"});await post(c2.id,20000,{date:"2040-05-01"});
  await post(other.id,9000);
  await post(null,700000,{type:"TRANSFER",toWalletId:w2.id});
  await post(null,-8000,{type:"ADJUSTMENT"});
  const income=firstLeaf(await api.get("/categories"),"INCOME");
  await post(income.id,22000,{type:"INCOME"});
  await api.patch("/categories/"+c1.id,{archived:true});
  assert.equal((await api.patch("/transactions/"+one.id,{note:"Sửa sau khi lưu trữ"})).categoryId,c1.id);
  await assert.rejects(()=>post(c1.id,35000));
  const ids=rows=>rows.map(x=>x.id).sort();
  assert.deepEqual(ids(await dayRows()),[legacy.id,one.id,two.id].sort());
  assert.deepEqual(ids(await api.get("/transactions"+period+"&categoryId="+c1.id)),[one.id]);
  const parentBudget=await api.post("/budgets",{categoryId:root.id,month:"2040-04",limit:100000});
  const childBudget=await api.post("/budgets",{categoryId:c2.id,month:"2040-04",limit:30000});
  assert.equal(parentBudget.spent,75000);assert.equal(parentBudget.remaining,25000);
  assert.equal(childBudget.spent,25000);assert.equal(childBudget.remaining,5000);
  const report=await api.get("/reports/summary"+period);
  const amounts=breakdown=>Object.fromEntries(breakdown.map(x=>[x.categoryId,x.amount]));
  assert.equal(report.income,22000);assert.equal(report.expense,84000);assert.equal(report.net,-62000);
  assert.deepEqual(amounts(report.byCategory),{[root.id]:15000,[c1.id]:35000,[c2.id]:25000,[other.id]:9000});
  assert.deepEqual(amounts(report.byParentCategory),{[root.id]:75000,[other.id]:9000});
  assert.equal(report.byDay[0].expense,84000);
  await api.patch("/categories/"+c2.id,{parentId:other.id});
  assert.equal((await api.get("/transactions/"+two.id)).categoryId,c2.id);
  assert.deepEqual(amounts((await api.get("/reports/summary"+period)).byParentCategory),{[root.id]:50000,[other.id]:34000});
  const budgets=await api.get("/budgets?month=2040-04");
  assert.equal(budgets.find(b=>b.id===parentBudget.id).spent,50000);
  assert.equal(budgets.find(b=>b.id===childBudget.id).spent,25000);
  // An archived child still makes the root a group. History must not change.
  await assert.rejects(()=>post(root.id,100));
  await api.patch("/categories/"+root.id,{archived:true});
  assert.equal((await api.patch("/transactions/"+legacy.id,{note:"Lịch sử giữ nguyên"})).categoryId,root.id);
  assert.deepEqual(ids(await dayRows()),[legacy.id,one.id].sort());
});

test("active recurring templates block invalidation; pausing preserves history and reactivation requires an active leaf",async()=>{
  const api=start();
  const w=await api.post("/wallets",{name:"Ví chu kỳ",type:"CASH"});
  const old=await api.post("/categories",{name:"Xưa",type:"EXPENSE"});
  const add=()=>api.post("/categories",{name:"Mới",type:"EXPENSE",parentId:old.id});
  const tx={type:"EXPENSE",amount:100,date:day(),walletId:w.id,categoryId:old.id};
  const draft={transaction:tx,nextDate:day(),frequency:"MONTHLY",active:true};
  const rule=await api.post("/recurring",draft);
  await assert.rejects(add);await assert.rejects(()=>api.patch("/categories/"+old.id,{archived:true}));
  await api.patch("/wallets/"+w.id,{archived:true});
  assert.equal((await api.patch("/recurring/"+rule.id,{active:false})).active,false);
  await api.patch("/wallets/"+w.id,{archived:false});
  const child=await add();
  assert.equal((await api.patch("/recurring/"+rule.id,{transaction:{...tx,note:"Đổi ghi chú"}})).active,false);
  for(const op of [
    ()=>api.post("/recurring",draft),
    ()=>api.post("/recurring",{...draft,active:false}),
    ()=>api.patch("/recurring/"+rule.id,{active:true}),
  ]) await assert.rejects(op);
  const resumed=await api.patch("/recurring/"+rule.id,{active:true,transaction:{...tx,categoryId:child.id}});
  assert.equal(resumed.transaction.categoryId,child.id);assert.equal(resumed.active,true);
  await assert.rejects(()=>api.patch("/categories/"+child.id,{archived:true}));
  await api.patch("/recurring/"+rule.id,{active:false});
  await api.patch("/categories/"+child.id,{archived:true});
  await assert.rejects(()=>api.patch("/recurring/"+rule.id,{active:true}));
  await assert.rejects(()=>api.patch("/recurring/"+rule.id,{active:false,transaction:tx}));
  assert.equal((await api.get("/recurring")).find(r=>r.id===rule.id).transaction.categoryId,child.id);
});

test("demo search folds Vietnamese accents literally across note, category hierarchy and both transfer wallets",async()=>{
  const api=start(), [a,b]=await api.get("/wallets");
  const cats=await api.get("/categories"), c=cats.find(c=>c.name==="Cà phê");
  const query="?from=2040-07-01&to=2040-07-31";
  const post=extra=>api.post("/transactions",{date:"2040-07-12",walletId:a.id,amount:35000,...extra});
  const entry=await post({type:"EXPENSE",categoryId:c.id,note:"Đá xay 5%_đá"});
  const tr=await post({type:"TRANSFER",toWalletId:b.id,note:"Chia tiền"});
  await post({type:"EXPENSE",categoryId:c.id,note:"Ngoài kỳ",date:"2040-06-30"});
  const find=async q=>(await api.get("/transactions"+query+"&q="+encodeURIComponent(q))).map(x=>x.id).sort();
  for(const q of [" da xay ","ĐÁ XAY","%_","ca phe","AN UONG","đá xay"])
    assert.deepEqual(await find(q),[entry.id],q);
  assert.deepEqual(await find("tien mat"),[entry.id,tr.id].sort());
  assert.deepEqual(await find("ngan hang"),[tr.id]);
  assert.deepEqual(await find("khong ton tai"),[]);
});
