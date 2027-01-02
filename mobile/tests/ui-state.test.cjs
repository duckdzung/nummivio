// Pure logic behind the screens: error copy, sign-in checks, interrupted entries.
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),ts=require("typescript");
function load(name,deps={},network){
 const source=fs.readFileSync(path.resolve(__dirname,"../src/"+name+".ts"),"utf8");
 const {outputText}=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}});
 const mod={exports:{}};new Function("module","exports","require","fetch",outputText)(mod,mod.exports,k=>{if(!(k in deps))throw Error("Unexpected dependency "+k);return deps[k];},network);return mod.exports;
}
const {errorMessage,passwordProblem,emailProblem}=load("errors"),{DraftVault}=load("draft");

test("every known server message becomes Vietnamese copy",()=>{
 const server=["Invalid credentials","Invalid input","Conflicting or invalid record","Record not found","Not found","Category not found","Tag not found","Request failed","Authentication required",
  "Invalid or expired reset code","Invalid or expired verification code","Email recovery is not configured","Update is not ready","Invalid amount","Invalid date","Invalid identifier","Invalid month","Invalid wallet","Invalid wallet, category or tag",
  "Select an active leaf category of the same type","Category type cannot change","Update or pause the recurring rule first",
  "Forbidden","Too many requests","Unexpected error","Network request failed","Some future server text",""];
 for(const context of [undefined,"login","register","forgot","reset"])for(const text of server){
  const shown=errorMessage(new Error(text),context);
  assert.match(shown,/[à-ỹđ]/i,text);if(text)assert(!shown.includes(text),text);assert(!/\b(invalid|error|not|record|failed)\b/i.test(shown),shown);
 }
});
test("sign-in errors name the actual problem and Vietnamese messages pass through",()=>{
 assert.equal(errorMessage(Error("Invalid credentials"),"login"),"Email hoặc mật khẩu không đúng.");
 assert.match(errorMessage(Error("Conflicting or invalid record"),"register"),/đã được đăng ký/);
 assert.match(errorMessage(Error("Invalid or expired reset code"),"reset"),/Mã không đúng/);assert.match(errorMessage(Error("Invalid or expired verification code")),/Mã không đúng/);
 const invite="Đăng ký chưa được cấp phép hoặc mã mời không hợp lệ.";
 assert.equal(errorMessage(Error(invite),"register"),invite);
 for(const odd of [undefined,null,{},42])assert.match(errorMessage(odd),/Chưa thực hiện được/);
});
test("password and email checks mirror the server limits",()=>{
 assert.match(passwordProblem("1234567"),/8 ký tự/);assert.equal(passwordProblem("12345678"),"");
 assert.equal(passwordProblem("a".repeat(72)),"");assert.match(passwordProblem("a".repeat(73)),/quá dài/);
 assert.match(passwordProblem("ệ".repeat(25)),/quá dài/); // 75 UTF-8 bytes in 25 characters
 assert.equal(emailProblem(" an@example.test "),"");for(const bad of ["an","an@","@x","a b@c"])assert(emailProblem(bad),bad);
});
test("an interrupted entry returns to its owner only and keeps its retry key",()=>{
 const vault=new DraftVault(),route={date:"2026-12-27"},entry={requestId:"r-1",kind:"EXPENSE",digits:"75000",neg:false,source:"w",target:"",category:"c",date:"2026-12-27",note:"Ăn trưa"};
 vault.keep("u1",route,entry);assert(vault.pending);assert.equal(vault.peek("u2"),null);
 vault.claim("u1");assert.deepEqual(vault.peek("u1"),{route,entry});assert.equal(vault.peek("u1").entry.requestId,"r-1");
 vault.claim("u2");assert(!vault.pending);assert.equal(vault.peek("u1"),null);
 vault.keep("u1",route,entry);vault.clear();assert.equal(vault.peek("u1"),null);
});
const {balanceAfterAdjustment,canRestore,makeIndex,matches,withEntry,withoutEntry,sortTx}=load("ledger"),{zoneChoices,zoneName,zoneId}=load("timezones");
test("an adjustment previews the balance the server will hold",()=>{
 const w={id:"w",name:"Tiền mặt",type:"CASH",balance:100000,openingBalance:0,archived:false},today="2026-12-27",old=(amount,date=today,walletId="w")=>({id:"t",type:"ADJUSTMENT",amount,walletId,date});
 assert.equal(balanceAfterAdjustment(w,-30000,undefined),70000);
 assert.equal(balanceAfterAdjustment(w,5000,old(20000)),85000); // replaces the old amount
 assert.equal(balanceAfterAdjustment(w,5000,old(20000,"2026-12-30")),85000); // every entry counts, whatever its date
 assert.equal(balanceAfterAdjustment(w,5000,old(20000,today,"other")),105000);
});
test("undo is offered only when the entry can be posted again",()=>{
 const wallet=(id,archived=false)=>({id,name:id,type:"CASH",balance:0,openingBalance:0,archived}),cat=(id,o={})=>({id,name:id,type:"EXPENSE",parentId:"root",archived:false,...o});
 const i=makeIndex({wallets:[wallet("a"),wallet("b"),wallet("old",true)],categories:[cat("root",{parentId:null}),cat("food"),cat("gone",{archived:true})],transactions:[]});
 const t=(o={})=>({id:"t",type:"EXPENSE",amount:1000,walletId:"a",categoryId:"food",date:"2026-12-27",...o});
 assert(canRestore(t(),i));for(const o of [{walletId:"old"},{walletId:"missing"},{categoryId:"gone"},{categoryId:"root"},{categoryId:null},{type:"INCOME"}])assert(!canRestore(t(o),i),JSON.stringify(o));
 assert(canRestore(t({type:"TRANSFER",categoryId:null,toWalletId:"b"}),i));assert(!canRestore(t({type:"TRANSFER",categoryId:null,toWalletId:"old"}),i));
 assert(canRestore(t({type:"ADJUSTMENT",categoryId:null,amount:-1000}),i));
});
test("a saved entry lands where a full reload would put it, once",()=>{
 const t=(id,date,o={})=>({id,type:"EXPENSE",amount:1000,walletId:"a",categoryId:"c",date,createdAt:date+"T08:00:00Z",...o}),list=sortTx([t("1","2026-12-20"),t("2","2026-12-25"),t("3","2026-12-27")]);
 const added=t("4","2026-12-25",{createdAt:"2026-12-27T09:00:00Z"});assert.deepEqual(withEntry(list,added),sortTx([...list,added]));
 const moved={...list.find(x=>x.id==="1"),date:"2026-12-28",amount:5};const next=withEntry(list,moved);assert.equal(next.length,3);assert.equal(next[0].amount,5);
 assert.deepEqual(withoutEntry(list,"2").map(x=>x.id),["3","1"]);assert.equal(list.length,3);
});
test("ledger search spans history by default and respects explicit period and filters",()=>{
  const entry={id:"t",type:"EXPENSE",amount:125000,walletId:"cash",categoryId:"home",date:"2025-12-27",note:"Kệ sách"};
  const index=makeIndex({wallets:[],categories:[],transactions:[entry]});
  assert(matches(entry,index,{query:"ke sach"}));
  assert(matches(entry,index,{query:"ke sach",month:"2025-12"}));
  assert(matches(entry,index,{query:"ke sach",year:"2025",wallet:"cash",kind:"EXPENSE",category:"home"}));
  assert(!matches(entry,index,{query:"ke sach",month:"2026-01"}));
  assert(!matches(entry,index,{query:"ke sach",year:"2026"}));
  assert(!matches(entry,index,{query:"ke sach",wallet:"other"}));
});
test("manual order stays within its date and new entries remain at the top of that day",()=>{
  const day="2027-01-01";
  const ranked=[{id:"a",date:day,sortOrder:2,createdAt:`${day}T14:00:00Z`},
    {id:"b",date:day,sortOrder:1,createdAt:`${day}T08:00:00Z`},
    {id:"next",date:"2027-01-02",sortOrder:3}];
  assert.deepEqual(sortTx(ranked).map(t=>t.id),["next","b","a"]);
  assert.deepEqual(withEntry(ranked,{id:"new",date:day,sortOrder:null}).map(t=>t.id),["next","new","b","a"]);
});
const {dropPosition,placeInDay,slotShift}=load("transactionOrder");
test("drop uses the actual row midpoint and only a changed gap in the source day",()=>{
  const date="2027-01-01";
  const first={id:"first",date,index:0},source={id:"source",date,index:1},last={id:"last",date,index:2};
  assert.deepEqual(dropPosition(source,first,.49),{anchorId:"first",placement:"BEFORE"});
  assert.deepEqual(dropPosition(source,last,.5),{anchorId:"last",placement:"AFTER"});
  for(const [row,y] of [[first,-.1],[first,.5],[source,.5],[last,.49],[last,1.1],[{...last,date:"2026-12-31"},.8]]){
    assert.equal(dropPosition(source,row,y),undefined);
  }
});
test("the drop slot moves only rows between the source and the gap, by the lifted row's height",()=>{
  const date="2027-01-01";
  const rows=[0,1,2,3,4].map(index=>({id:String(index),date,index}));
  rows.push({id:"other",date:"2026-12-31",index:2});
  const source=rows[2],height=97;
  assert.deepEqual(rows.map(row=>slotShift({slot:{source,gap:1,height},row})),[0,97,0,0,0,0]);
  assert.deepEqual(rows.map(row=>slotShift({slot:{source,gap:5,height},row})),[0,0,0,-97,-97,0]);
});

