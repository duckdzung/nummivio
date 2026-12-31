import React from "react";
import {ActionRow,BottomSheet} from "./LedgerUI";
import {prettyMonth} from "./secondary";
import type {BudgetApply} from "./budgetPlanClient";

export function BudgetRemoveSheet({month,close,choose}:{month:string;close:()=>void;choose:(mode:BudgetApply)=>void}){
  return <BottomSheet title="Xóa hạn mức" onClose={close}>
    <ActionRow label="Bỏ tháng này" caption={prettyMonth(month)} icon="calendar" danger onPress={()=>choose("MONTH")}/>
    <ActionRow label="Kết thúc từ tháng này" caption="Giữ nguyên các tháng trước" icon="trash" danger onPress={()=>choose("FUTURE")}/>
  </BottomSheet>;
}
