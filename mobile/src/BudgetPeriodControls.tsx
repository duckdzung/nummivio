import React from "react";
import {View} from "react-native";
import {ActionRow,BottomSheet,Segment} from "./LedgerUI";
import {Caption,prettyMonth} from "./secondary";
import {space} from "./theme";
import type {BudgetApply,BudgetKind} from "./budgetPlanClient";

export function BudgetPeriodControls({existing,kind,apply,month,onKind,onApply}:{existing:boolean;kind:BudgetKind;apply:BudgetApply;month:string;onKind:(v:BudgetKind)=>void;onApply:(v:BudgetApply)=>void}){
  return <View style={{gap:space.xs}}>
    {existing?<Segment options={[["MONTH","Chỉ tháng này"],["FUTURE","Từ tháng này"]]} value={apply} onChange={onApply}/>:
      <Segment options={[["MONTHLY","Hàng tháng"],["ONCE","Một tháng"]]} value={kind} onChange={onKind}/>}
    <Caption>{existing?(apply==="FUTURE"?"Áp dụng ngay từ "+prettyMonth(month)+", giữ nguyên các tháng trước.":"Chỉ thay đổi "+prettyMonth(month)):(kind==="MONTHLY"?"Lặp lại từ "+prettyMonth(month):"Chỉ áp dụng "+prettyMonth(month))}</Caption>
  </View>;
}

export function BudgetRemoveSheet({month,close,choose}:{month:string;close:()=>void;choose:(mode:BudgetApply)=>void}){
  return <BottomSheet title="Xóa hạn mức" onClose={close}>
    <ActionRow label="Bỏ tháng này" caption={prettyMonth(month)} icon="calendar" danger onPress={()=>choose("MONTH")}/>
    <ActionRow label="Kết thúc từ tháng này" caption="Giữ nguyên các tháng trước" icon="trash" danger onPress={()=>choose("FUTURE")}/>
  </BottomSheet>;
}
