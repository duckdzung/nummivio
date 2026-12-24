/**
 * Volatile, single-user data store for the opt-in product tour. No storage,
 * fetch, platform modules, credentials, timers or background posting here.
 * Keep account/file operations on the real service, never silently fall back.
 */
type Item = { id: string };
type Wallet = Item & { name: string; type: string; icon: string; archived: boolean; openingBalance: number };
type Category = Item & { name: string; type: string; icon: string; archived: boolean; parentId: string | null };
type Tag = Item & { name: string };
type Entry = {
  type: string; amount: number; walletId: string; toWalletId: string | null;
  categoryId: string | null; date: string; note: string; tagIds: string[];
};
type Tx = Entry & Item & { createdAt: string; clientRequestId: string | null };
type Budget = Item & { month: string; categoryId: string; limit: number };
type Goal = Item & { name: string; targetAmount: number; targetDate: string; icon: string };
type Contribution = Item & { goalId: string; amount: number; date: string };
type Rule = Item & { transaction: Entry; nextDate: string; frequency: string; active: boolean };
type Fields = Record<string, unknown>;
const allTypes = ["EXPENSE", "INCOME", "TRANSFER", "ADJUSTMENT"];
const walletTypes = ["CASH", "BANK", "E_WALLET", "SAVINGS", "OTHER"];
const normalTypes = ["EXPENSE", "INCOME"];
const frequencies = ["WEEKLY", "MONTHLY", "YEARLY"];
const realOnly = "Tính năng này cần tài khoản thật, không khả dụng trong chế độ dùng thử.";
const fail = (message: string): never => { throw new Error(message); };
const obj = (v: unknown): Fields => v && typeof v === "object" && !Array.isArray(v) ? v as Fields : fail("Dữ liệu không hợp lệ.");
const text = (v: unknown, max: number, label: string, empty = false): string =>
  typeof v === "string" && v.length <= max && (empty || v.trim().length > 0) ? v.trim() : fail(label + " không hợp lệ.");
const choose = (v: unknown, options: string[], label: string): string =>
  typeof v === "string" && options.includes(v) ? v : fail(label + " không hợp lệ.");
const bool = (v: unknown): boolean => typeof v === "boolean" ? v : fail("Trạng thái không hợp lệ.");
// A tour session holds at most 2,000 created rows and each amount <= 10^12 VND.
// Even the sum across the entire demo then fits in JS safe integer precision.
const money = (v: unknown, signed = false, zero = false): number =>
  typeof v === "number" && Number.isSafeInteger(v) && Math.abs(v) <= 1e12 &&
  (signed || v >= 0) && (zero || v !== 0) ? v : fail("Số tiền dùng thử phải là số nguyên hợp lệ, tối đa 1.000 tỷ ₫.");
const dateStr = (d: Date) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2,"0"), String(d.getDate()).padStart(2,"0")].join("-");
function date(v: unknown): string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return fail("Ngày không hợp lệ.");
  const ms = Date.parse(v + "T12:00:00Z");
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0,10) === v ? v : fail("Ngày không hợp lệ.");
}
const monthStr = (v: unknown): string => typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(v) ? v : fail("Tháng không hợp lệ.");
const get = <T extends Item>(items: T[], id: unknown, label: string): T =>
  items.find(i => i.id === id) || fail("Không tìm thấy " + label + " trong sổ dùng thử.");
