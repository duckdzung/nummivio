export type TransactionPosition={anchorId:string;placement:"BEFORE"|"AFTER"};
export type MoveTransaction=(id:string,position:TransactionPosition,options?:{undoing?:boolean;afterLanding?:Promise<void>})=>Promise<boolean>;
export type DayRow={id:string;date:string;index:number};
type DropGap={source:DayRow;gap:number;height:number};

export function dropPosition(source:DayRow,anchor:DayRow,offset:number):TransactionPosition|undefined {
  if(anchor.date!==source.date||offset<0||offset>1)return;
  const before=offset<.5;
  // Both sides of the original row resolve to the same gap after removing it.
  const gap=anchor.index+(before?0:1);
  if(gap===source.index||gap===source.index+1)return;
  return {anchorId:anchor.id,placement:before?"BEFORE":"AFTER"};
}

export function slotShift({slot,row}:{slot:DropGap;row:DayRow}){
  if(row.date!==slot.source.date)return 0;
  if(row.index>=slot.gap&&row.index<slot.source.index)return slot.height;
  if(row.index>slot.source.index&&row.index<slot.gap)return -slot.height;
  return 0;
}

export function placeInDay<T extends {id:string}>(entries:T[],source:T,position:TransactionPosition){
  const rest=entries.filter(entry=>entry.id!==source.id);
  const anchor=rest.findIndex(entry=>entry.id===position.anchorId);
  if(anchor<0)return entries;
  rest.splice(anchor+(position.placement==="AFTER"?1:0),0,source);
  return rest;
}