test("the landed day uses the drop order without replacing its transaction objects",()=>{
  const first={id:"first"},source={id:"source"},last={id:"last"};
  const day=[first,source,last];
  const up=placeInDay(day,source,{anchorId:first.id,placement:"BEFORE"});
  const down=placeInDay(day,source,{anchorId:last.id,placement:"AFTER"});
  assert.deepEqual(up,[source,first,last]);
  assert.deepEqual(down,[first,last,source]);
  assert.equal(up[0],source);
  assert.equal(down[1],last);
  assert.deepEqual(day,[first,source,last]);
});
const {reportPeriodEntries,reportDrilldownEntries,budgetPeriodEntries}=load("reportLedger");
const {reportChartColors}=load("reportChartColors");
test("report slices resolve colliding IDs without changing color when amounts reorder",()=>{
  const palette=["green","gold","blue","rose","purple","olive","brown","teal"];
  const ids=["a","i","b","q","c"]; // a, i and q all prefer gold.
  const colors=reportChartColors(ids,palette);
  assert.equal(new Set(colors.values()).size,ids.length);
  assert.equal(colors.get("a"),"gold");
  assert.equal(colors.get("b"),"blue");
  assert.equal(colors.get("c"),"rose");
  assert.deepEqual(reportChartColors([...ids].reverse(),palette),colors);

  const overflow=reportChartColors([...ids,"d","e","f","g","h","j"],palette);
  assert.equal(overflow.size,11);
  assert.deepEqual(new Set(overflow.values()),new Set(palette));
});
test("report drill-downs use the identical period and wallet, including future entries",()=>{
  const cats=[{id:"fun",parentId:null},{id:"travel",parentId:"fun"},{id:"movie",parentId:"fun"},{id:"food",parentId:null}];
  const t=(id,categoryId,date="2026-12-30",o={})=>({id,categoryId,date,type:"EXPENSE",walletId:"cash",amount:1000,...o});
  const tx=[
    t("direct","fun"),t("future","travel","2026-12-31"),t("child","movie"),t("other","food"),
    t("no-cat",null),t("no-cat-undefined",undefined),t("other-wallet","travel","2026-12-31",{walletId:"bank"}),
    t("outside","travel","2027-01-01"),t("income","travel","2026-12-31",{type:"INCOME"}),t("old","travel","2026-11-30")
  ];
  const selected=reportPeriodEntries(tx,"2026-12-01","2026-12-31","cash").filter(x=>x.type==="EXPENSE");
  const filter=f=>reportDrilldownEntries(selected,cats,f).map(x=>x.id);
  assert.deepEqual(filter({mode:"cat",id:"fun",exact:false}),["direct","future","child"]);
  assert.deepEqual(filter({mode:"cat",id:"fun",exact:true}),["direct"]);
  assert.deepEqual(filter({mode:"cat",id:"travel",exact:true}),["future"]);
  assert.deepEqual(filter({mode:"cat",id:null,exact:true}),["no-cat","no-cat-undefined"]);
  assert.deepEqual(filter({mode:"wallet",id:"cash"}),["direct","future","child","other","no-cat","no-cat-undefined"]);
  assert.deepEqual(filter({mode:"day",date:"2026-12-31"}),["future"]);
  const all=reportPeriodEntries(tx,"2026-01-01","2026-12-31").filter(x=>x.type==="EXPENSE");
  assert.deepEqual(reportDrilldownEntries(all,cats,{mode:"cat",id:"travel",exact:true}).map(x=>x.id),["future","other-wallet","old"]);
  const upcoming=reportPeriodEntries([t("future-period","travel","2099-01-23")],"2099-01-01","2099-01-31","cash");
  assert.deepEqual(reportDrilldownEntries(upcoming,cats,{mode:"cat",id:"fun",exact:false}).map(x=>x.id),["future-period"]);
});
const {calculateMoney,moneyKey}=load("moneyMath");
test("calculator exact integer arithmetic and precedence",()=>{
  assert.equal(calculateMoney(["50000","+","20000","×","3"]),"110000");
  assert.equal(calculateMoney(["100","÷","3"]),"33");
  assert.equal(calculateMoney(["5","÷","2"]),"3");
  assert.equal(calculateMoney(["8999999999999999","+","1"]),"9000000000000000");
});
test("calculator refuses incomplete, negative, zero-divisor and over-limit results",()=>{
  for(const expression of [["50","+"],["1","−","2"],["1","÷","0"],["9000000000000000","+","1"]])assert.throws(()=>calculateMoney(expression));
});
test("number-key input permits double/triple zero and exact limit",()=>{
  assert.equal(moneyKey("5","000"),"5000");assert.equal(moneyKey("5","00"),"500");assert.equal(moneyKey("9000000000000000","1"),"9000000000000000");
});
test("time zones read as places and keep whatever is already saved",()=>{
 assert.equal(zoneId("Asia/Saigon"),"Asia/Ho_Chi_Minh");assert.equal(zoneName("Asia/Saigon"),"Việt Nam");assert.equal(zoneName("Africa/Cairo"),"Africa/Cairo");
 const list=zoneChoices("Africa/Cairo","Asia/Tokyo");assert.equal(list[0].id,"Asia/Tokyo");assert(list[0].meta);assert.equal(list[1].id,"Africa/Cairo");
 assert.equal(new Set(list.map(x=>x.id)).size,list.length);
 for(const {id} of list)assert.doesNotThrow(()=>new Intl.DateTimeFormat("vi",{timeZone:id}),id);
});
const session={accessToken:"a",refreshToken:"r",user:{id:"u1",email:"an@example.test",displayName:"An"}};
function client(network){
 const store={getItemAsync:async()=>null,setItemAsync:async()=>{},deleteItemAsync:async()=>{}};
  const {ApiClient}=load("api",{"./sessionStore":store,"./releaseConfig":load("releaseConfig")},network);
 const api=new ApiClient(),events=[];api.onAuth=(s,reason)=>events.push([s&&s.user.id,reason]);return {api,events};
}
const reply=(status,body)=>({status,ok:status<300,text:async()=>body===undefined?"":JSON.stringify(body)});
test("a signed-out user cannot read or write the ledger",async()=>{
  process.env.EXPO_PUBLIC_API_URL="http://localhost:8080";
  const calls=[];
  const {api,events}=client(async url=>{calls.push(url);return reply(204);});
  await api.boot();
  await assert.rejects(api.get("/wallets"),/Vui lòng đăng nhập/);
  await assert.rejects(api.post("/transactions",{}),/Vui lòng đăng nhập/);
  assert.deepEqual(calls,[]);
  assert.deepEqual(events,[]);
});
test("logging out discards a pending ledger response",async()=>{
  process.env.EXPO_PUBLIC_API_URL="http://localhost:8080";
  let resolveRead;
  const read=new Promise(resolve=>{resolveRead=resolve;});
  const {api}=client(async url=>{
    if(url.endsWith("/auth/login"))return reply(200,session);
    if(url.endsWith("/auth/logout"))return reply(204);
    return read;
  });
  await api.auth("login",{});
  const pending=api.get("/wallets");
  await api.logout();
  resolveRead(reply(200,[{id:"old-wallet"}]));
  await assert.rejects(pending,/Phiên đăng nhập đã thay đổi/);
});
test("concurrent 401s share one refresh and retry with the rotated session",async()=>{
  process.env.EXPO_PUBLIC_API_URL="http://localhost:8080";
  const rotated={...session,accessToken:"b",refreshToken:"s"};
  const refreshes=[], writes=[];
  const {api}=client(async (url,request)=>{
    if(url.endsWith("/auth/login"))return reply(200,session);
    if(url.endsWith("/auth/refresh")){
      refreshes.push([JSON.parse(request.body),request.headers.Authorization]);
      return reply(200,rotated);
    }
    if(request.method==="POST")writes.push(JSON.parse(request.body));
    return request.headers.Authorization==="Bearer b"?reply(200,{ok:true}):reply(401);
  });
  await api.auth("login",{});
  const entry={clientRequestId:"same-on-retry",amount:15000};
  assert.deepEqual(await Promise.all([api.post("/transactions",entry),api.get("/wallets")]),[{ok:true},{ok:true}]);
  assert.deepEqual(refreshes,[[{refreshToken:"r"},undefined]]);
  assert.deepEqual(writes,[entry,entry]);
  assert.deepEqual(api.session,rotated);
});
test("logout during refresh revokes the rotated token without restoring the session",async()=>{
  process.env.EXPO_PUBLIC_API_URL="http://localhost:8080";
  let startRefresh, finishRefresh;
  const started=new Promise(resolve=>{startRefresh=resolve;});
  const response=new Promise(resolve=>{finishRefresh=resolve;});
  const revocations=[];
  const {api,events}=client(async (url,request)=>{
    if(url.endsWith("/auth/login"))return reply(200,session);
    if(url.endsWith("/auth/refresh")){startRefresh();return response;}
    if(url.endsWith("/auth/logout")){
      revocations.push([JSON.parse(request.body),request.headers.Authorization]);
      return reply(204);
    }
    return reply(401);
  });
  await api.auth("login",{});
  const pending=assert.rejects(api.get("/wallets"),/Phiên đăng nhập đã thay đổi/);
  await started;
  const logout=api.logout();
  assert.equal(api.session,null);
  finishRefresh(reply(200,{...session,accessToken:"b",refreshToken:"s"}));
  await Promise.all([logout,pending]);
  assert.deepEqual(revocations,[[{refreshToken:"s"},undefined]]);
  assert.deepEqual(events,[["u1",undefined],[null,undefined]]);
});
test("a throttled refresh keeps the session for the next request",async()=>{
  process.env.EXPO_PUBLIC_API_URL="http://localhost:8080";
  const rotated={...session,accessToken:"b",refreshToken:"s"};
  let attempts=0;
  const {api,events}=client(async (url,request)=>{
    if(url.endsWith("/auth/login"))return reply(200,session);
    if(url.endsWith("/auth/refresh"))return ++attempts===1?reply(429):reply(200,rotated);
    return request.headers.Authorization==="Bearer b"?reply(200,[]):reply(401);
  });
  await api.auth("login",{});
  await assert.rejects(api.get("/wallets"),/Quá nhiều yêu cầu/);
  assert.deepEqual(api.session,session);
  assert.deepEqual(events,[["u1",undefined]]);
  assert.deepEqual(await api.get("/wallets"),[]);
  assert.deepEqual(api.session,rotated);
});
test("only a session the server ended reports expiry",async()=>{
 process.env.EXPO_PUBLIC_API_URL="http://localhost:8080";
 let mode="ok";
 const network=async url=>{
  if(url.endsWith("/auth/login"))return reply(200,session);if(url.endsWith("/auth/logout"))return reply(204);
  if(url.endsWith("/auth/refresh"))return mode==="refused"?reply(401,{message:"Authentication required"}):reply(200,{...session,accessToken:"b"});
  return mode==="ok"?reply(200,[]):reply(401,{message:"Authentication required"});
 };
 const {api,events}=client(network);
 await api.auth("login",{});await api.logout();assert.deepEqual(events,[["u1",undefined],[null,undefined]]);
 for(const failure of ["refused","rejected-again"]){
  events.length=0;mode="ok";await api.auth("login",{});mode=failure;
  await assert.rejects(()=>api.get("/wallets"));assert.equal(api.session,null);assert.deepEqual(events.at(-1),[null,"expired"],failure);
 }
});
test("a sign-up waiting for an emailed code signs in only after the code",async()=>{
 process.env.EXPO_PUBLIC_API_URL="http://localhost:8080";const sent=[];
 const {api,events}=client(async(url,request)=>{
  sent.push([url.split("/auth/")[1],JSON.parse(request.body)]);
  if(url.endsWith("/auth/register"))return reply(202,{verificationId:"v1"});
  return JSON.parse(request.body).code==="123456"?reply(200,session):reply(400,{message:"Invalid or expired verification code"});
 });
 assert.equal(await api.auth("register",{email:"an@example.test"}),"v1");assert.equal(api.session,null);assert.deepEqual(events,[]);
 await assert.rejects(()=>api.auth("verify-email",{verificationId:"v1",code:"000000"}));assert.equal(api.session,null);
 assert.equal(await api.auth("verify-email",{verificationId:"v1",code:"123456"}),null);assert.deepEqual(events,[["u1",undefined]]);
 assert.deepEqual(sent.at(-1),["verify-email",{verificationId:"v1",code:"123456"}]);
 const other=client(async()=>reply(202,{verificationId:"v2"}));await assert.rejects(()=>other.api.auth("login",{}),/không hợp lệ/);assert.equal(other.api.session,null);
});

