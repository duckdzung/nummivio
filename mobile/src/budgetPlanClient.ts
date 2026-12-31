import type {ApiClient} from "./api";

export type BudgetKind="ONCE"|"MONTHLY";
export type BudgetApply="MONTH"|"FUTURE";
export type BudgetPeriodRef={
  id:string;planId?:string;kind?:BudgetKind;
  month:string;categoryId?:string|null;categoryIds?:string[];
};
export type BudgetDraft={
  month:string;name:string;icon:string;limit:number;categoryIds:string[];
};
type Client=Pick<ApiClient,"get"|"post"|"patch"|"del">;
export const budgetKind=(b?:BudgetPeriodRef):BudgetKind=>b?.kind==="MONTHLY"||!!b?.planId?"MONTHLY":"ONCE";

export async function listBudgetPeriods<T extends BudgetPeriodRef>(api:Client,month:string):Promise<T[]>{
  const q="?month="+encodeURIComponent(month);
  const [oneMonth,recurring]=await Promise.all([api.get<T[]>("/budgets"+q),api.get<T[]>("/budget-plans"+q)]);
  return [...oneMonth,...recurring];
}
const planPath=(b:BudgetPeriodRef)=>"/budget-plans/"+encodeURIComponent(b.planId||b.id)+"/periods/"+encodeURIComponent(b.month);

export function saveBudgetPeriod(api:Client,draft:BudgetDraft,kind:BudgetKind,item?:BudgetPeriodRef,apply:BudgetApply="FUTURE"){
  const {month,categoryIds,...identity}=draft;
  if(!item)return api.post(kind==="MONTHLY"?"/budget-plans":"/budgets",{month,categoryIds,...identity});
  const previous=item.categoryIds?.length?item.categoryIds:item.categoryId?[item.categoryId]:[];
  const same=categoryIds.length===previous.length&&categoryIds.every(id=>previous.includes(id));
  const body={...identity,...(same?{}:{categoryIds})};
  if(budgetKind(item)==="MONTHLY")return api.patch(planPath(item),{...body,apply});
  if(kind==="MONTHLY")return api.post("/budget-plans/from-budget/"+encodeURIComponent(item.id),body);
  return api.patch("/budgets/"+encodeURIComponent(item.id),body);
}
export function removeBudgetPeriod(api:Client,item:BudgetPeriodRef,apply:BudgetApply="MONTH"){
  return api.del(budgetKind(item)==="MONTHLY"?planPath(item)+"?apply="+apply:"/budgets/"+encodeURIComponent(item.id));
}
