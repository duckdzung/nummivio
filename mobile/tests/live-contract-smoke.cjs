// Intentionally restricted to a disposable local Spring/embedded-Postgres fixture.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),ts=require("typescript"),crypto=require("node:crypto");
const url=new URL(process.env.EXPO_PUBLIC_API_URL||"http://invalid");
assert.equal(process.env.NUMMIVIO_TEST_FIXTURE,"1");
assert.equal(url.protocol,"http:");assert(["127.0.0.1","localhost"].includes(url.hostname));assert(url.port);
process.env.EXPO_PUBLIC_RELEASE_CHANNEL="development";
function load(name,deps={}){
 const source=fs.readFileSync(path.resolve(__dirname,"../src/"+name+".ts"),"utf8");
 const {outputText}=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}});
 const mod={exports:{}};new Function("module","exports","require","fetch",outputText)(mod,mod.exports,k=>deps[k],fetch);return mod.exports;
}
const {DemoStore}=load("demo"),config=load("releaseConfig");
const fixture=(memory=new Map())=>{
 const native={getItemAsync:async k=>memory.get(k)||null,setItemAsync:async(k,v)=>memory.set(k,v),deleteItemAsync:async k=>memory.delete(k)};
 const {ApiClient}=load("api",{"expo-secure-store":native,"./demo":{DemoStore},"./releaseConfig":config});
 return {api:new ApiClient(),memory};
};
const iso=d=>d.toISOString().slice(0,10);
(async()=>{
 const health=await fetch(new URL("/actuator/health/readiness",url));assert.equal(health.status,200);assert.equal((await health.json()).status,"UP");
 const a=fixture(),b=fixture(),api=a.api,other=b.api;
 const password="fixture-only-password-123",email=crypto.randomUUID()+"@example.invalid",invite=process.env.NUMMIVIO_TEST_INVITE;
 assert(invite);
 const registration={email,password,displayName:"Fixture"};
 await assert.rejects(api.auth("register",{...registration,inviteCode:"wrong"}),/mã mời|phép/);
 await api.auth("register",{...registration,inviteCode:invite});
 const account=await api.get("/me");assert.equal(account.email,email);
 const w=await api.post("/wallets",{name:"Cash fixture",type:"CASH",openingBalance:100000});
 const w2=await api.post("/wallets",{name:"Bank fixture",type:"BANK",openingBalance:50000});
 const root=await api.post("/categories",{type:"EXPENSE",name:"Fixture group",icon:"transport"});
 const child=await api.post("/categories",{type:"EXPENSE",name:"Fixture child",parentId:root.id,icon:"motorbike"});
 const c2=await api.post("/categories",{type:"EXPENSE",name:"Fixture other",icon:"other"});
 const income=(await api.get("/categories")).find(c=>c.type==="INCOME"&&!(c.archived));
 const cats=await api.get("/categories"),incomeLeaf=cats.find(c=>c.type==="INCOME"&&!c.archived&&!cats.some(x=>x.parentId===c.id));
 assert(incomeLeaf||income);
 const today=iso(new Date()),future=iso(new Date(Date.now()+3*86400000));
 const tx={type:"EXPENSE",walletId:w.id,categoryId:child.id,amount:15000,date:today,note:"Synthetic fixture",tagIds:[],clientRequestId:crypto.randomUUID()};
 const saved=await api.post("/transactions",tx);assert.equal((await api.post("/transactions",tx)).id,saved.id);
 await api.post("/transactions",{...tx,categoryId:c2.id,amount:5000,clientRequestId:crypto.randomUUID()});
 await api.post("/transactions",{...tx,type:"INCOME",categoryId:(incomeLeaf||income).id,amount:20000,clientRequestId:crypto.randomUUID()});
 await api.post("/transactions",{type:"TRANSFER",walletId:w.id,toWalletId:w2.id,amount:2000,date:today,tagIds:[],clientRequestId:crypto.randomUUID()});
 await api.post("/transactions",{...tx,amount:1000,date:future,clientRequestId:crypto.randomUUID()});
 const wallets=await api.get("/wallets");
 assert.equal(wallets.find(x=>x.id===w.id).balance,98000);
 assert.equal(wallets.find(x=>x.id===w2.id).balance,52000);
 const budget=await api.post("/budgets",{categoryIds:[root.id,c2.id],month:today.slice(0,7),limit:50000});
 const planned=future.slice(0,7)===today.slice(0,7)?1000:0;assert.equal(budget.planned,planned);assert.equal(budget.spent,20000+planned);
 assert.equal(budget.remaining,30000-planned);
 assert.equal((await api.get("/wallets")).find(x=>x.id===w.id).balance,98000,"Creating a budget must not debit the wallet");
 assert.equal((await api.get("/app-updates/android")).available,false);
 const report=await api.get("/reports/summary?from="+today+"&to="+today);
 assert.equal(report.income,20000);assert.equal(report.expense,20000);
 await other.auth("register",{...registration,email:crypto.randomUUID()+"@example.invalid",inviteCode:invite});
 await assert.rejects(other.get("/transactions/"+saved.id));
 const backup=await api.get("/backup");assert(backup.transactions.length>=5);
 await api.post("/backup/restore",backup);
 assert.equal((await api.get("/wallets")).reduce((n,w)=>n+w.balance,0),150000);
 const restored=fixture(a.memory).api;await restored.boot();assert.equal((await restored.get("/me")).id,account.id);
 await restored.logout();assert.equal(restored.session,null);
 await restored.auth("login",{email,password});assert.equal((await restored.get("/me")).id,account.id);
 await restored.del("/me");await restored.clear();await other.del("/me");await other.clear();
 const resetURL=new URL("/api/v1/auth/forgot-password",url);
 for(let i=0;i<5;i++){const response=await fetch(resetURL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:"none@example.invalid"})});assert.equal(response.status,503);}
 const throttled=await fetch(resetURL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:"none@example.invalid"})});assert.equal(throttled.status,429);assert(throttled.headers.get("retry-after"));
 console.log("Live mobile ApiClient ↔ Spring Boot ↔ PostgreSQL contract PASS: invite, auth, wallets, hierarchy, transfers, planned dates, budget, reports, isolation, backup/restore, session restart.");
})().catch(e=>{console.error(e.stack||e.message);process.exit(1)});
