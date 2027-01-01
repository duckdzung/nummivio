import type {IconName} from "./brand";

type Identity={name?:string|null;icon?:string|null};
export const BUDGET_NAME_MAX=128;
export const budgetIcons:{id:IconName;label:string}[]=[
  {id:"budget",label:"Ngân sách"},{id:"food",label:"Ăn uống"},{id:"coffee",label:"Cà phê"},{id:"market",label:"Đi chợ"},
  {id:"transport",label:"Di chuyển"},{id:"motorbike",label:"Xe máy"},{id:"housing",label:"Nhà ở"},{id:"utilities",label:"Hóa đơn"},
  {id:"shopping",label:"Mua sắm"},{id:"clothing",label:"Quần áo"},{id:"entertainment",label:"Giải trí"},{id:"travel",label:"Du lịch"},
  {id:"health",label:"Sức khỏe"},{id:"education",label:"Học tập"},{id:"family",label:"Gia đình"},{id:"pet",label:"Thú cưng"},
  {id:"gift",label:"Quà tặng"},{id:"fitness",label:"Thể thao"},{id:"work",label:"Công việc"},{id:"phone",label:"Điện thoại"},
  {id:"subscriptions",label:"Đăng ký"},{id:"insurance",label:"Bảo hiểm"},{id:"tax",label:"Thuế"},{id:"savings",label:"Tiết kiệm"},
  {id:"beauty",label:"Làm đẹp"},{id:"baby",label:"Em bé"},{id:"beer",label:"Nhậu"},{id:"car",label:"Ô tô"},{id:"charity",label:"Từ thiện"},{id:"game",label:"Game"},{id:"gold",label:"Vàng"},{id:"loan",label:"Vay nợ"},{id:"music",label:"Nhạc"},{id:"repair",label:"Sửa chữa"},{id:"wedding",label:"Đám cưới"},{id:"wifi",label:"Internet"},
  {id:"investment",label:"Đầu tư"},{id:"cash",label:"Tiền mặt"},{id:"bank",label:"Ngân hàng"},{id:"wallet",label:"Ví"},
  {id:"card",label:"Thẻ"},{id:"ewallet",label:"Ví điện tử"},{id:"goal",label:"Mục tiêu"},{id:"other",label:"Khác"},
  {id:"expense",label:"Khoản chi"},{id:"income",label:"Khoản thu"},{id:"salary",label:"Lương"},
];
const choices=new Set<string>(budgetIcons.map(x=>x.id));
export function budgetName(identity:Identity,legacyTitle:string):string {
  return identity.name?.trim()||legacyTitle||"Hạn mức";
}
export function budgetIcon(identity:Identity,legacyIcon:IconName="budget"):IconName {
  if(identity.icon&&choices.has(identity.icon))return identity.icon as IconName;
  return choices.has(legacyIcon)?legacyIcon:"budget";
}
/** Only old, unnamed budgets need a suggested name; never auto-name new ones. */
export function budgetEditorName(title:string):string {
  return title.length<=BUDGET_NAME_MAX?title:title.slice(0,BUDGET_NAME_MAX-1).replace(/[\uD800-\uDBFF]$/,"").trimEnd()+"…";
}
export function budgetNameProblem(name:string):string {
  if(!name.trim())return "Nhập tên ngân sách.";
  if(name.trim().length>BUDGET_NAME_MAX)return "Tên ngân sách quá dài.";
  if(/[\u0000-\u001F\u007F-\u009F]/.test(name.trim()))return "Tên ngân sách không hợp lệ.";
  return "";
}
export function budgetIdentityPayload(name:string,icon:IconName) {
  const problem=budgetNameProblem(name);
  if(problem)throw Error(problem);
  return {name:name.trim(),icon};
}

/** A planned expense already counts toward a budget forecast, not cash spent. */
export function budgetBalanceLabel(remaining:number,planned:number,context:"card"|"overview"|"detail",warning=false):string {
  if(remaining<0)return planned>0?"Dự kiến vượt":context==="card"?"Vượt":context==="overview"?"Vượt ngân sách":"Vượt hạn mức";
  if(context==="card"&&remaining===0)return planned>0?"Dự kiến hết hạn mức":"Đã hết hạn mức";
  if(planned>0)return "Dự kiến còn";
  return context==="card"?(warning?"Sắp hết · còn":"Còn"):"Còn lại";
}
export function budgetSpendLabel(planned:number):string{return planned>0?"Chi + dự kiến":"Đã chi"}

/** Budget API spent includes planned expenses. Clamp the arc at its limit,
 * but keep overspend in the numeric label. */
export function budgetGaugeFractions(spent:number,planned:number,limit:number) {
  const actual=Math.max(0,spent-Math.max(0,planned));
  if(!(limit>0))return {actual:0,forecast:0};
  const used=Math.min(1,actual/limit);
  return {actual:used,forecast:Math.min(1-used,Math.max(0,planned)/limit)};
}

/** Show at most two short labels; the picker retains the full selected paths. */
export function budgetCategorySummary(cats:readonly {id:string;name:string;parentId?:string|null}[],selected:readonly string[],narrow=false) {
  const count=selected.length;
  if(!count)return {title:"Chọn danh mục",overflow:0};
  if(narrow)return {title:count+" danh mục",overflow:0};
  const labels=selected.slice(0,2).map(id=>cats.find(cat=>cat.id===id)?.name||"Danh mục");
  // Longer labels remain available in the full picker and accessibility text.
  return {title:labels.join(", "),overflow:Math.max(0,count-2)};
}

/** A selected group covers all its children, including a child created mid-draft. */
export function includeBudgetCategory({selected,category,cats}:{
  selected:string[];category:{id:string;parentId?:string|null};cats:readonly {id:string;parentId?:string|null}[]
}){
  if(selected.includes(category.id)||category.parentId&&selected.includes(category.parentId))return selected;
  const children=new Set(cats.filter(c=>c.parentId===category.id).map(c=>c.id));
  return [...selected.filter(id=>!children.has(id)),category.id];
}
