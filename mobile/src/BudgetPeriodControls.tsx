import React from "react";
import {View} from "react-native";
import {ActionRow,BottomSheet,Segment} from "./LedgerUI";
import {Caption,prettyMonth} from "./secondary";
import {space} from "./theme";
import type {BudgetApply,BudgetKind} from "./budgetPlanClient";

export function BudgetPeriodControls({existing,kind,month,onKind}:{existing:boolean;kind:BudgetKind;month:string;onKind:(v:BudgetKind)=>void}){
  return <View style={{gap:space.xs}}>
    {!existing&&
      <Segment options={[["MONTHLY","Hàng tháng"],["ONCE","Một tháng"]]} value={kind} onChange={onKind}/>}
    <Caption>{existing?"Áp dụng từ "+prettyMonth(month):(kind==="MONTHLY"?"Lặp lại từ "+prettyMonth(month):"Chỉ áp dụng "+prettyMonth(month))}</Caption>
  </View>;
}

export function BudgetRemoveSheet({month,close,choose}:{month:string;close:()=>void;choose:(mode:BudgetApply)=>void}){
  return <BottomSheet title="Xóa hạn mức" onClose={close}>
    <ActionRow label="Bỏ tháng này" caption={prettyMonth(month)} icon="calendar" danger onPress={()=>choose("MONTH")}/>
    <ActionRow label="Kết thúc từ tháng này" caption="Giữ nguyên các tháng trước" icon="trash" danger onPress={()=>choose("FUTURE")}/>
  </BottomSheet>;
}