const {budgetName,budgetIcon,budgetIcons,budgetEditorName,budgetNameProblem,budgetIdentityPayload,budgetPercent,budgetUsage,BUDGET_NAME_MAX}=load("budgetIdentity");
test("budget identity stays separate from category labels, with legacy fallback",()=>{
 assert.equal(budgetName({name:"Gia đình",icon:"family"},"Ăn uống + Mua sắm"),"Gia đình");
 assert.equal(budgetName({name:"Gia đình",icon:"family"},"Nhóm đổi tên"),"Gia đình");
 assert.equal(budgetName({name:null,icon:null},"Ăn uống"),"Ăn uống");
 assert.equal(budgetIcon({icon:"family"},"food"),"family");assert.equal(budgetIcon({icon:null},"coffee"),"coffee");
 assert.equal(budgetIcon({icon:"unknown"}),"budget");assert.equal(budgetIcon({icon:null},"home"),"budget");
 assert.equal(new Set(budgetIcons.map(x=>x.id)).size,budgetIcons.length);
 const manifest=JSON.parse(fs.readFileSync(path.resolve(__dirname,"../assets/brand/soft-icons.json"),"utf8"));
 assert(budgetIcons.every(x=>Object.prototype.hasOwnProperty.call(manifest,x.id)));
});
test("new budget form requires a valid name and keeps chosen glyph",()=>{
 assert.deepEqual(budgetIdentityPayload("  Chi tiêu gia đình  ","gift"),{name:"Chi tiêu gia đình",icon:"gift"});
 assert.match(budgetNameProblem("  "),/Nhập tên/);assert.throws(()=>budgetIdentityPayload("  ","budget"));
 assert(budgetNameProblem("a".repeat(BUDGET_NAME_MAX+1)));
 assert(budgetNameProblem("a\nb"));
 const longLegacy=budgetEditorName("a".repeat(127)+"😀"+"a".repeat(30));assert(longLegacy.length<=BUDGET_NAME_MAX);assert.equal(budgetNameProblem(longLegacy),"");
});

