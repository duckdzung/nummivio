import type {ApiClient} from "./api";

export type BudgetApply="MONTH"|"FUTURE";
export type BudgetPeriodRef={
  id:string;planId?:string;kind?:"MONTHLY";
  month:string;categoryId?:string|null;categoryIds?:string[];
};
export type BudgetDraft={
  month:string;name:string;icon:string;limit:number;categoryIds:string[];
};
type Client=Pick<ApiClient,"get"|"post"|"patch"|"del">;

export async function listBudgetPeriods<T extends BudgetPeriodRef>(api:Client,month:string):Promise<T[]>{
  return api.get<T[]>("/budget-plans?month="+encodeURIComponent(month));
}
const planPath=(b:BudgetPeriodRef)=>"/budget-plans/"+encodeURIComponent(b.planId||b.id)+"/periods/"+encodeURIComponent(b.month);

export function saveBudgetPeriod(api:Client,draft:BudgetDraft,item?:BudgetPeriodRef,apply:BudgetApply="FUTURE"){
  const {month,categoryIds,...identity}=draft;
  if(!item)return api.post("/budget-plans",{month,categoryIds,...identity});
  const previous=item.categoryIds?.length?item.categoryIds:item.categoryId?[item.categoryId]:[];
  const same=categoryIds.length===previous.length&&categoryIds.every(id=>previous.includes(id));
  const body={...identity,...(same?{}:{categoryIds})};
  return api.patch(planPath(item),{...body,apply});
}
export function removeBudgetPeriod(api:Client,item:BudgetPeriodRef,apply:BudgetApply="MONTH"){
  return api.del(planPath(item)+"?apply="+apply);
}
