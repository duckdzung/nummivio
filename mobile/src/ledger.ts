/** Read models and display rules shared by the transaction editor and the ledger. */
export type Wallet = {id:string; name:string; type:string; balance:number; openingBalance:number; icon?:string; archived:boolean; bankName?:string|null; rateBps?:number|null; termMonths?:number|null; startDate?:string|null; maturityDate?:string|null; principal?:number|null; closedDate?:string|null; actualInterest?:number|null};
export const spendable=(w:Pick<Wallet,"type"|"archived">)=>!w.archived&&w.type!=="SAVINGS";
export type Category = {id:string; name:string; type:string; icon?:string; parentId?:string|null; archived:boolean};
export type Tx = {id:string; type:string; amount:number; walletId:string; toWalletId?:string|null; categoryId?:string|null; date:string; note?:string|null; tagIds?:string[]; createdAt?:string; clientRequestId?:string|null; sortOrder?:number|null; interestFor?:string|null};
export type Books = {wallets:Wallet[];categories:Category[];transactions:Tx[]};
export type DraftRoute = {tx?:Tx; walletId?:string; date?:string; kind?:string};
export const kindNames:Record<string,string> = {EXPENSE:"Khoản chi",INCOME:"Khoản thu",TRANSFER:"Chuyển ví",ADJUSTMENT:"Điều chỉnh"};
export const walletKinds:Record<string,string>={CASH:"Tiền mặt",BANK:"Ngân hàng",E_WALLET:"Ví điện tử",SAVINGS:"Tiết kiệm",OTHER:"Khác"};
/** Common deposit terms offered by Vietnamese banks. */
export const savingsTerms=[1,3,6,9,12,13,15,18,24,36];
/** Maturity date of a term deposit; a day beyond the target month's last day clamps (31/1 +1 month → 28/2). */
export function addMonths(iso:string,months:number){
  const [y,m,d]=iso.split("-").map(Number),last=new Date(y,m-1+months+1,0,12).getDate();
  return isoLocal(new Date(y,m-1+months,Math.min(d,last),12));
}
/** Round once to VND, even when the intermediate product exceeds safe integer range. */
export function projectedInterest({principal,rateBps,termMonths}:Pick<Wallet,"principal"|"rateBps"|"termMonths">){
  if(!principal||!rateBps||!termMonths)return 0;
  return Number((BigInt(principal)*BigInt(rateBps)*BigInt(termMonths)+60000n)/120000n);
}
export function termStatus(date:string,today=isoLocal()){
  const days=(Date.parse(date)-Date.parse(today))/86400000;
  return days>0?`Còn ${days} ngày`:days===0?"Đáo hạn hôm nay":"Đã đến hạn";
}
const fmt = new Intl.NumberFormat("vi-VN");
export const money=(n:number)=>fmt.format(n)+" ₫";
export const signed=(n:number)=>(n<0?"−":n>0?"+":"")+money(Math.abs(n));
export const normalizeSearch=(s:string)=>s.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/đ/g,"d").replace(/\s+/g," ");
export const isoLocal=(d=new Date())=>[String(d.getFullYear()).padStart(4,"0"),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
export function atNoon(iso:string){const [y,m,d]=iso.split("-").map(Number);return new Date(y,m-1,d||1,12);}
export function relativeDay(n:number,from=new Date()){const d=new Date(from.getFullYear(),from.getMonth(),from.getDate()+n,12);return isoLocal(d);}
export const validDate=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&isoLocal(atNoon(s))===s;
export const monthLabel=(s:string)=>"Tháng "+Number(s.slice(5,7))+", "+s.slice(0,4);
export function shiftMonth(s:string,n:number){const d=atNoon(s+"-01");d.setMonth(d.getMonth()+n);return isoLocal(d).slice(0,7);}
export function shortDate(s:string,includeYear=false){if(!validDate(s))return "Chọn ngày";return s.slice(8,10)+"/"+s.slice(5,7)+(includeYear?"/"+s.slice(0,4):"");}
export function dayName(s:string,today=isoLocal()){return s===today?"Hôm nay":s===relativeDay(-1,atNoon(today))?"Hôm qua":"";}
export function dayDisplay(s:string,year=false,today=isoLocal()){const name=dayName(s,today);return (name?name+", ":"")+shortDate(s,year || s.slice(0,4)!==today.slice(0,4));}
export function searchWords({text,query}:{text:string;query:string}){
  const words=normalizeSearch(text);
  return normalizeSearch(query).split(" ").every(word=>words.includes(word));
}

export function categoryIndex(categories:readonly Category[]){
  const cats=new Map(categories.map(c=>[c.id,c]));
  // Even an archived child keeps a root from accepting direct postings.
  const parents=new Set(categories.flatMap(c=>c.parentId?[c.parentId]:[]));
  function path(id?:string|null){
    const c=id?cats.get(id):undefined;
    if(!c)return "";
    const parent=c.parentId?cats.get(c.parentId):undefined;
    return parent?parent.name+" › "+c.name:c.name;
  }
  function historyLabel(id:string,display:"path"|"name"="path"){
    const cat=cats.get(id);
    return (display==="path"?path(id):cat?.name||"")+(cat?.archived?" · Đã lưu trữ":"");
  }
  function leaf(c:Category){
    if(c.archived||parents.has(c.id))return false;
    if(!c.parentId)return true;
    const parent=cats.get(c.parentId);
    return !!parent&&!parent.parentId&&!parent.archived&&parent.type===c.type;
  }
  function accepts({id,kind}:{id:string;kind:string}){
    const c=cats.get(id);
    return !!c&&c.type===kind&&leaf(c);
  }
  function postingProblem({id,kind}:{id:string;kind:string}){
    if(accepts({id,kind}))return "";
    const cat=cats.get(id);
    if(!cat)return "Không tìm thấy danh mục trong sổ này.";
    if(cat.type!==kind)return path(id)+" không đúng loại thu/chi.";
    if(cat.archived)return path(id)+" đã lưu trữ. Khôi phục danh mục trước khi nhập.";
    if(parents.has(id))return cat.name+" là nhóm. Chọn một mục con.";
    return "Kiểm tra nhóm của "+cat.name+" trước khi nhập.";
  }
  function scopeLabel(id:string){
    return historyLabel(id)+(parents.has(id)?" · Cả nhóm":"");
  }
  return {cats,parents,path,historyLabel,scopeLabel,leaf,accepts,postingProblem};
}
export function makeIndex(books:Books){
  const wallets=new Map(books.wallets.map(w=>[w.id,w]));
  const walletName=(id?:string|null)=>id?wallets.get(id)?.name||"Ví đã xóa":"";
  return {...categoryIndex(books.categories),wallets,walletName};
}
export type Index=ReturnType<typeof makeIndex>;
export function movement(t:Tx,walletId?:string) {
  if(t.type==="TRANSFER") return !walletId?0:walletId===t.toWalletId?t.amount:walletId===t.walletId?-t.amount:0;
  return t.type==="EXPENSE"?-t.amount:t.amount;
}
export function txAmount(t:Tx,walletId?:string){return t.type==="TRANSFER"&&!walletId?"↔ "+money(t.amount):signed(movement(t,walletId));}
export function walletPath(t:Tx,i:Index){return i.walletName(t.walletId)+(t.type==="TRANSFER"&&t.toWalletId?" → "+i.walletName(t.toWalletId):"");}
export function sortTx(ts:Tx[]){
  return [...ts].sort((a,b)=>b.date.localeCompare(a.date)
    ||(a.sortOrder??0)-(b.sortOrder??0)
    ||(b.createdAt||"").localeCompare(a.createdAt||"")
    ||a.id.localeCompare(b.id));
}
export function groupDays(ts:Tx[],walletId?:string){
  const days=new Map<string,{title:string;data:Tx[];net:number}>();
  for(const t of ts){let day=days.get(t.date);if(!day){day={title:t.date,data:[],net:0};days.set(t.date,day);}day.data.push(t);day.net+=movement(t,walletId);}
  return [...days.values()];
}
export function recentLeaves(ts:Tx[],kind:string,i:Index,max=3){
  const seen=new Set<string>(), out:Category[]=[];
  for(const t of ts){const c=t.categoryId?i.cats.get(t.categoryId):undefined;if(t.type!==kind||!c||!i.leaf(c)||seen.has(c.id))continue;seen.add(c.id);out.push(c);if(out.length>=max)break;}
  return out;
}
/** Balance after saving an adjustment. Every entry counts immediately, whatever its date,
 * and an edited one first gives back what it already contributed. */
export function balanceAfterAdjustment(wallet:Wallet,amount:number,old?:Tx){
  return wallet.balance-(old&&old.walletId===wallet.id?movement(old,wallet.id):0)+amount;
}
/** The ledger after one entry was saved (or removed), without downloading the history again. */
export const withEntry=(ts:Tx[],saved:Tx)=>sortTx([...ts.filter(t=>t.id!==saved.id),saved]);
export const withoutEntry=(ts:Tx[],id:string)=>ts.filter(t=>t.id!==id);
/** Undoing a deletion posts the entry again, so everything it refers to must still accept entries. */
export function canRestore(t:Tx,i:Index){
  const usable=(id?:string|null)=>!!id&&i.wallets.get(id)?.archived===false;
  if(!usable(t.walletId)||t.type==="TRANSFER"&&!usable(t.toWalletId))return false;
  if(t.type!=="EXPENSE"&&t.type!=="INCOME")return true;
  const c=t.categoryId?i.cats.get(t.categoryId):undefined;return !!c&&c.type===t.type&&i.leaf(c);
}
export function matches(t:Tx,i:Index,criteria:{month?:string;year?:string;query?:string;kind?:string;wallet?:string;category?:string}){
  const {month,year,kind,wallet,category}=criteria;
  if(month&&!t.date.startsWith(month+"-")||year&&!t.date.startsWith(year+"-")||kind&&t.type!==kind||wallet&&t.walletId!==wallet&&t.toWalletId!==wallet)return false;
  if(category&&t.categoryId!==category&&(!t.categoryId||i.cats.get(t.categoryId)?.parentId!==category))return false;
  const q=normalizeSearch(criteria.query||"");
  if(!q)return true;
  const words=normalizeSearch([t.note,i.path(t.categoryId),walletPath(t,i),kindNames[t.type],t.date,shortDate(t.date,true),money(t.amount),String(t.amount)].join(" "));
  return q.split(" ").every(w=>words.includes(w));
}