test("budget cards and gauges share spending thresholds and distinguish full from over limit",()=>{
  const limit=100_000;
  for(const context of ["card","overview","detail"]){
    const card=context==="card";
    const excess=card?"Vượt":"Vượt hạn mức";
    for(const [spent,tone,label] of [
      [0,"positive",card?"Còn":"Còn lại"],
      [79_999,"positive",card?"Còn":"Còn lại"],
      [80_000,"warning",card?"Sắp hết · còn":"Sắp hết · còn lại"],
      [99_999,"warning",card?"Sắp hết · còn":"Sắp hết · còn lại"],
      [100_000,"warning","Đã hết hạn mức"],
      [100_001,"danger",excess],
    ]){
      assert.deepEqual(budgetUsage(spent,limit,context),{tone,label,remaining:limit-spent});
    }
  }
});

test("budget percentage preserves status boundaries when rounding",()=>{
  assert.equal(budgetPercent(1_009_000,11_000_000),"9,2%");
  for(const [spent,pct] of [[0,"0%"],[1,"<0,1%"],[79_999,"<80%"],[80_000,"80%"],[99_999,"<100%"],[100_000,"100%"],[100_001,">100%"],[125_500,"125,5%"]]){
    assert.equal(budgetPercent(spent,100_000),pct);
  }
});

