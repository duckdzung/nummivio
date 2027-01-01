export type TransactionPosition={anchorId:string;placement:"BEFORE"|"AFTER"};
type DayRow={id:string;date:string;index:number};

export function dropPosition(source:DayRow,anchor:DayRow,offset:number):TransactionPosition|undefined {
  if(anchor.date!==source.date||offset<0||offset>1)return;
  const before=offset<.5;
  // Both sides of the original row resolve to the same gap after removing it.
  const gap=anchor.index+(before?0:1);
  if(gap===source.index||gap===source.index+1)return;
  return {anchorId:anchor.id,placement:before?"BEFORE":"AFTER"};
}