const remove = <T extends Item>(items: T[], id: string, label: string) => { const row = get(items,id,label); items.splice(items.indexOf(row),1); };
const upsert = <T extends Item>(items: T[], item: T) => { const i = items.findIndex(v => v.id === item.id); if(i < 0) items.push(item); else items[i] = item; return item; };
const clone = <T>(v:T):T => v == null ? v : JSON.parse(JSON.stringify(v)) as T;
const descDate = <T extends {date: string; id: string}>(a:T,b:T) => a.date < b.date ? 1 : a.date > b.date ? -1 : a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export class DemoStore {
  readonly profile = {
    id: "00000000-0000-4000-8000-000000000000", displayName: "Bạn dùng thử",
    email: "demo@nummivio.example", currency:"VND", locale:"vi", timezone:"Asia/Ho_Chi_Minh",
  };
  private wallets: Wallet[] = [];
  private categories: Category[] = [];
  private tags: Tag[] = [];
  private txs: Tx[] = [];
  private budgets: Budget[] = [];
  private goals: Goal[] = [];
  private contributions: Contribution[] = [];
  private rules: Rule[] = [];
  private seq = 0;
  private readonly now: () => Date;
  constructor(now: () => Date = () => new Date()) { this.now = now; this.seed(); }
  private id() {
    if (this.seq >= 2000) fail("Đã hết dung lượng phiên dùng thử. Thoát và mở lại để bắt đầu từ mẫu.");
    return "00000000-0000-4000-8000-" + (++this.seq).toString(16).padStart(12,"0");
  }
  private seed() {
    const now=this.now(), y=now.getFullYear(), m=now.getMonth(), today=now.getDate();
    const current=(d:number)=>dateStr(new Date(y,m,Math.min(d,today),12));
    const offset=(months:number,d:number)=>dateStr(new Date(y,m+months,d,12));
    const w=(name:string,type:string,icon:string,openingBalance:number)=>upsert(this.wallets,{id:this.id(),name,type,icon,openingBalance,archived:false}).id;
    const c=(name:string,type:string,icon:string)=>upsert(this.categories,{id:this.id(),name,type,icon,archived:false,parentId:null}).id;
    const cash=w("Tiền mặt","CASH","cash",900000), bank=w("Tài khoản ngân hàng","BANK","bank",4600000), digital=w("Ví điện tử","E_WALLET","ewallet",250000);
    const food=c("Ăn uống","EXPENSE","food"), coffee=c("Cà phê","EXPENSE","coffee"), transit=c("Di chuyển","EXPENSE","transport"), shop=c("Mua sắm","EXPENSE","shopping"), bills=c("Hóa đơn","EXPENSE","utilities"), fun=c("Giải trí","EXPENSE","entertainment");
    const salary=c("Lương","INCOME","salary"); c("Thu nhập khác","INCOME","income");
    const daily=upsert(this.tags,{id:this.id(),name:"hằng ngày"}).id;
    const work=upsert(this.tags,{id:this.id(),name:"công việc"}).id;
    const tx=(type:string,amount:number,walletId:string,categoryId:string|null,day:string,note:string,tagIds:string[]=[],toWalletId:string|null=null)=>{
      this.txs.push({id:this.id(),type,amount,walletId,categoryId,date:day,note,tagIds,toWalletId,createdAt:day+"T08:00:00Z",clientRequestId:null});
    };
    tx("INCOME",12000000,bank,salary,offset(-1,1),"Lương tháng trước",[work]);
    tx("EXPENSE",2600000,bank,bills,offset(-1,4),"Tiền nhà và điện nước");
    tx("EXPENSE",850000,bank,shop,offset(-1,16),"Kệ sách");
    tx("EXPENSE",175000,cash,food,offset(-1,22),"Bữa tối cuối tuần");
    tx("INCOME",12500000,bank,salary,current(1),"Lương tháng này",[work]);
    tx("EXPENSE",2600000,bank,bills,current(3),"Tiền nhà và điện nước");
    tx("TRANSFER",500000,bank,null,current(5),"Nạp ví điện tử",[],digital);
    tx("EXPENSE",235000,digital,shop,current(7),"Đồ dùng trong nhà");
    tx("EXPENSE",38000,cash,coffee,current(10),"Cà phê sáng",[daily]);
    tx("EXPENSE",120000,cash,transit,current(13),"Đổ xăng");
    tx("EXPENSE",145000,digital,fun,current(16),"Vé xem phim");
    tx("EXPENSE",69000,cash,food,current(19),"Bữa trưa văn phòng",[work]);
    tx("EXPENSE",55000,cash,coffee,current(today),"Cà phê cuối ngày",[daily]);
    this.budgets.push({id:this.id(),categoryId:food,month:current(1).slice(0,7),limit:1800000},{id:this.id(),categoryId:coffee,month:current(1).slice(0,7),limit:400000});
    const goal=upsert(this.goals,{id:this.id(),name:"Chuyến đi Đà Lạt",targetAmount:6000000,targetDate:offset(3,20),icon:"goal"});
    this.contributions.push({id:this.id(),goalId:goal.id,amount:950000,date:offset(-1,24)},{id:this.id(),goalId:goal.id,amount:650000,date:current(9)});
    this.rules.push({id:this.id(),frequency:"MONTHLY",nextDate:offset(1,3),active:true,transaction:{type:"EXPENSE",amount:2600000,walletId:bank,toWalletId:null,categoryId:bills,date:offset(1,3),note:"Tiền nhà và điện nước",tagIds:[]}});
  }
  private entry(b:Fields):Entry {
    const type=choose(b.type,allTypes,"Loại giao dịch"), amount=money(b.amount,type==="ADJUSTMENT");
    const w=get(this.wallets,b.walletId,"ví"); if(w.archived) fail("Ví đã lưu trữ.");
    let toWalletId: string|null=null, categoryId: string|null=null;
    if(type==="TRANSFER") {
      const t=get(this.wallets,b.toWalletId,"ví nhận"); if(t.archived || t.id===w.id) fail("Chọn hai ví đang hoạt động khác nhau."); toWalletId=t.id;
    } else if(b.toWalletId!=null) fail("Chỉ chuyển ví mới có ví nhận.");
    if(normalTypes.includes(type)) {
      const c=get(this.categories,b.categoryId,"danh mục"); if(c.archived || c.type!==type) fail("Danh mục không phù hợp.");categoryId=c.id;
    } else if(b.categoryId!=null) fail("Giao dịch này không dùng danh mục.");
    const raw=b.tagIds ?? []; if(!Array.isArray(raw) || raw.length>50) return fail("Nhãn không hợp lệ.");
    const tagIds=raw.map(x=>get(this.tags,x,"nhãn").id);
    if(new Set(tagIds).size!==tagIds.length) fail("Nhãn trùng lặp.");
    return {type,amount,walletId:w.id,toWalletId,categoryId,date:date(b.date),note:text(b.note??"",2000,"Ghi chú",true),tagIds};
  }
  private walletViews() {
    const balances=new Map(this.wallets.map(w=>[w.id,w.openingBalance]));
    for(const t of this.txs){
      const sign=t.type==="EXPENSE" || t.type==="TRANSFER"?-1:1;
      balances.set(t.walletId,(balances.get(t.walletId)||0)+sign*t.amount);
      if(t.toWalletId) balances.set(t.toWalletId,(balances.get(t.toWalletId)||0)+t.amount);
    }
    return this.wallets.map(w=>({...w,balance:balances.get(w.id)!})).sort((a,b)=>Number(a.archived)-Number(b.archived));
  }
  private period(params:Map<string,string>) {
    const from=params.has("from")?date(params.get("from")):"0001-01-01", to=params.has("to")?date(params.get("to")):"9999-12-31";
    if(from>to) fail("Khoảng thời gian không hợp lệ.");
    return this.txs.filter(t=>t.date>=from && t.date<=to);
  }
  private summary(params:Map<string,string>) {
    const day=new Map<string,{date:string;income:number;expense:number}>(), category=new Map<string,number>();
    const byWallet=this.walletViews().map(w=>({walletId:w.id,balance:w.balance,income:0,expense:0})), wi=new Map(byWallet.map(w=>[w.walletId,w]));
    let income=0,expense=0;
    for(const t of this.period(params)) {
      if(!normalTypes.includes(t.type)) continue;
      const v=day.get(t.date)||{date:t.date,income:0,expense:0}, k=t.type==="INCOME"?"income":"expense";
      v[k]+=t.amount; day.set(t.date,v); wi.get(t.walletId)![k]+=t.amount;
      if(k==="income") income+=t.amount; else {expense+=t.amount;const id=t.categoryId!;category.set(id,(category.get(id)||0)+t.amount);}
    }
    return {income,expense,net:income-expense,balance:byWallet.reduce((v,w)=>v+w.balance,0),byWallet,
      byDay:[...day.values()].sort((a,b)=>a.date.localeCompare(b.date)),
      byCategory:[...category].map(([categoryId,amount])=>({categoryId,amount})).sort((a,b)=>b.amount-a.amount)};
  }
  private budgetView(b:Budget) {
    const spent=this.txs.filter(t=>t.type==="EXPENSE" && t.categoryId===b.categoryId && t.date.slice(0,7)===b.month).reduce((s,t)=>s+t.amount,0);
    return {...b,spent,remaining:b.limit-spent};
  }
  private goalView(g:Goal) {return {...g,savedAmount:this.contributions.filter(c=>c.goalId===g.id).reduce((s,c)=>s+c.amount,0)};}
  request<T>(method:string,path:string,body?:unknown):T {
    // Detach request/response objects so screen state never aliases the local ledger.
    return clone(this.route(method,path,body)) as T;
  }
  private route(m:string,raw:string,body?:unknown):unknown {
    if(!raw.startsWith("/") || raw.startsWith("//")) return fail(realOnly);
    const [pathname,query=""]=raw.split("?");
    const seg=pathname.slice(1).split("/"),[resource,id,sub,subId]=seg, noId=seg.length===1, one=seg.length===2;
    const q=new Map<string,string>();
    for(const pair of query.split("&").filter(Boolean)) {
      const ix=pair.indexOf("="), key=ix<0?pair:pair.slice(0,ix), value=ix<0?"":pair.slice(ix+1);
      q.set(decodeURIComponent(key),decodeURIComponent(value.replace(/\+/g," ")));
    }
    const b=body===undefined?{}:obj(body), post=m==="POST" && noId, patch=m==="PATCH" && one, del=m==="DELETE" && one;
    if(resource==="me" && noId) {
      if(m==="GET") return this.profile;
      if(m==="PATCH"){
        const name=text(b.displayName??this.profile.displayName,100,"Tên"), tz=text(b.timezone??this.profile.timezone,100,"Múi giờ");
        try {new Intl.DateTimeFormat("vi",{timeZone:tz}).format(this.now());}catch{fail("Múi giờ không hợp lệ.");}
        this.profile.displayName=name;this.profile.timezone=tz;return this.profile;
      }
    }
    if(resource==="wallets") {
      if(m==="GET" && noId) return this.walletViews();
      if(post || patch) {
        const old=patch?get(this.wallets,id,"ví"):undefined;
        if(old && b.openingBalance!==undefined) fail("Hãy ghi giao dịch điều chỉnh số dư.");
        const row={name:text(b.name??old?.name,100,"Tên ví"),type:choose(b.type??old?.type,walletTypes,"Loại ví"),
          icon:text(b.icon??old?.icon??"wallet",64,"Biểu tượng",true),archived:bool(b.archived??old?.archived??false),
          openingBalance:old?.openingBalance??money(b.openingBalance??0,true,true),id:old?.id??this.id()};
        upsert(this.wallets,row);return get(this.walletViews(),row.id,"ví");
      }
    }
    if(resource==="categories") {
      if(m==="GET" && noId) return this.categories.slice().sort((a,b)=>Number(a.archived)-Number(b.archived)||a.name.localeCompare(b.name));
      if(post || patch) {
        const old=patch?get(this.categories,id,"danh mục"):undefined;
        const type=choose(b.type??old?.type,normalTypes,"Loại danh mục");
        if(old && old.type!==type) fail("Không thể đổi loại danh mục.");
        if(b.parentId!=null) fail("Danh mục con chưa có trong sổ dùng thử.");
        return upsert(this.categories,{name:text(b.name??old?.name,100,"Tên danh mục"),type,icon:text(b.icon??old?.icon??"category",64,"Biểu tượng",true),
          parentId:null,archived:bool(b.archived??old?.archived??false),id:old?.id??this.id()});
      }
    }
    if(resource==="tags") {
      if(m==="GET" && noId) return this.tags.slice().sort((a,b)=>a.name.localeCompare(b.name));
      if(post){const name=text(b.name,100,"Tên nhãn");if(this.tags.some(t=>t.name===name))fail("Tên nhãn đã tồn tại.");return upsert(this.tags,{id:this.id(),name});}
      if(del){remove(this.tags,id,"nhãn");for(const t of this.txs)t.tagIds=t.tagIds.filter(i=>i!==id);for(const r of this.rules)r.transaction.tagIds=r.transaction.tagIds.filter(i=>i!==id);return;}
    }
    if(resource==="transactions") {
      if(m==="GET" && one) return get(this.txs,id,"giao dịch");
      if(m==="GET" && noId) return this.period(q).filter(t=>
        (!q.has("walletId")||t.walletId===q.get("walletId")||t.toWalletId===q.get("walletId")) &&
        (!q.has("categoryId")||t.categoryId===q.get("categoryId")) && (!q.has("type")||t.type===q.get("type")) &&
        (!q.has("tagId")||t.tagIds.includes(q.get("tagId")!)) && (!q.get("q")||t.note.toLowerCase().includes(q.get("q")!.toLowerCase()))).sort(descDate);
      if(post || patch) {
        const old=patch?get(this.txs,id,"giao dịch"):undefined;
        const rid=old?.clientRequestId??b.clientRequestId??null;
        if(rid!==null && (typeof rid!=="string" || !UUID.test(rid))) return fail("Mã giao dịch không hợp lệ.");
        if(post && rid){const existing=this.txs.find(t=>t.clientRequestId===rid);if(existing)return existing;}
        return upsert(this.txs,{...this.entry({...old,...b}),id:old?.id??this.id(),createdAt:old?.createdAt??this.now().toISOString(),clientRequestId:rid});
      }
      if(del){remove(this.txs,id,"giao dịch");return;}
    }
    if(pathname==="/reports/summary" && m==="GET") return this.summary(q);
    if(resource==="budgets") {
      if(m==="GET" && noId){const month=monthStr(q.get("month")??dateStr(this.now()).slice(0,7));return this.budgets.filter(x=>x.month===month).map(x=>this.budgetView(x));}
      if(post || patch) {
        const old=patch?get(this.budgets,id,"ngân sách"):undefined;
        const month=monthStr(old?.month??b.month), c=get(this.categories,old?.categoryId??b.categoryId,"danh mục");
        if(c.type!=="EXPENSE" || (!old && c.archived)) fail("Chọn danh mục chi đang hoạt động.");
        if(this.budgets.some(x=>x.id!==old?.id && x.categoryId===c.id && x.month===month))fail("Danh mục đã có ngân sách cho tháng này.");
        return this.budgetView(upsert(this.budgets,{categoryId:c.id,month,limit:money(b.limit??old?.limit),id:old?.id??this.id()}));
      }
      if(del){remove(this.budgets,id,"ngân sách");return;}
    }
    if(resource==="goals") {
      if(m==="GET" && noId) return this.goals.map(g=>this.goalView(g)).sort((a,b)=>a.targetDate.localeCompare(b.targetDate));
      if(post || patch){
        const old=patch?get(this.goals,id,"mục tiêu"):undefined;
        return this.goalView(upsert(this.goals,{name:text(b.name??old?.name,128,"Tên mục tiêu"),targetAmount:money(b.targetAmount??old?.targetAmount),
          targetDate:date(b.targetDate??old?.targetDate),icon:text(b.icon??old?.icon??"goal",64,"Biểu tượng",true),id:old?.id??this.id()}));
      }
      if(del){remove(this.goals,id,"mục tiêu");this.contributions=this.contributions.filter(c=>c.goalId!==id);return;}
      if(sub==="contributions"){
        const g=get(this.goals,id,"mục tiêu");
        if(seg.length===3 && m==="GET")return this.contributions.filter(c=>c.goalId===id).sort(descDate);
        if(seg.length===3 && m==="POST"){upsert(this.contributions,{goalId:id,amount:money(b.amount),date:date(b.date),id:this.id()});return this.goalView(g);}
        if(seg.length===4 && m==="DELETE"){if(get(this.contributions,subId,"khoản góp").goalId!==id) fail("Khoản góp không thuộc mục tiêu.");remove(this.contributions,subId,"khoản góp");return;}
      }
    }
    if(resource==="recurring") {
      if(m==="GET" && noId)return this.rules.slice().sort((a,b)=>a.nextDate.localeCompare(b.nextDate));
      if(post || patch){const old=patch?get(this.rules,id,"lịch"):undefined;
        return upsert(this.rules,{transaction:this.entry(obj(b.transaction??old?.transaction)),nextDate:date(b.nextDate??old?.nextDate),
          frequency:choose(b.frequency??old?.frequency,frequencies,"Chu kỳ"),active:bool(b.active??old?.active??true),id:old?.id??this.id()});
      }
      if(del){remove(this.rules,id,"lịch");return;}
    }
    return fail(realOnly);
  }
}