test("budget detail includes all expenses covered by selected scopes, once per transaction",()=>{
  const cats=[{id:"food"},{id:"cafe",parentId:"food"},{id:"fuel"},{id:"unrelated"}];
  const t=(id,categoryId,date="2027-01-02",type="EXPENSE",walletId="cash")=>({id,categoryId,date,type,walletId,amount:1000});
  const tx=[t("parent","food"),t("child","cafe"),t("future","fuel","2027-01-31","EXPENSE","bank"),t("unrelated","unrelated"),t("old","food","2026-12-31"),t("next","food","2027-02-01"),t("income","food","2027-01-02","INCOME"),t("transfer","food","2027-01-02","TRANSFER"),t("none",null)];
  assert.deepEqual(budgetPeriodEntries(tx,cats,["food","cafe","fuel"],"2027-01-01","2027-01-31").map(x=>x.id),["parent","child","future"]);
  assert.deepEqual(budgetPeriodEntries(tx,cats,["cafe"],"2027-01-01","2027-01-31").map(x=>x.id),["child"]);
});

test("budget category summaries keep selected scopes compact",()=>{
 const {budgetCategorySummary}=load("budgetIdentity");
 const cats=Array.from({length:30},(_,i)=>({id:String(i),name:["Xăng xe","Gửi xe"][i]||"Mục "+i}));
 const ids=cats.map(x=>x.id),summary=(n,narrow=false)=>budgetCategorySummary(cats,ids.slice(0,n),narrow);
 assert.deepEqual(summary(0),{title:"Chọn danh mục",overflow:0});
 assert.deepEqual(summary(1),{title:"Xăng xe",overflow:0});
 assert.deepEqual(summary(2),{title:"Xăng xe, Gửi xe",overflow:0});
 assert.deepEqual(summary(4),{title:"Xăng xe, Gửi xe",overflow:2});
 assert.deepEqual(summary(30),{title:"Xăng xe, Gửi xe",overflow:28});
 assert.deepEqual(summary(30,true),{title:"30 danh mục",overflow:0});
 assert.deepEqual(budgetCategorySummary(cats,["missing"]),{title:"Danh mục",overflow:0});
});

