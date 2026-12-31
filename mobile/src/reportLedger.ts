/** Reports represent the selected period, including entries dated in the future.
 * Drill-downs consume that same set, rather than reloading a different ledger. */
import type {Category,Tx} from "./ledger";

export type ReportDrilldown =
  {mode:"cat";id:string|null;exact:boolean} |
  {mode:"wallet";id:string} |
  {mode:"day";date:string};

export function reportPeriodEntries(tx:Tx[],from:string,to:string,wallet?:string){
  return tx.filter(t=>t.date>=from&&t.date<=to&&(!wallet||t.walletId===wallet));
}

/** A category group includes entries recorded directly on the parent and all
 * its children. An exact drill-down shows only the selected category. */
export function reportDrilldownEntries(selected:Tx[],cats:Category[],filter:ReportDrilldown){
  if(filter.mode==="day")return selected.filter(t=>t.date===filter.date);
  if(filter.mode==="wallet")return selected.filter(t=>t.walletId===filter.id);
  const ids=new Set<string>();
  if(filter.id!==null){
    ids.add(filter.id);
    if(!filter.exact)for(const c of cats)if(c.parentId===filter.id)ids.add(c.id);
  }
  return selected.filter(t=>filter.id===null?(t.categoryId??null)===null:!!t.categoryId&&ids.has(t.categoryId));
}

/** Budget detail matches the union of configured category scopes, inclusive of
 * future-dated expenses in the selected month, across all wallets. */
export function budgetPeriodEntries(tx:Tx[],cats:Category[],categoryIds:string[],from:string,to:string){
  const ids=new Set(categoryIds),children=new Map<string,string[]>();
  for(const cat of cats)if(cat.parentId)children.set(cat.parentId,[...(children.get(cat.parentId)||[]),cat.id]);
  const queue=[...ids];
  for(let i=0;i<queue.length;i++)for(const child of children.get(queue[i])||[])if(!ids.has(child)){ids.add(child);queue.push(child);}
  return reportPeriodEntries(tx,from,to).filter(t=>t.type==="EXPENSE"&&!!t.categoryId&&ids.has(t.categoryId));
}