const {categoryIndex,searchWords}=load("ledger");
const categoryFixture=[
 {id:"food",name:"Ăn uống"},{id:"coffee",name:"Cà phê",parentId:"food"},
 {id:"other",name:"Khác"},{id:"coffee2",name:"Cà phê",parentId:"other"},
 {id:"standalone",name:"Điện thoại"},{id:"empty",name:"Đồ cũ"},
 {id:"archived",name:"Máy ảnh",parentId:"empty",archived:true},
 {id:"pay",name:"Lương",type:"INCOME"}
].map(c=>({type:"EXPENSE",archived:false,...c}));

test("category lookup matches words across Vietnamese paths and distinguishes history",()=>{
 const index=categoryIndex(categoryFixture);
 const hits=query=>categoryFixture.filter(c=>searchWords({text:index.path(c.id),query})).map(c=>c.id);
 assert.deepEqual(hits(" Ca  PHE "),["coffee","coffee2"]);
 assert.equal(index.scopeLabel("food"),"Ăn uống · Cả nhóm");
 assert.equal(index.scopeLabel("coffee"),"Ăn uống › Cà phê");
 assert.deepEqual(hits("PHÊ an uong"),["coffee"]);
 assert.deepEqual(hits("do cu may"),["archived"]);
 assert.equal(index.historyLabel("archived"),"Đồ cũ › Máy ảnh · Đã lưu trữ");
 assert.equal(index.historyLabel("food"),"Ăn uống");
 assert.equal(index.historyLabel("missing"),"");
});
test("entry and recurring choices require a valid active leaf, even with only archived children",()=>{
 const cats=[...categoryFixture,...[
  {id:"incomeGroup",type:"INCOME"},{id:"wrong",parentId:"incomeGroup"},{id:"nested",parentId:"coffee"},
  {id:"missing",parentId:"unknown"},{id:"retired",archived:true},{id:"blocked",parentId:"retired"}
 ].map(c=>({name:c.id,type:"EXPENSE",archived:false,...c}))];
 const index=categoryIndex(cats);
 assert.equal(index.parents.has("empty"),true);
 assert.equal(index.accepts({id:"empty",kind:"EXPENSE"}),false);
 assert.equal(index.accepts({id:"pay",kind:"EXPENSE"}),false);
 assert.equal(index.accepts({id:"pay",kind:"INCOME"}),true);
 assert.deepEqual(cats.filter(c=>index.accepts({id:c.id,kind:"EXPENSE"})).map(c=>c.id),["coffee2","standalone"]);
});

test("a selected budget group replaces exact children and covers new children",()=>{
 const {includeBudgetCategory}=load("budgetIdentity");
 const add=(selected,category)=>includeBudgetCategory({selected,category,cats:categoryFixture});
 assert.deepEqual(add(["coffee","coffee2"],{id:"food"}),["coffee2","food"]);
 assert.deepEqual(add(["food"],{id:"new",parentId:"food"}),["food"]);
 assert.deepEqual(add(["food"],{id:"coffee2",parentId:"other"}),["food","coffee2"]);
 assert.deepEqual(add(["food"],{id:"food"}),["food"]);
});

test("CSV preview identifies the unavailable category without exposing IDs",()=>{
 const index=categoryIndex(categoryFixture);
 const issue=id=>index.postingProblem({id,kind:"EXPENSE"});
 assert.equal(issue("coffee"),"");
 assert.match(issue("food"),/Ăn uống là nhóm/);
 assert.match(issue("archived"),/Đồ cũ › Máy ảnh đã lưu trữ/);
 assert.match(issue("pay"),/Lương không đúng loại/);
 assert.equal(issue("missing-id"),"Không tìm thấy danh mục trong sổ này.");
});

test("savings helpers clamp month ends and estimate interest",()=>{
 const {addMonths,projectedInterest,spendable,termStatus}=load("ledger");
 assert.equal(addMonths("2027-01-31",1),"2027-02-28");
 assert.equal(addMonths("2028-01-31",1),"2028-02-29");
 assert.equal(addMonths("2027-01-02",12),"2028-01-02");
 assert.equal(addMonths("2027-11-15",3),"2028-02-15");
 const book={type:"SAVINGS",principal:100000000,balance:0,archived:false,rateBps:470,termMonths:12};
 assert.equal(projectedInterest(book),4700000);
 assert.equal(projectedInterest({...book,principal:5000,rateBps:1}),1);
 assert.equal(spendable(book),false);
 assert.equal(spendable({type:"BANK",archived:true}),false);
 assert.equal(spendable({type:"CASH",archived:false}),true);
 assert.equal(termStatus("2028-03-01","2028-02-28"),"Còn 2 ngày");
 assert.equal(termStatus("2028-03-01","2028-03-01"),"Đáo hạn hôm nay");
 assert.equal(termStatus("2028-03-01","2028-03-02"),"Đã đến hạn");
 assert.equal(projectedInterest({...book,rateBps:null}),0);
 assert.equal(projectedInterest({id:"w",name:"x",type:"CASH",balance:5,openingBalance:0,archived:false}),0);
});
