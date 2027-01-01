import {BudgetRemoveSheet} from "../BudgetPeriodControls";
import {listBudgetPeriods,saveBudgetPeriod,removeBudgetPeriod,type BudgetApply,type BudgetPeriodRef} from "../budgetPlanClient";
import {AppUpdateSetting} from "../AppUpdate";
import {CategoryList} from "../CategoryList";
import {CategorySheet} from "../CategorySheet";
import {CategoryEditor} from "../CategoryEditor";
import {SelectField,SelectionSheet} from "../Selection";
import {RouteSwitcher} from "../motion";
import {DayGroup} from "../TransactionRows";
import {zoneChoices,zoneId,zoneName} from "../timezones";
import {categoryIndex,searchWords,makeIndex,groupDays,sortTx,type Books,type Category as Cat} from "../ledger";
import {reportPeriodEntries,reportDrilldownEntries,budgetPeriodEntries} from "../reportLedger";
import React, { useEffect, useRef, useState } from "react";
import {Keyboard,Platform,ScrollView,View,useWindowDimensions} from "react-native";
import {Pressable} from "../Pressable";
import {AppText as Text} from "../Typography";
import {fileText,shareFile} from "../files";
import type { ApiClient } from "../api";
import {useTheme,font,space,radius} from "../theme";
import { categoryIcon, Icon, walletIcon, type IconName } from "../brand";
import { Field } from "../components";
import { CalendarField } from "../Calendar";
import { IconPicker } from "../WalletEditor";
import { includeBudgetCategory, budgetCategorySummary, budgetEditorName, budgetIcon, budgetIcons, budgetIdentityPayload, budgetName, budgetNameProblem, budgetBalanceLabel, budgetSpendLabel, BUDGET_NAME_MAX } from "../budgetIdentity";
import { MoneyField } from "../MoneyInput";
import { BudgetGauge, CategoryBars, DayBars } from "../ReportVisualization";
import { Popup, SearchBox, BottomSheet, Segment, IconButton, Words, ActionRow, restoreFocus } from "../LedgerUI";
import { LockSetting } from "../AppLock";
import {
  Action, amount, Big, Caption, cleanDate, errorMessage, Empty, fmtSigned, Heading, iso, Label, Line, money, Notice,
  Overlay, Pending, Scene, PeriodChoice, PickerField, prettyDay, prettyMonth, Progress, Scope, Screen, useAction, useBack, useConfirmDialog, useData,
} from "../secondary";

type Props = { api: ApiClient; onChanged?:(message?:string)=>void; onFeedback?:(message:string)=>void; onLogout?:()=>void; onClose?:()=>void; active?:boolean; refreshKey?:number; onDepthChange?:(deep:boolean)=>void; onSignedOutFeedback?:(message:string)=>void; onRefresh?:()=>void; onLoadError?:(failed:boolean)=>void; };
type NormalType = "EXPENSE"|"INCOME";
type Wallet = { id:string; name:string; type:string; icon?:string; archived:boolean };
type Tag = { id:string; name:string };
type Profile = {id:string;displayName:string;email:string;timezone:string};
type Entry = { type:string;amount:number;walletId:string;toWalletId?:string|null;categoryId?:string|null;date:string;note?:string|null;tagIds?:string[] };
type Tx = Entry & {id:string;clientRequestId?:string|null};
type EditTx = {id:string;type:string;amount:number;walletId:string;toWalletId?:string;categoryId?:string;date:string;note?:string;tagIds:string[]};
type Budget = BudgetPeriodRef & {name?:string|null;icon?:string|null;limit:number;spent:number;planned?:number;remaining:number};
type Goal = {id:string;name:string;targetAmount:number;targetDate:string;savedAmount:number;icon?:IconName};
type Contribution = {id:string;date:string;amount:number};
type Frequency = "WEEKLY"|"MONTHLY"|"YEARLY";
type Rule = {id:string;transaction:Entry;frequency:Frequency;nextDate:string;active:boolean};
const frequencies:Record<Frequency,string>={WEEKLY:"Hàng tuần",MONTHLY:"Hàng tháng",YEARLY:"Hàng năm"};
const typeLabels:Record<string,string>={EXPENSE:"Khoản chi",INCOME:"Khoản thu",TRANSFER:"Chuyển ví",ADJUSTMENT:"Điều chỉnh số dư"};
const types=[["EXPENSE","Chi"],["INCOME","Thu"]] as const;
const catBy=(cats:Cat[],id?:string|null)=>cats.find(c=>c.id===id);
const hasKids=(cats:Cat[],id:string)=>cats.some(c=>c.parentId===id);
const getWallet=(wallets:Wallet[],id?:string|null)=>wallets.find(w=>w.id===id)?.name||"Ví";
function pathOf(cats:Cat[],id?:string|null) {
  const cat=catBy(cats,id); if(!cat)return "Không phân loại";
  const root=catBy(cats,cat.parentId);
  return root?root.name+" › "+cat.name:cat.name;
}
function catGlyph(cats:Cat[],id?:string|null) {const c=catBy(cats,id);return categoryIcon(c?.name||"",c?.type||"EXPENSE",c?.icon)}
// Category creation commits separately. Keep the draft mounted until its own save or cancel.
function useDraftCategories({cats,close,saved}:{cats:Cat[];close:()=>void;saved:(message:string)=>void}){
  const [created,update]=useState<Cat[]>([]);
  return {
    categories:created.length?[...cats,...created.filter(cat=>!cats.some(existing=>existing.id===cat.id))]:cats,
    addCategory:(cat:Cat)=>update(list=>[...list,cat]),
    exit:()=>created.length?saved("Đã lưu danh mục mới."):close()
  };
}
function signedTx(x:Entry,walletId?:string) {
  if(x.type==="TRANSFER")return walletId?fmtSigned(x.walletId===walletId?-x.amount:x.amount):"↔ "+money(x.amount);
  return fmtSigned(x.type==="EXPENSE"?-x.amount:x.amount);
}
function editModel(x:Tx):EditTx{return {...x,toWalletId:x.toWalletId??undefined,categoryId:x.categoryId??undefined,note:x.note??undefined,tagIds:x.tagIds||[]}}
function useFormExit(close:()=>void,busy:boolean) {
  const dirty=useRef(false);const touch=()=>{dirty.current=true};const {ask,dialog}=useConfirmDialog();
  const cancel=()=>{if(busy)return;if(!dirty.current){close();return}ask("Bỏ thay đổi?","Thay đổi chưa lưu sẽ bị mất.",close,"Bỏ thay đổi",true,"Tiếp tục sửa")};
  return {touch,cancel,reset:()=>{dirty.current=false},ask,dialog};
}
function Save({action,label,submit,disabled=false,reason}:{action:ReturnType<typeof useAction>;label:string;submit:()=>void;disabled?:boolean;reason?:string}) {
  return <><Notice error={action.error}/>{disabled&&!action.error&&!!reason&&<View style={{paddingBottom:5,alignItems:"center"}}><Caption>{reason}</Caption></View>}<Action label={label} go={submit} icon="check" busy={action.busy} disabled={disabled||action.busy} tone="primary"/></>
}
function percent(value:number,max:number) {
  const pct=max>0?100*value/max:0;
  // Don't round 99.6% to "100%" or an overspend of 0.1% to "100%".
  return (pct>0&&pct<1?"<1":pct>100&&pct<101?">100":Math.floor(pct).toLocaleString("vi-VN"))+"%";
}
function PlanRow({title,subtitle,numbers,numbersLabel,status,icon,pctValue,max,go,inset=0,danger=false,warning=false,compactBudget=false}:{
  title:string;subtitle?:string;numbers:string;numbersLabel?:string;status:string;icon:IconName;pctValue:number;max:number;go:()=>void;inset?:number;danger?:boolean;warning?:boolean;compactBudget?:boolean
}){
  const c=useTheme(),pct=percent(pctValue,max);
  return <Pressable accessibilityRole="button" accessibilityLabel={[title,subtitle,pct,numbersLabel||numbers,status].filter(Boolean).join(", ")} onPress={go}
    style={({pressed})=>({gap:space.sm,minHeight:85,padding:13,marginBottom:10,borderRadius:radius.group,backgroundColor:c.surface,marginLeft:inset,opacity:pressed?.66:1})}>
    <View style={{flexDirection:"row",alignItems:"center",gap:space.sm}}><Icon name={icon} size={21}/><View style={{flex:1}}>
      <Text style={{color:c.ink,fontSize:compactBudget?font.body:font.section,fontWeight:"500"}}>{title}</Text>{subtitle&&<Caption>{subtitle}</Caption>}</View>
      <Icon name="next" size={15} color={c.muted}/>
    </View>
    <View style={{gap:space.sm}}>
      <View style={{flexDirection:"row",flexWrap:"wrap",alignItems:"baseline",justifyContent:"space-between",gap:space.xs}}>
        <Text style={{color:danger?c.danger:warning?c.warning:pctValue>=max?c.income:c.ink,fontSize:font.section,fontVariant:["tabular-nums"],fontWeight:danger||warning||pctValue>=max?"600":"500",flexShrink:1}}>{pctValue>=max&&!danger&&!warning&&status==="Đã đạt mục tiêu"?"✓ "+status:status}</Text>
        {!compactBudget&&<Text style={{color:danger?c.danger:warning?c.warning:c.muted,fontVariant:["tabular-nums"],fontSize:font.small}}>{pct}</Text>}
      </View>
      <Progress max={max} value={pctValue} label={pct+" · "+status} danger={danger} warning={warning} success={pctValue>=max&&!danger&&!warning}/>
      <Caption>{numbers}</Caption>
    </View>
  </Pressable>
}
const budgetStatus=(b:Budget)=>budgetBalanceLabel(b.remaining,b.planned||0,"card",b.spent>=b.limit*.8)+(b.remaining===0?"":" "+money(Math.abs(b.remaining)));
const goalStatus=(g:Goal)=>g.savedAmount>=g.targetAmount?"Đã đạt mục tiêu":"Còn thiếu "+money(g.targetAmount-g.savedAmount);
// categoryId is the old single-category response alias. Never use it for a shared budget.
const budgetIds=(b:Budget):string[]=>b.categoryIds?.length?b.categoryIds:b.categoryId?[b.categoryId]:[];
const scopeIds=(cats:Cat[],ids:string[])=>{
  const set=new Set(ids);
  for(const c of cats)if(c.parentId&&set.has(c.parentId))set.add(c.id);
  return set;
};
const budgetScopeTitle=(cats:Cat[],b:Budget)=>{
  const names=budgetIds(b).map(id=>pathOf(cats,id));
  return names.length<3?names.join(" + "):names[0]+" + "+(names.length-1)+" danh mục";
};
const budgetTitle=(cats:Cat[],b:Budget)=>budgetName(b,budgetIds(b).length===1?catBy(cats,budgetIds(b)[0])?.name||"Danh mục":budgetScopeTitle(cats,b));
const budgetGlyph=(cats:Cat[],b:Budget)=>budgetIcon(b,budgetIds(b).length===1?catGlyph(cats,budgetIds(b)[0]):"budget");
const overlapping=(cats:Cat[],ids:string[],others:Budget[])=>{
  const picked=scopeIds(cats,ids);
  return others.some(b=>[...scopeIds(cats,budgetIds(b))].some(id=>picked.has(id)));
};
function BudgetOverview({budgets,cats}:{budgets:Budget[];cats:Cat[]}) {
  const c=useTheme(),[info,I]=useState(false),coverage=new Set<string>();
  let overlap=false;
  for(const b of budgets)for(const id of scopeIds(cats,budgetIds(b))){if(coverage.has(id))overlap=true;coverage.add(id)}
  const total=budgets.reduce((a,b)=>a+Number(b.limit),0),spent=budgets.reduce((a,b)=>a+Number(b.spent),0);
  const planned=budgets.reduce((a,b)=>a+Number(b.planned||0),0);
  const breaches=budgets.filter(b=>b.remaining<0&&!b.planned).length,exhausted=budgets.filter(b=>b.remaining===0&&!b.planned).length;
  const forecastBreaches=budgets.filter(b=>b.remaining<0&&!!b.planned).length,forecastExhausted=budgets.filter(b=>b.remaining===0&&!!b.planned).length;
  return <View style={{gap:space.xs}}>
    {overlap?<Pressable accessibilityRole="button" accessibilityLabel={budgets.length+" hạn mức, có khoản chi chung. Xem giải thích"} onPress={()=>I(true)}
      style={{minHeight:48,flexDirection:"row",alignItems:"center",gap:space.sm,flexWrap:"wrap"}}>
      <Text style={{fontSize:font.body,color:c.ink,fontWeight:"500",flexGrow:1}}>{budgets.length} hạn mức</Text>
      <Text style={{fontSize:font.small,color:c.muted,flexShrink:1}}>Có khoản chi chung</Text><Icon name="info" size={18} color={c.muted}/>
    </Pressable>:
      <BudgetGauge spent={spent} planned={planned} limit={total}/>}
    {!!(breaches||exhausted||forecastBreaches||forecastExhausted)&&<Text style={{fontSize:font.label,fontWeight:"500",color:breaches||forecastBreaches?c.danger:c.ink}}>{[breaches?breaches+" vượt hạn mức":"",exhausted?exhausted+" đã hết":"",forecastBreaches?forecastBreaches+" dự kiến vượt":"",forecastExhausted?forecastExhausted+" dự kiến hết":""].filter(Boolean).join(" · ")}</Text>}
    {info&&<Popup title="Khoản chi chung" onClose={()=>I(false)}><Caption>Một khoản chi có thể thuộc nhiều hạn mức. Vì vậy, số tiền còn lại được tính riêng.</Caption><Action label="Đóng" go={()=>I(false)} tone="primary"/></Popup>}
  </View>;
}
function BudgetList({budgets,cats,select}:{budgets:Budget[];cats:Cat[];select:(b:Budget)=>void}){
  const groups=new Map<string,Budget[]>(),shared=budgets.filter(b=>budgetIds(b).length>1);
  for(const b of budgets.filter(b=>budgetIds(b).length===1)){const id=budgetIds(b)[0],group=catBy(cats,id)?.parentId||id;groups.set(group,[...(groups.get(group)||[]),b])}
  const ordered=[...groups.entries()].sort(([a],[b])=>pathOf(cats,a).localeCompare(pathOf(cats,b),"vi"));
  // Keep the existing shared-first/category order, without exposing category grouping
  // or labels on a budget card. The linked scope remains visible in details/editor.
  const rows=[...shared,...ordered.flatMap(([root,bs])=>[
    ...bs.filter(b=>budgetIds(b)[0]===root),...bs.filter(b=>budgetIds(b)[0]!==root),
  ])];
  return <View>{rows.map(b=><PlanRow key={b.id} title={budgetTitle(cats,b)} compactBudget
    numbers={(b.planned?budgetSpendLabel(b.planned)+" ":"")+b.spent.toLocaleString("vi-VN")+" / "+money(b.limit)}
    numbersLabel={budgetSpendLabel(b.planned||0)+" "+money(b.spent)+" trên hạn mức "+money(b.limit)}
    status={budgetStatus(b)} icon={budgetGlyph(cats,b)} pctValue={b.spent} max={b.limit} danger={b.remaining<0}
    warning={b.remaining>=0&&b.spent>=b.limit*.8} go={()=>select(b)}/>)}</View>;
}
const goalIcons:{id:IconName;label:string}[]=[
  {id:"goal",label:"Mục tiêu"},{id:"travel",label:"Du lịch"},{id:"housing",label:"Nhà ở"},{id:"shopping",label:"Mua sắm"},{id:"education",label:"Học tập"},
  {id:"gift",label:"Quà tặng"},{id:"work",label:"Công việc"},{id:"transport",label:"Xe"},{id:"health",label:"Sức khỏe"},{id:"family",label:"Gia đình"},
];
const goalGlyph=(g:Goal):IconName=>goalIcons.find(x=>x.id===g.icon)?.id||"goal";
type PlanDetail={kind:"budget"|"goal";id:string};
type PlanEditor={kind:"budget";item?:Budget}|{kind:"goal";item?:Goal}|{kind:"contribute";item:Goal};
export function BudgetScreen({api,onChanged,refreshKey=0,active=true,onEditTransaction,onDepthChange,onRefresh,onLoadError}:Props&{onEditTransaction?:(tx:EditTx)=>void}) {
  const theme=useTheme();
  const [tab,tabTo]=useState<"budget"|"goal">("budget"), [month,setMonth]=useState(iso().slice(0,7));
  const [detail,D]=useState<PlanDetail|null>(null), [form,F]=useState<PlanEditor|null>(null);
  const [rev,updated]=useState(0),[periodOpen,PO]=useState(false);
  const r=useData(async()=>{const [budgets,goals,cats]=await Promise.all([
    listBudgetPeriods<Budget>(api,month),api.get<Goal[]>("/goals"),api.get<Cat[]>("/categories"),
  ]);return {budgets,goals,cats}},[api,month,refreshKey],month);
  const reload=()=>{r.reload();updated(x=>x+1)};
  const [listFailed,LF]=useState(false),failed=!!r.error||listFailed;useEffect(()=>{onLoadError?.(failed)},[failed,onLoadError]);
  const changed=(message?:string)=>{reload();onChanged?.(message)};
  useBack(active&&!!detail&&!form,()=>D(null));
  const data=r.data;
  function changeTab(t:"budget"|"goal"){tabTo(t);D(null);F(null)}
  const chosenBudget=detail?.kind==="budget"?data?.budgets.find(b=>b.id===detail.id):undefined;
  const chosenGoal=detail?.kind==="goal"?data?.goals.find(g=>g.id===detail.id):undefined;
  const deep=!!(form||chosenBudget||chosenGoal||periodOpen);
  useEffect(()=>{onDepthChange?.(deep)},[deep,onDepthChange]);
  const renderRoute=()=>{
  return <>
    {detail&&data&&(chosenBudget||chosenGoal)?<PlanDetails api={api} active={active} budget={chosenBudget} goal={chosenGoal} cats={data.cats} back={()=>D(null)} edit={()=>chosenBudget?F({kind:"budget",item:chosenBudget}):chosenGoal&&F({kind:"goal",item:chosenGoal})} contribute={()=>chosenGoal&&F({kind:"contribute",item:chosenGoal})}
      editTransaction={onEditTransaction?x=>onEditTransaction(editModel(x)):undefined} refresh={reload} onLoadError={LF} deleted={message=>{D(null);changed(message)}} changed={changed} refreshKey={refreshKey+":"+rev}/>:
      <Screen title="Kế hoạch" end={<IconButton label={tab==="budget"?"Đặt hạn mức":"Thêm mục tiêu"} name="plus" onPress={()=>F({kind:tab})}/>}
        controls={<><Segment options={[["budget","Ngân sách"],["goal","Mục tiêu"]]} value={tab} onChange={v=>changeTab(v as "budget"|"goal")}/>{tab==="budget"&&<PeriodChoice monthsOnly scope={{kind:"month",month}} onOpenChange={PO} onChange={s=>setMonth(s.month)}/>}</>} refresh={reload} refreshing={r.loading&&!!data}>
        <Notice error={r.error} retry={onRefresh||reload} art={r.firstError}/>{!data&&r.loading&&<Pending art={r.firstLoad}/>}
        {data&&<>
          {tab==="budget"&&data.budgets.length>0&&<BudgetOverview budgets={data.budgets} cats={data.cats}/>}
          {tab==="budget"?<View><BudgetList budgets={data.budgets} cats={data.cats} select={b=>D({kind:"budget",id:b.id})}/>
            {!data.budgets.length&&<><Empty art="budget-empty" title="Tháng này chưa có ngân sách" body="Đặt hạn mức chi theo danh mục, không trừ tiền trong ví."/><View style={{alignSelf:"center"}}><Action label="Đặt hạn mức" tone="primary" go={()=>F({kind:"budget"})}/></View></>}</View>:
            <View>{data.goals.map(g=><PlanRow key={g.id} title={g.name} numbers={"Đã góp "+g.savedAmount.toLocaleString("vi-VN")+" / "+money(g.targetAmount)} status={goalStatus(g)} subtitle={"Đến "+prettyDay(g.targetDate)} icon={goalGlyph(g)} pctValue={g.savedAmount} max={g.targetAmount} go={()=>D({kind:"goal",id:g.id})}/>)}
              {!data.goals.length&&<><Empty art="goal-empty" title="Chưa có mục tiêu"/><View style={{alignSelf:"center"}}><Action label="Thêm mục tiêu" tone="primary" go={()=>F({kind:"goal"})}/></View></>}</View>}

        </>}
      </Screen>}
    {form&&data&&<PlanForm key={form.kind+String(form.item?.id)} api={api} initialDraft={form} cats={data.cats} budgets={data.budgets}
      month={month} close={()=>F(null)} saved={(message)=>{F(null);changed(message)}}/>}
  </>;
};
  return <RouteSwitcher routeKey={detail?detail.kind+":"+detail.id:"root"} depth={detail?1:0} background={theme.bg}>{renderRoute()}</RouteSwitcher>;
}

function PlanDetails({api,active,budget:b,goal:g,cats,back,edit,contribute,editTransaction,refresh,onLoadError,deleted,changed,refreshKey}:{
  api:ApiClient;active:boolean;budget?:Budget;goal?:Goal;cats:Cat[];back:()=>void;edit:()=>void;contribute:()=>void;editTransaction?:(tx:Tx)=>void;refresh:()=>void;onLoadError:(failed:boolean)=>void;deleted:(message:string)=>void;changed:(message?:string)=>void;refreshKey:string
}){
  const c=useTheme(),{ask,dialog}=useConfirmDialog(),a=useAction(), hist=useData(()=>g?api.get<Contribution[]>("/goals/"+g.id+"/contributions"):Promise.resolve([]),[api,g?.id,refreshKey],g?.id||"no-goal");
  const range=b?scopeRange({kind:"month",month:b.month}):undefined,budgetScopeKey=b?budgetIds(b).slice().sort().join(","):"";
  const entries=useData(async()=>{
    if(!b||!range)return undefined;
    const [tx,wallets]=await Promise.all([api.get<Tx[]>("/transactions?from="+range.from+"&to="+range.to+"&type=EXPENSE"),api.get<Wallet[]>("/wallets")]);
    return {tx:budgetPeriodEntries(tx,cats,budgetIds(b),range.from,range.to),wallets};
  },[api,b?.id,b?.month,budgetScopeKey,cats,refreshKey],b?b.id+":"+b.month+":"+budgetScopeKey:"no-budget");
  useEffect(()=>{onLoadError(!!b&&!!entries.error);return()=>onLoadError(false)},[b?.id,entries.error,onLoadError]);
  useBack(active&&a.busy,()=>{});
  const [removeOpen,RO]=useState(false),[scopeOpen,SO]=useState(false);
  const removeBudget=(apply:BudgetApply)=>{
    RO(false);if(!b)return;
    ask(apply==="FUTURE"?"Kết thúc hạn mức từ tháng này?":"Xóa hạn mức tháng này?",prettyMonth(b.month)+" · Các giao dịch đã ghi và hạn mức các tháng trước không bị thay đổi.",
      ()=>void a.run(()=>removeBudgetPeriod(api,b,apply),()=>deleted("Đã cập nhật hạn mức.")),apply==="FUTURE"?"Kết thúc":"Xóa");
  };
  const remove=()=>{if(b){RO(true);return}
    if(g)ask("Xóa mục tiêu?","Mục tiêu và lịch sử góp vào mục tiêu này sẽ bị xóa. Số dư ví không thay đổi.",
      ()=>void a.run(()=>api.del("/goals/"+g.id),()=>deleted("Đã xóa mục tiêu.")));};
  return <Screen title={b?budgetTitle(cats,b):"Chi tiết mục tiêu"} back={()=>{if(!a.busy)back()}} working={a.busy} refresh={refresh} refreshing={b?entries.loading&&!!entries.data:hist.loading&&!!hist.data} footer={<View style={{flexDirection:"row",gap:space.sm}}><Pressable accessibilityRole="button" accessibilityLabel={b?"Xóa hạn mức":"Xóa mục tiêu"} onPress={remove} disabled={a.busy} style={{width:48,minHeight:48,borderRadius:radius.control,borderColor:c.controlBorder,borderWidth:1,justifyContent:"center",alignItems:"center"}}><Icon name="trash" color={c.danger} size={22}/></Pressable><View style={{flex:1}}><Action label={b?"Sửa hạn mức":"Ghi khoản góp"} icon={b?"edit":"plus"} tone="primary" disabled={a.busy} go={b?edit:contribute}/></View>{g&&<IconButton name="edit" label="Sửa mục tiêu" onPress={edit}/>}</View>}>
    {b?<><View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:space.sm}}><View style={{flexDirection:"row",alignItems:"center",gap:space.sm,flexShrink:1}}><Icon name={budgetGlyph(cats,b)} size={22}/><Label>{prettyMonth(b.month)}</Label></View><Pressable accessibilityRole="button" accessibilityLabel={"Xem "+budgetIds(b).length+" danh mục"} disabled={a.busy} accessibilityState={{disabled:a.busy}} onPress={()=>SO(true)} style={({pressed})=>({flexDirection:"row",alignItems:"center",gap:space.xs,minHeight:44,opacity:a.busy||pressed?.65:1})}><Text style={{fontSize:font.small,color:c.muted}}>{budgetIds(b).length+" danh mục"}</Text><Icon name="next" size={14} color={c.muted}/></Pressable></View>
      <BudgetGauge spent={b.spent} planned={b.planned||0} limit={b.limit}/>
      <View><Heading>Giao dịch</Heading>
        <Notice error={entries.error} retry={entries.reload} art={entries.firstError}/>
        {!entries.data&&entries.loading&&<Pending art/>}
        {entries.data&&<ReportTransactionRows tx={entries.data.tx} cats={cats} wallets={entries.data.wallets} showPlanned edit={a.busy?undefined:editTransaction}/>}
      </View></>:<View style={{gap:space.xs}}><Label>{g?"Đến "+prettyDay(g.targetDate):""}</Label><Heading>{g?.name}</Heading></View>}
    {g&&<><View style={{gap:space.sm,paddingTop:7,paddingBottom:5}}>
      <View style={{gap:space.xs}}>
        <Label>Đã góp</Label><Big>{money(g.savedAmount)}</Big><Caption>{"Mục tiêu "+money(g.targetAmount)}</Caption>
      </View>
      <Progress value={g.savedAmount} max={g.targetAmount} label={goalStatus(g)}/><Caption>{percent(g.savedAmount,g.targetAmount)+" · "+goalStatus(g)}</Caption>
      {g.savedAmount>=g.targetAmount&&<View style={{paddingVertical:12}}><Scene name="milestone" width={208}/></View>}
    </View>
      <View><Heading>Lịch sử góp</Heading>
        <Notice error={hist.error} retry={hist.reload}/>{hist.loading&&!hist.data&&<Pending/>}
        {!hist.loading&&hist.data?.length===0&&<Empty title="Chưa ghi khoản góp nào"/>}
        {hist.data?.map(x=><View key={x.id} style={{flexDirection:"row",alignItems:"center",borderBottomWidth:.5,borderBottomColor:c.palette.soft}}><View style={{flex:1}}><Line last title={prettyDay(x.date)} amount={fmtSigned(x.amount)} icon="savings"/></View>
          <IconButton label={"Xóa khoản góp "+money(x.amount)+" ngày "+prettyDay(x.date)} name="trash" disabled={a.busy} onPress={()=>ask("Xóa khoản góp "+money(x.amount)+"?",prettyDay(x.date)+" · Tiến độ mục tiêu sẽ giảm. Số dư ví không thay đổi.",()=>void a.run(()=>api.del("/goals/"+g.id+"/contributions/"+x.id),()=>changed("Đã xóa khoản góp.")))}/></View>)}</View>
      </>}
    <Notice error={a.error}/>
    {scopeOpen&&b&&<BudgetScopeSheet cats={cats} budget={b} close={()=>SO(false)}/>}
    {removeOpen&&b&&<BudgetRemoveSheet month={b.month} close={()=>RO(false)} choose={removeBudget}/>}
    {dialog}
  </Screen>
}
function BudgetScopeSheet({cats,budget,close}:{cats:Cat[];budget:Budget;close:()=>void}){
  const groups=new Map<string,Cat[]>(), missing:string[]=[];
  for(const id of budgetIds(budget)){const cat=catBy(cats,id);if(!cat){missing.push(id);continue;}const root=cat.parentId||cat.id;groups.set(root,[...(groups.get(root)||[]),cat]);}
  return <BottomSheet title={budgetIds(budget).length+" danh mục"} onClose={close}>
    {[...groups.entries()].map(([root,items])=><View key={root} style={{gap:space.xxs}}>{items.some(x=>x.parentId)&&<Caption>{catBy(cats,root)?.name||"Danh mục"}</Caption>}
      {items.map(x=><Line key={x.id} title={x.name} icon={catGlyph(cats,x.id)} meta={[hasKids(cats,x.id)?"Cả nhóm":"",x.archived?"Đã lưu trữ":""].filter(Boolean).join(" · ")}/>)}
    </View>)}
    {missing.map(id=><Line key={id} title="Danh mục không còn khả dụng" icon="category"/>)}
  </BottomSheet>
}
function BudgetCategorySummary({cats,selected,go,narrow,disabled=false}:{cats:Cat[];selected:string[];go:()=>void;narrow:boolean;disabled?:boolean}){
  const c=useTheme(),count=selected.length;
  const index=categoryIndex(cats);
  const {title,overflow}=budgetCategorySummary(cats,selected,narrow);
  return <Pressable accessibilityRole="button" accessibilityLabel={count?count+" danh mục, "+selected.map(index.scopeLabel).join(", "):"Chọn danh mục"} disabled={disabled} accessibilityState={{disabled}} onPress={go} style={({pressed})=>({flexDirection:"row",alignItems:"center",gap:space.sm,minHeight:52,borderBottomWidth:.5,borderBottomColor:c.palette.soft,paddingVertical:11,opacity:disabled||pressed?.65:1})}>
    <Icon name="category" size={21}/><Text numberOfLines={2} style={{flexShrink:1,minWidth:0,fontSize:font.body,color:c.ink}}>{count===1?index.scopeLabel(selected[0])||title:title}</Text>{overflow>0&&<Text style={{fontSize:font.small,color:c.muted,backgroundColor:c.surface,borderRadius:radius.full,paddingHorizontal:8,paddingVertical:4}}>+{overflow}</Text>}<View style={{flex:1}}/><Icon name="next" color={c.muted} size={16}/>
  </Pressable>
}
function BudgetCategoryPicker({cats,budgets,month,selected,change,query,Q,current,edit,create}:{
  create:()=>void;
  cats:Cat[];budgets:Budget[];month:string;selected:string[];change:(ids:string[])=>void;query:string;Q:(s:string)=>void;current?:Budget;edit:(b:Budget)=>void
}){
  const c=useTheme(),[expanded,E]=useState<Record<string,boolean>>({});
  const {width}=useWindowDimensions();
  const reserved=new Map<string,Budget>();
  budgets.filter(b=>b.id!==current?.id).forEach(b=>budgetIds(b).forEach(id=>reserved.set(id,b)));
  const retained=new Set(current?budgetIds(current):[]);
  const index=categoryIndex(cats);
  const active=cats.filter(x=>x.type==="EXPENSE"&&(retained.has(x.id)||(x.parentId?index.leaf(x):!x.archived)))
    .sort((a,b)=>a.name.localeCompare(b.name,"vi"));
  const roots=cats.filter(x=>x.type==="EXPENSE"&&!x.parentId&&(!x.archived||active.some(y=>y.parentId===x.id)||retained.has(x.id))).sort((a,b)=>a.name.localeCompare(b.name,"vi"));
  const find=(x:Cat)=>searchWords({text:index.path(x.id),query});
  const existing=current?[]:budgets.filter(b=>searchWords({text:budgetTitle(cats,b),query})||
    budgetIds(b).some(id=>searchWords({text:index.path(id),query})));
  const matches=roots.filter(root=>find(root)||active.some(x=>x.parentId===root.id&&find(x)));
  const coverageWarning=overlapping(cats,selected,budgets.filter(b=>b.id!==current?.id));
  function toggle(cat:Cat){
    const was=selected.includes(cat.id);
    if(was){change(selected.filter(id=>id!==cat.id));return}
    if(reserved.has(cat.id)||cat.archived&&!retained.has(cat.id)||cat.parentId&&selected.includes(cat.parentId))return;
    change(includeBudgetCategory({selected,category:cat,cats}));
  }
  function row(x:Cat,children:Cat[],inset=false){
    const picked=selected.includes(x.id),covered=!!x.parentId&&selected.includes(x.parentId),blocked=reserved.has(x.id)||(!picked&&x.archived&&!retained.has(x.id))||(covered&&!picked);
    const meta=covered?"Đã gồm trong nhóm":reserved.has(x.id)?"Đã có hạn mức":x.archived?"Đã lưu trữ":index.parents.has(x.id)?"Cả nhóm":undefined;
    const open=!!query.trim()||(expanded[x.id]??children.some(k=>selected.includes(k.id)));
    return <View key={x.id} style={{flexDirection:"row",alignItems:"center",marginLeft:inset?26:0,borderBottomWidth:.5,borderBottomColor:c.palette.soft}}>
      <Pressable accessibilityRole="checkbox" accessibilityLabel={[index.path(x.id),meta].filter(Boolean).join(", ")} accessibilityState={{checked:picked||covered,disabled:blocked}} disabled={blocked} onPress={()=>toggle(x)}
        style={({pressed})=>({flex:1,minHeight:52,paddingVertical:8,flexDirection:"row",alignItems:"center",gap:space.sm,opacity:pressed?.65:1})}>
        <View style={{width:22,height:22,borderWidth:1.3,borderColor:c.muted,borderRadius:radius.small,backgroundColor:picked||covered?c.highlight:"transparent",justifyContent:"center",alignItems:"center"}}>{(picked||covered)&&<Icon name="check" size={16}/>}</View>
        <Icon name={catGlyph(cats,x.id)} size={20}/>
        <View style={{flex:1,gap:space.xxs}}><Text style={{fontSize:font.body,color:blocked?c.muted:c.ink,fontWeight:"400"}}>{x.name}</Text>{meta&&<Caption>{meta}</Caption>}</View>
      </Pressable>
      {!!children.length&&!query.trim()&&<Pressable accessibilityRole="button" accessibilityLabel={(open?"Thu gọn ":"Mở ")+x.name} accessibilityState={{expanded:open}} onPress={()=>E(v=>({...v,[x.id]:!open}))}
        style={{width:48,minHeight:48,alignItems:"center",justifyContent:"center"}}><Icon name={open?"chevron-up":"chevron-down"} size={18}/></Pressable>}
    </View>;
  }
  return <>
    <View style={{flexDirection:"row",alignItems:"center",gap:space.sm}}>
      <View style={{flex:1}}><Caption>{prettyMonth(month)}</Caption></View>
      <Action icon="plus" label="Tạo danh mục" go={create}/>
    </View>
    <SearchBox value={query} onChange={Q} placeholder="Tìm danh mục"/>
    {!!selected.length&&<ScrollView horizontal keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:space.sm}}>
      {selected.map(id=>{
        const label=index.scopeLabel(id)||"Danh mục không còn khả dụng";
        return <Pressable key={id} accessibilityRole="button" accessibilityLabel={"Bỏ chọn "+label}
          onPress={()=>change(selected.filter(item=>item!==id))} style={{minHeight:48,maxWidth:Math.min(440,width-64),justifyContent:"center"}}>
          <View style={{flexDirection:"row",alignItems:"center",gap:space.sm,paddingVertical:space.sm,paddingHorizontal:space.md,backgroundColor:c.highlight,borderRadius:radius.full}}>
            <Words numberOfLines={2} size={font.small} style={{flexShrink:1}} weight="500">{label}</Words><Icon name="close" size={15}/>
          </View>
        </Pressable>;
      })}
    </ScrollView>}
    {coverageWarning&&<Caption>Có khoản chi chung với hạn mức khác.</Caption>}
    <View>{matches.map(root=>{
      const children=active.filter(x=>x.parentId===root.id&&find(x));
      const open=!!query.trim()||(expanded[root.id]??children.some(k=>selected.includes(k.id)));
      return <View key={root.id}>{row(root,children)}{open&&children.map(child=>row(child,[],true))}</View>;
    })}{!matches.length&&<Empty title={query?"Không tìm thấy danh mục":"Chưa có danh mục chi"}/>}</View>
    {existing.length>0&&<View><Label>Sửa hạn mức đã có</Label>
      {existing.map(b=><Line key={b.id} title={budgetTitle(cats,b)} icon={budgetGlyph(cats,b)} amount={money(b.limit)} go={()=>edit(b)}/>)}</View>}
  </>;
}
function PlanForm({api,initialDraft,cats:originalCats,budgets,month,close,saved}:{api:ApiClient;initialDraft:PlanEditor;cats:Cat[];budgets:Budget[];month:string;close:()=>void;saved:(message:string,converted?:boolean)=>void}){
  const {categories:cats,addCategory,exit}=useDraftCategories({cats:originalCats,close,saved});
  const [creating,setCreating]=useState(false);
  const isBudget=initialDraft.kind==="budget",isGoal=initialDraft.kind==="goal",{width,fontScale}=useWindowDimensions(),wide=width/fontScale>=365;
  const [budget,B]=useState<Budget|undefined>(isBudget?initialDraft.item:undefined),g=isGoal?initialDraft.item:undefined;
  const [stage,Stage]=useState<"choose"|"amount">(isBudget&&!initialDraft.item?"choose":"amount"),[query,Q]=useState("");
  const [selected,C]=useState<string[]>(budget?budgetIds(budget):[]),[name,N]=useState(budget?budgetEditorName(budgetTitle(cats,budget)):g?.name||""),[value,V]=useState(budget?String(budget.limit):g?String(g.targetAmount):"");
  const [goalIcon,GI]=useState<IconName>(g?.icon||"goal"),[chosenBudgetIcon,BI]=useState<IconName>(budget?budgetGlyph(cats,budget):"budget"),[iconPicker,IP]=useState(false),iconRef=useRef<View>(null);
  const closeIcons=()=>{IP(false);if(isBudget)setTimeout(()=>restoreFocus(iconRef.current),180)};
  const theme=useTheme(),nameProblem=isBudget?budgetNameProblem(name):"";
  const [day,D]=useState(g?.targetDate||(isGoal?"":iso())),beforeScope=useRef<string[]|null>(null);
  const a=useAction(),{touch,cancel,reset,ask,dialog}=useFormExit(exit,a.busy);
  const choosing=isBudget&&stage==="choose",b=budget;
  const other=budgets.filter(x=>x.id!==b?.id),overlap=isBudget&&overlapping(cats,selected,other);
  const change=(ids:string[])=>{touch();C(ids);a.clear()};
  const editExisting=(item:Budget)=>{
    const go=()=>{B(item);C(budgetIds(item));N(budgetEditorName(budgetTitle(cats,item)));BI(budgetGlyph(cats,item));V(String(item.limit));beforeScope.current=null;Stage("amount");a.clear();reset()};
    if(selected.length||name||value)ask("Sửa hạn mức đã có?","Thông tin đang nhập sẽ không được lưu.",go,"Sửa hạn mức",false);else go()
  };
  const chooseScope=()=>{beforeScope.current=selected;Q("");Stage("choose")};
  const done=()=>{if(selected.length){beforeScope.current=null;Stage("amount");a.clear()}};
  const closePicker=()=>{if(a.busy)return;if(choosing&&beforeScope.current){C(beforeScope.current);beforeScope.current=null;Stage("amount");return}cancel()};
  const title=initialDraft.kind==="contribute"?"Ghi khoản góp":isBudget?(choosing?"Chọn danh mục":b?"Sửa hạn mức":"Đặt hạn mức"):(g?"Sửa mục tiêu":"Thêm mục tiêu");
  function submit(){void a.run(async()=>{
    const sum=amount(value);
    if(initialDraft.kind==="contribute")return api.post("/goals/"+initialDraft.item.id+"/contributions",{amount:sum,date:cleanDate(day)});
    if(isBudget) {
      if(!selected.length)throw Error("Chọn ít nhất một danh mục.");
      if(other.some(x=>budgetIds(x).some(id=>selected.includes(id))))throw Error("Danh mục đã có hạn mức tháng này. Chọn danh mục khác hoặc sửa hạn mức đã có.");
      const identity=budgetIdentityPayload(name,chosenBudgetIcon);
      return saveBudgetPeriod(api,{month,limit:sum,categoryIds:selected,...identity},b);
    }
    if(!name.trim())throw Error("Nhập tên mục tiêu.");
    const data={name:name.trim(),targetAmount:sum,targetDate:cleanDate(day),icon:goalIcon};
    return g?api.patch("/goals/"+g.id,data):api.post("/goals",data);
  },()=>saved(initialDraft.kind==="contribute"?"Đã ghi khoản góp.":isBudget?(b?"Đã cập nhật hạn mức.":"Đã đặt hạn mức."):(g?"Đã cập nhật mục tiêu.":"Đã thêm mục tiêu.")))}
  return <Overlay compact={!choosing} title={title} close={closePicker} pageKey={choosing?"select":"form"} busy={a.busy} dialog={dialog}
    footer={choosing?<Action label={"Tiếp tục · "+selected.length+" danh mục"} tone="primary" disabled={!selected.length} go={done}/>:<Save action={a} label={initialDraft.kind==="contribute"?"Lưu khoản góp":isGoal?"Lưu mục tiêu":"Lưu hạn mức"} submit={submit} disabled={!value||!Number.isSafeInteger(Number(value))||Number(value)<=0||isGoal&&(!name.trim()||!day)||isBudget&&(!selected.length||!!nameProblem)} reason={isGoal&&!name.trim()?"Nhập tên mục tiêu.":isBudget&&nameProblem?nameProblem:isBudget&&!selected.length?"Chọn ít nhất một danh mục.":!Number(value)?"Nhập số tiền lớn hơn 0.":"Chọn ngày đến hạn."}/>}>
    {creating&&<CategoryEditor api={api} cats={cats} kind="EXPENSE" initialName={query.trim()} onClose={()=>setCreating(false)}
      onSaved={category=>{
        addCategory(category);
        change(includeBudgetCategory({selected,category,cats}));
        Q("");setCreating(false);
      }}/>}
    {choosing?<BudgetCategoryPicker create={()=>{Keyboard.dismiss();setCreating(true)}} cats={cats} budgets={budgets} month={month} selected={selected} change={change} query={query} Q={Q} current={b} edit={editExisting}/>:<>
      {isBudget&&<><Caption>{"Lặp lại hàng tháng từ "+prettyMonth(b?.month||month)}</Caption>
        <View style={{flexDirection:width/fontScale>=300?"row":"column",alignItems:width/fontScale>=300?"flex-end":"stretch",gap:space.sm}}>
          <View style={{flex:width/fontScale>=300?1:undefined,minWidth:0}}><Field editable={!a.busy} label="Tên ngân sách" value={name} maxLength={BUDGET_NAME_MAX} onChangeText={x=>{touch();N(x);a.clear()}} placeholder="Ví dụ: Chi tiêu gia đình"/></View>
          <Pressable ref={iconRef} accessibilityRole="button" accessibilityLabel={"Chọn biểu tượng ngân sách, "+(budgetIcons.find(x=>x.id===chosenBudgetIcon)?.label||"Đã chọn")} disabled={a.busy} onPress={()=>{Keyboard.dismiss();IP(true)}} style={{width:width/fontScale>=300?62:undefined,minHeight:48,alignItems:"center",justifyContent:"center",backgroundColor:theme.surface,borderColor:theme.controlBorder,borderWidth:1,borderRadius:radius.control,paddingHorizontal:12}}><Icon name={chosenBudgetIcon} size={24}/></Pressable>
        </View>
        <BudgetCategorySummary cats={cats} selected={selected} narrow={width/fontScale<325} disabled={a.busy} go={chooseScope}/>
        {overlap&&<Caption>Có khoản chi chung với hạn mức khác.</Caption>}</>}
      {isGoal&&<Field editable={!a.busy} label="Tên mục tiêu" value={name} maxLength={128} onChangeText={x=>{touch();N(x)}} placeholder="Ví dụ: Quỹ đi Đà Lạt"/>}
      {initialDraft.kind==="contribute"&&<Heading>{initialDraft.item.name}</Heading>}
      <MoneyField labelMode={initialDraft.kind==="contribute"?"value":"stacked"} disabled={a.busy} label={isBudget?(selected.length>1?"Hạn mức chung":"Hạn mức"):initialDraft.kind==="contribute"?"Số tiền góp":"Số tiền mục tiêu"} value={value} onChange={x=>{if(x!==value){touch();V(x)}}}/>
      {!isBudget&&<View style={{flexDirection:isGoal&&wide?"row":"column",gap:space.sm,alignItems:"stretch"}}><View style={{flex:isGoal&&wide?1:undefined}}><CalendarField labelMode={isGoal?"inline":"value"} label={isGoal?"Đến hạn":"Ngày góp"} value={day} onChange={s=>{touch();D(s)}}/></View>{isGoal&&<ActionRow label="Biểu tượng" icon={goalIcon} endIcon={null} onPress={()=>IP(true)}/>}</View>}{iconPicker&&<BottomSheet title="Chọn biểu tượng" onClose={closeIcons}><IconPicker choices={isBudget?budgetIcons:goalIcons} value={isBudget?chosenBudgetIcon:goalIcon} onChange={x=>{isBudget?BI(x):GI(x);touch();closeIcons()}} disabled={a.busy}/></BottomSheet>}
      {initialDraft.kind==="contribute"&&<Caption>Không trừ tiền trong ví.</Caption>}
    </>}
  </Overlay>;
}

type Break={categoryId:string|null;amount:number};
type WalletSummary={walletId:string;income:number;expense:number;balance:number};
type Daily={date:string;income:number;expense:number};
type Summary={income:number;expense:number;net:number;balance:number;byCategory:Break[];byParentCategory?:Break[];byDay:Daily[];byWallet:WalletSummary[]};
type Filter={mode:"cat";id:string|null;exact:boolean;title:string}|{mode:"wallet";id:string;title:string}|{mode:"day";date:string;title:string};
type ReportRoute={page:"summary"}|{page:"parents";id:string}|{page:"wallets"|"days"}|{page:"transactions";filter:Filter}|{page:"entry";tx:Tx;wallet?:string};
function scopeRange(s:Scope){
  const year=s.month.slice(0,4),last=new Date(s.month+"-01T12:00:00");last.setMonth(last.getMonth()+1,0);
  return s.kind==="year"?{from:year+"-01-01",to:year+"-12-31"}:{from:s.month+"-01",to:iso(last)};
}
function rootSummary(exact:Break[],cats:Cat[]){
  const roots=new Map<string|null,number>();
  for(const x of exact){const k=catBy(cats,x.categoryId)?.parentId||x.categoryId;roots.set(k,(roots.get(k)||0)+Number(x.amount))}
  return [...roots].map(([categoryId,amount])=>({categoryId,amount})).sort((a,b)=>b.amount-a.amount);
}
export function ReportsScreen({api,refreshKey=0,active=true,onEditTransaction,onDepthChange,onRefresh,onLoadError}: {onEditTransaction?:(tx:EditTx)=>void}&Props) {
  const theme=useTheme(),[scope,S]=useState<Scope>({kind:"month",month:iso().slice(0,7)}),[kind,K]=useState<NormalType>("EXPENSE"),[group,G]=useState<"category"|"wallet"|"day">("category"),[walletScope,WS]=useState(""),[picker,P]=useState<"wallet"|"group"|null>(null);
  const [stack,st]=useState<ReportRoute[]>([{page:"summary"}]),route=stack[stack.length-1],[periodOpen,PO]=useState(false);
  const deep=stack.length>1;useEffect(()=>{onDepthChange?.(deep)},[deep,onDepthChange]);
  const push=(v:ReportRoute)=>st(xs=>[...xs,v]),pop=()=>st(xs=>xs.length>1?xs.slice(0,-1):xs);useBack(active&&deep,pop);
  const {from,to}=scopeRange(scope),q="?from="+from+"&to="+to;
  const r=useData(async()=>{const [tx,cats,wallets]=await Promise.all([api.get<Tx[]>("/transactions"+q),api.get<Cat[]>("/categories"),api.get<Wallet[]>("/wallets")]);return {tx,cats,wallets}},[api,q,refreshKey],q);
  const failed=!!r.error;useEffect(()=>{onLoadError?.(failed)},[failed,onLoadError]);
  const {tx=[],cats=[],wallets=[]}=r.data||{};
  const eligible=reportPeriodEntries(tx,from,to,walletScope);
  const sum=(type:NormalType)=>eligible.filter(t=>t.type===type).reduce((n,t)=>n+t.amount,0);
  const income=sum("INCOME"),expense=sum("EXPENSE"),flowTotal=kind==="INCOME"?income:expense,flow=kind==="INCOME"?"thu":"chi";
  const selected=eligible.filter(t=>t.type===kind),map=new Map<string|null,number>();for(const x of selected){const id=x.categoryId??null;map.set(id,(map.get(id)||0)+x.amount)}
  const today=iso(),plannedTotal=selected.filter(t=>t.date>today).reduce((n,t)=>n+t.amount,0),actualTotal=flowTotal-plannedTotal;
  const exact:Break[]=[...map].map(([categoryId,amount])=>({categoryId,amount})),roots=rootSummary(exact,cats);
  const walletName=wallets.find(w=>w.id===walletScope)?.name;
  const index=categoryIndex(cats);
  const reportName=(id:string|null)=>(id&&index.historyLabel(id))||"Không phân loại";
  const intoCat=(id:string|null)=>id&&hasKids(cats,id)?push({page:"parents",id}):push({page:"transactions",filter:{mode:"cat",id,exact:true,title:reportName(id)}});
  const inspect=(x:Tx)=>onEditTransaction?.(editModel(x));
  const renderRoute=()=>{
  // The drill-down shares the summary's data: the list and breakdown always
  // use the same period, wallet and transaction type, including future dates.
  const reportStatus=<><Notice error={r.error} retry={onRefresh||r.reload} art={r.firstError}/>{r.loading&&!r.data&&<Pending art/>}</>;
  if(route.page==="transactions"){
    const entries=reportDrilldownEntries(selected,cats,route.filter),wallet=route.filter.mode==="wallet"?route.filter.id:walletScope||undefined;
    return <Screen title={route.filter.title} back={pop} refresh={r.reload} refreshing={r.loading&&!!r.data}>{reportStatus}
      {r.data&&<ReportTransactionRows tx={entries} cats={cats} wallets={wallets} wallet={wallet} edit={inspect}/>}
    </Screen>;
  }
  if(route.page==="parents"){
    const entries=reportDrilldownEntries(selected,cats,{mode:"cat",id:route.id,exact:false}),name=reportName(route.id);
    const amounts=new Map<string|null,number>();for(const x of entries){const id=x.categoryId??null;amounts.set(id,(amounts.get(id)||0)+x.amount)}
    const total=entries.reduce((n,x)=>n+x.amount,0);
    return <Screen title={name} back={pop} refresh={r.reload} refreshing={r.loading&&!!r.data}>{reportStatus}
      {r.data&&<>
        {total>0&&<CategoryBars flow={flow} total={total} items={[...amounts].map(([id,amount])=>({
          id:id||"none",label:id===route.id?"Ghi trực tiếp":id?index.historyLabel(id,"name"):"Không phân loại",amount,icon:catGlyph(cats,id),
          onPress:()=>push({page:"transactions",filter:{mode:"cat",id,exact:true,title:id===route.id?name+" · Ghi trực tiếp":reportName(id)}})
        }))}/>}
        <View><Heading>Giao dịch</Heading><ReportTransactionRows tx={entries} cats={cats} wallets={wallets} wallet={walletScope||undefined} edit={inspect}/></View>
      </>}
    </Screen>;
  }
  const days=new Map<string,number>(),plannedDays=new Map<string,number>();for(const x of selected){days.set(x.date,(days.get(x.date)||0)+x.amount);if(x.date>today)plannedDays.set(x.date,(plannedDays.get(x.date)||0)+x.amount)}
  const byWallet=new Map<string,number>();for(const x of selected)byWallet.set(x.walletId,(byWallet.get(x.walletId)||0)+x.amount);
  const dates=scope.kind==="month"?Array.from({length:Number(to.slice(8,10))},(_,i)=>scope.month+"-"+String(i+1).padStart(2,"0")):Array.from({length:12},(_,i)=>scope.month.slice(0,4)+"-"+String(i+1).padStart(2,"0"));
  const dailyValues=dates.map(d=>scope.kind==="month"?days.get(d)||0:[...days].filter(([k])=>k.startsWith(d)).reduce((n,[,a])=>n+a,0));
  const dailyPlanned=dates.map(d=>scope.kind==="month"?plannedDays.get(d)||0:[...plannedDays].filter(([k])=>k.startsWith(d)).reduce((n,[,a])=>n+a,0));
  const dailyLabels=dates.map((d,i)=>scope.kind==="year"?String(i+1):[0,7,14,21,28].includes(i)?String(i+1):"");
  const groupLabel=group==="category"?"danh mục":group==="wallet"?"ví":"ngày";
  return <Screen title="Báo cáo" end={<IconButton name="filter" label="Lọc báo cáo theo ví" active={!!walletScope} onPress={()=>P("wallet")}/>} controls={<><Segment options={types} value={kind} onChange={v=>K(v as NormalType)}/><PeriodChoice scope={scope} onChange={S} onOpenChange={PO}/></>} refresh={r.reload} refreshing={r.loading&&!!r.data}>
    <Notice error={r.error} retry={onRefresh||r.reload} art={r.firstError}/>{r.loading&&!r.data&&<Pending art/>}
    {r.data&&<><View style={{flexDirection:"row",flexWrap:"wrap",alignItems:"center",justifyContent:"space-between",gap:space.sm}}>{income||expense?<View accessible accessibilityLabel={"Thu trừ chi"+(walletName?", "+walletName:"")+", "+fmtSigned(income-expense)} style={{flexGrow:1,flexShrink:1,gap:space.xxs}}><Words muted size={font.small}>{"Thu − chi"+(walletName?" · "+walletName:"")}</Words><Text style={{fontSize:font.body,fontWeight:"600",fontVariant:["tabular-nums"],color:income<expense?theme.danger:theme.ink}}>{fmtSigned(income-expense)}</Text></View>:walletName?<Words muted size={font.small} style={{flex:1}}>{walletName}</Words>:<View/>}<SelectField label="Phân tích theo" appearance="plain" mode="menu" choices={[{id:"category",title:"Danh mục"},{id:"wallet",title:"Ví"},{id:"day",title:"Ngày"}]} triggerText={"Theo "+groupLabel} value={group} onChange={id=>G(id as typeof group)}/></View>
    {plannedTotal>0&&<View accessibilityLabel={`Đã ${flow} ${money(actualTotal)}. Dự kiến ${money(plannedTotal)}.`} style={{flexDirection:"row",flexWrap:"wrap",alignItems:"center",gap:space.xs,paddingTop:space.xs}}><Words size={font.small} weight="600" style={{color:kind==="EXPENSE"?theme.expense:theme.income}}>{"Đã "+flow+" "+money(actualTotal)}</Words><Words size={font.small} muted>·</Words><Words size={font.small} weight="600" style={{color:theme.warning}}>Dự kiến {money(plannedTotal)}</Words></View>}
    {flowTotal===0?<Empty art="reports-empty" title={"Chưa có khoản "+flow}/>:group==="category"?<CategoryBars flow={flow} total={flowTotal} totalLabel={plannedTotal?"Tổng "+flow+" gồm dự kiến":undefined} items={roots.map(v=>({id:v.categoryId||"none",label:reportName(v.categoryId),amount:v.amount,icon:catGlyph(cats,v.categoryId),onPress:()=>intoCat(v.categoryId)}))}/>:group==="wallet"?<CategoryBars flow={flow} total={flowTotal} totalLabel={plannedTotal?"Tổng "+flow+" gồm dự kiến":undefined} items={[...byWallet].map(([id,amount])=>({id,label:getWallet(wallets,id),amount,icon:walletIcon(wallets.find(w=>w.id===id)?.type||"OTHER",wallets.find(w=>w.id===id)?.icon),onPress:()=>push({page:"transactions",filter:{mode:"wallet",id,title:getWallet(wallets,id)}})}))}/>:<><View style={{alignItems:"center"}}><Big>{money(flowTotal)}</Big></View><DayBars color={kind==="EXPENSE"?theme.expense:theme.income} values={dailyValues} plannedValues={dailyPlanned} labels={dailyLabels}/>{[...days].sort(([a],[b])=>b.localeCompare(a)).map(([date,amount])=><Line key={date} title={prettyDay(date)+(date>today?" · Dự kiến":"")} amount={money(amount)} go={()=>push({page:"transactions",filter:{mode:"day",date,title:prettyDay(date)}})}/>)}</>}
    </>}
    {picker==="wallet"&&<SelectionSheet title="Chọn ví" choices={[{id:"",title:"Tất cả ví",icon:"wallet"},...wallets.map(w=>({id:w.id,title:w.name,icon:walletIcon(w.type,w.icon)}))]} value={walletScope} onChange={WS} onClose={()=>P(null)}/>}

  </Screen>
};
  return <RouteSwitcher routeKey={JSON.stringify(route)} depth={stack.length-1} background={theme.bg}>{renderRoute()}</RouteSwitcher>;
}

/** Shared ledger rows for report/budget transaction lists, not a second
 * presentation of the same transaction fields. */
function ReportTransactionRows({tx,cats,wallets,wallet,showPlanned=false,edit}:{
  tx:Tx[];cats:Cat[];wallets:Wallet[];wallet?:string;showPlanned?:boolean;edit?:((x:Tx,wallet?:string)=>void)
}){
 const index=makeIndex({wallets:wallets as Books["wallets"],categories:cats,transactions:tx});
 return tx.length?<>{groupDays(sortTx(tx),wallet).map(g=><DayGroup key={g.title} g={g} index={index} wallet={wallet} showPlanned={showPlanned} open={x=>edit?.(x,wallet)}/>)}</>:<Empty title="Không có giao dịch trong kỳ"/>;
}

type Dest = "root"|"account"|"cats"|"rules"|"data"|"csv"|"backup";
type CatalogProps={api:ApiClient;back:()=>void;changed:(message?:string)=>void;feedback:(message:string)=>void;refreshKey:number;active:boolean};
export function SettingsScreen({api,onChanged,onFeedback,onSignedOutFeedback,onLogout,onClose,refreshKey=0,active=true}:Props) {
  const theme=useTheme();
  const [dest,G]=useState<Dest>("root");
  const back=()=>{if(dest==="root")onClose?.();else if(dest==="csv"||dest==="backup")G("data");else G("root")};
  useBack(active&&(dest!=="root"||!!onClose),back);
  const p={api,back,changed:(message?:string)=>onChanged?.(message),feedback:(message:string)=>onFeedback?.(message),refreshKey,active};
  const renderRoute=()=>{
  if(dest==="account")return <AccountSettings {...p} logout={onLogout} onSignedOutFeedback={onSignedOutFeedback}/>;
  if(dest==="cats")return <CategoriesSettings {...p}/>;
  if(dest==="rules")return <RecurringSettings {...p}/>;
   if(dest==="csv")return <CsvSettings {...p}/>;
   if(dest==="backup")return <BackupSettings {...p}/>;
   if(dest==="data")return <Screen title="Dữ liệu & riêng tư" back={back}>
     <Scene name="data-transfer" width={150}/><View><Line title="Giao dịch CSV" meta="Xuất giao dịch hoặc nhập lại tệp Nummivio" icon="csv" go={()=>G("csv")}/>
       <Line title="Sao lưu và khôi phục" meta="Lưu hoặc thay thế toàn bộ sổ bằng tệp JSON" icon="backup" go={()=>G("backup")}/></View>
     <Caption>Các tệp có thể chứa số dư và ghi chú riêng tư. Chỉ chia sẻ với nơi bạn tin cậy.</Caption>
  </Screen>;
  return <SettingsHome api={api} refreshKey={refreshKey} open={G} close={onClose}/>;
};
  return <RouteSwitcher routeKey={dest} depth={dest==="root"?0:dest==="csv"||dest==="backup"?2:1} background={theme.bg}>{renderRoute()}</RouteSwitcher>;
}

function SettingsHome({api,refreshKey,open:G,close:onClose}:{api:ApiClient;refreshKey:number;open:(v:Dest)=>void;close?:()=>void}) {
  const r=useData(async()=>{const [cats,rules]=await Promise.all([api.get<Cat[]>("/categories"),api.get<Rule[]>("/recurring")]);
    return {expenses:cats.filter(c=>!c.archived&&c.type==="EXPENSE").length,incomes:cats.filter(c=>!c.archived&&c.type==="INCOME").length,
      active:rules.filter(x=>x.active).length,total:rules.length}},[api,refreshKey],"settings-home");
  return <Screen title="Cài đặt" backLabel="Đóng" back={onClose}>
    <View><Line title="Tài khoản & bảo mật" icon="profile" go={()=>G("account")}/>
    <Line title="Danh mục" icon="category" meta={r.data?r.data.expenses+" chi · "+r.data.incomes+" thu":undefined} go={()=>G("cats")}/>
    <Line title="Giao dịch định kỳ" icon="recurring" meta={r.data?.active?r.data.active+" đang chạy":undefined} go={()=>G("rules")}/>
    <Line title="Dữ liệu & riêng tư" icon="backup" go={()=>G("data")}/><AppUpdateSetting api={api}/></View>
  </Screen>;
}
function AccountSettings({api,back,changed,feedback,refreshKey,logout,active,onSignedOutFeedback}:CatalogProps&{logout?:()=>void;onSignedOutFeedback?:(message:string)=>void}) {
  const r=useData(()=>api.get<Profile>("/me"),[api,refreshKey],"account"),[open,O]=useState(false),a=useAction(),{ask,dialog}=useConfirmDialog();
  const p=r.data;
  useBack(active&&a.busy,()=>{});
  return <Screen title="Tài khoản & bảo mật" back={()=>{if(!a.busy)back()}} working={a.busy} refresh={r.reload} refreshing={r.loading&&!!p}>
    <Notice error={r.error} retry={r.reload} art={r.firstError}/>{r.loading&&!p&&<Pending art={r.firstLoad}/>}
    {p&&<><View style={{gap:space.xs}}><Heading>{p.displayName}</Heading><Caption>{p.email}</Caption></View>
      <Line title="Hồ sơ" meta={"Múi giờ: "+zoneName(p.timezone)} icon="profile" go={()=>O(true)}/>
       {Platform.OS!=="web"&&<View><Heading>Bảo mật</Heading><LockSetting onFeedback={feedback}/></View>}
       {logout&&<Action label="Đăng xuất" icon="logout" disabled={a.busy} go={logout}/>}
       <Notice error={a.error}/><Action label="Xóa tài khoản" icon="trash" tone="danger" disabled={a.busy}
         go={()=>ask("Xóa tài khoản?","Toàn bộ ví, giao dịch và dữ liệu tài chính của tài khoản sẽ bị xóa. Thao tác này không thể hoàn tác.",
           ()=>void a.run(async()=>{await api.del("/me");onSignedOutFeedback?.("Đã xóa tài khoản.");await api.clear()},()=>logout?.()),"Xóa tài khoản")}/>
      {open&&<ProfileForm api={api} profile={p} close={()=>O(false)} saved={()=>{O(false);r.reload();changed("Đã lưu hồ sơ.")}}/>}
    </>}
    {dialog}
  </Screen>
}
function ProfileForm({api,profile:p,close,saved}:{api:ApiClient;profile:Profile;close:()=>void;saved:()=>void}) {
  const [name,N]=useState(p.displayName),[zone,Z]=useState(zoneId(p.timezone)),[zones]=useState(()=>zoneChoices(p.timezone)),a=useAction(),{touch,cancel,dialog}=useFormExit(close,a.busy);
  return <Overlay title="Sửa hồ sơ" close={cancel} busy={a.busy} dialog={dialog} footer={<Save action={a} label="Lưu hồ sơ" disabled={!name.trim()} reason="Nhập tên hiển thị." submit={()=>void a.run(()=>api.patch("/me",{displayName:name.trim(),timezone:zone}),saved)}/>}>
    <Field editable={!a.busy} label="Tên hiển thị" value={name} maxLength={100} onChangeText={s=>{touch();N(s)}}/>
    <PickerField label="Múi giờ" labelMode="stacked" mode="sheet" searchable choices={zones} value={zone} disabled={a.busy} onChange={s=>{if(s!==zone){touch();Z(s)}}}/>
  </Overlay>;
}
type CategoryDraft={kind:"new";parentId?:string;name?:string}|{kind:"edit";cat:Cat};
function CategoriesSettings({api,back,changed,refreshKey}:CatalogProps){
  const r=useData(()=>api.get<Cat[]>("/categories"),[api,refreshKey],"categories");
  const [type,setType]=useState<NormalType>("EXPENSE"),[query,search]=useState("");
  const [open,expand]=useState(""),[form,setForm]=useState<CategoryDraft|null>(null);
  const cats=r.data||[];
  const changeType=(next:NormalType)=>{if(next!==type){setType(next);expand("");search("")}};
  const addChild=(parentId:string)=>setForm({kind:"new",parentId});
  const controls=<View style={{gap:space.sm}}>
    <Segment options={types} value={type} onChange={changeType}/>
    {r.data&&<SearchBox value={query} onChange={search} placeholder="Tìm danh mục"/>}
  </View>;
  return <Screen title="Danh mục" back={back} refresh={r.reload} refreshing={r.loading&&!!r.data} controls={controls}
    end={r.data&&<IconButton name="plus" label="Thêm danh mục" onPress={()=>setForm({kind:"new",name:query.trim()})}/>}>
    <Notice error={r.error} retry={r.reload}/>{!r.data&&r.loading&&<Pending/>}
    {r.data&&<CategoryList mode="manage" key={type} cats={cats} kind={type} query={query}
      open={open} expand={expand} edit={cat=>setForm({kind:"edit",cat})} addChild={addChild}/>}
    {form&&<CategoryEditor key={form.kind} api={api} cats={cats} kind={type}
      initialParent={form.kind==="new"?form.parentId:undefined} initialName={form.kind==="new"?form.name:undefined}
      old={form.kind==="edit"?form.cat:undefined} onAddChild={form.kind==="edit"?()=>addChild(form.cat.id):undefined}
      onClose={()=>setForm(null)} onSaved={(cat,message)=>{
        setForm(null);
        if(cat.parentId)expand(cat.parentId);
        if(!searchWords({text:categoryIndex([...cats,cat]).path(cat.id),query}))search("");
        r.reload();changed(message);
      }}/>}
  </Screen>;
}
function RecurringSettings({api,back,changed,refreshKey}:CatalogProps) {
  const r=useData(async()=>{const [rules,cats,wallets]=await Promise.all([api.get<Rule[]>("/recurring"),api.get<Cat[]>("/categories"),api.get<Wallet[]>("/wallets")]);return {rules,cats,wallets}},[api,refreshKey],"recurring");
  const [selected,S]=useState<Rule|"new"|null>(null),d=r.data;
  return <Screen title="Giao dịch định kỳ" back={back} refresh={r.reload} refreshing={!!d&&r.loading}
      footer={d&&<Action label="Thêm lịch định kỳ" tone="primary" icon="plus" go={()=>S("new")}/>}>
    <Notice error={r.error} retry={r.reload} art={r.firstError}/>{!d&&r.loading&&<Pending art={r.firstLoad}/>}{d&&<><View>{d.rules.map(x=>{
      const entry=x.transaction,category=entry.categoryId?pathOf(d.cats,entry.categoryId):"";
      const note=entry.note?.trim();
      return <Line key={x.id} title={note||category||typeLabels[entry.type]||"Giao dịch"} icon={entry.categoryId?catGlyph(d.cats,entry.categoryId):"recurring"}
        meta={(note&&category?category+" · ":"")+(x.active?"Đang chạy · Lần tới "+prettyDay(x.nextDate):"Đã tạm dừng")+" · "+frequencies[x.frequency]} amount={signedTx(entry)} go={()=>S(x)}/>
    })}{!d.rules.length&&<Empty art="recurring-empty" title="Chưa có lịch định kỳ"/>}</View>
    {selected&&<RuleForm api={api} rule={selected==="new"?undefined:selected} cats={d.cats} wallets={d.wallets} close={()=>S(null)}
      saved={message=>{S(null);r.reload();changed(message)}}/>}</>}
  </Screen>
}
function RuleForm({api,rule,cats:originalCats,wallets,close,saved}:{api:ApiClient;rule?:Rule;cats:Cat[];wallets:Wallet[];close:()=>void;saved:(message:string)=>void}){
  const {width,fontScale}=useWindowDimensions(),wide=width/fontScale>=365;
  const {categories:cats,addCategory,exit}=useDraftCategories({cats:originalCats,close,saved});
  const [choosing,setChoosing]=useState(false);
  const prev=rule?.transaction,unknown=!!prev&&!["EXPENSE","INCOME"].includes(prev.type);
  const [type,T]=useState<NormalType>(prev?.type==="INCOME"?"INCOME":"EXPENSE");
  const [sum,V]=useState(prev?String(prev.amount):""),[note,N]=useState(prev?.note||"");
  const [cat,C]=useState(prev?.categoryId||""),[wallet,W]=useState(prev?.walletId||(wallets.filter(w=>!w.archived).length===1?wallets.find(w=>!w.archived)!.id:""));
  const [day,D]=useState(rule?.nextDate||iso()),[frequency,K]=useState<Frequency>(rule?.frequency||"MONTHLY");
  const a=useAction(),{touch,cancel,ask,dialog}=useFormExit(exit,a.busy);
  const availableWallets=wallets.filter(w=>!w.archived),historicalWallet=wallets.find(w=>w.id===wallet);
  const index=categoryIndex(cats),validCat=index.accepts({id:cat,kind:type});
  const categoryText=index.historyLabel(cat)||"Chọn danh mục";
  const templateChanged=!prev||type!==prev.type||sum!==String(prev.amount)||note!==(prev.note||"")||cat!==(prev.categoryId||"")||wallet!==prev.walletId;
  const needsSave=!!rule&&(!unknown&&templateChanged||day!==rule.nextDate||frequency!==rule.frequency);
  const blockedResume=!!rule&&!rule.active&&!unknown&&!validCat;
  const submit=()=>void a.run(async()=>{
    const data:{nextDate:string;frequency:Frequency;transaction?:Entry;active?:boolean}={nextDate:cleanDate(day),frequency};
    if(!unknown&&templateChanged) {
      if(!availableWallets.some(w=>w.id===wallet))throw Error("Chọn ví đang hoạt động.");
      if(!validCat)throw Error("Chọn một danh mục đang dùng. Nếu nhóm có mục con, hãy chọn mục con.");
      data.transaction={...prev,type,amount:amount(sum),walletId:wallet,toWalletId:null,categoryId:cat,date:day,note:note.trim(),tagIds:prev?.tagIds||[]};
    }
    if(rule)return api.patch("/recurring/"+rule.id,data);
    return api.post("/recurring",{...data,active:true});
  },()=>saved(rule?"Đã cập nhật lịch định kỳ.":"Đã thêm lịch định kỳ."));
  function toggleActive(){
    if(!rule)return;
    const go=()=>void a.run(()=>api.patch("/recurring/"+rule.id,{active:!rule.active}),()=>saved(rule.active?"Đã tạm dừng lịch.":"Đã tiếp tục lịch."));
    if(!rule.active&&rule.nextDate<=iso())ask("Tiếp tục lịch định kỳ?","Lịch có kỳ đã đến hạn. Máy chủ có thể ghi giao dịch ngay sau khi tiếp tục.",go,"Tiếp tục",false);else go()
  }
  return <Overlay title={rule?"Lịch định kỳ":"Thêm lịch định kỳ"} close={cancel} busy={a.busy} dialog={dialog} footer={<Save action={a} label="Lưu lịch" submit={submit} disabled={!unknown&&templateChanged&&(!Number.isSafeInteger(Number(sum))||Number(sum)<=0||!validCat||!wallet)} reason={!Number.isSafeInteger(Number(sum))||Number(sum)<=0?"Nhập số tiền lớn hơn 0.":!validCat?"Chọn danh mục đang dùng.":"Chọn ví."}/>}>
    {!!rule&&<Caption>{rule.active?"Đang hoạt động":"Đã tạm dừng"}</Caption>}
    {unknown&&prev?<Line title={prev.note||typeLabels[prev.type]||"Giao dịch"} meta={typeLabels[prev.type]} amount={signedTx(prev)}/>:
      <><Segment options={types} value={type} onChange={v=>{if(type!==v){touch();T(v);C("")}}}/>
        <MoneyField labelMode="value" disabled={a.busy} label="Số tiền" value={sum} onChange={s=>{if(s!==sum){touch();V(s)}}}/>
        <Field editable={!a.busy} label="Ghi chú" maxLength={2000} value={note} onChangeText={s=>{touch();N(s)}} placeholder="Ví dụ: Tiền nhà"/>
        <ActionRow label={categoryText} icon={cat?catGlyph(cats,cat):"category"} disabled={a.busy}
          onPress={()=>{Keyboard.dismiss();setChoosing(true)}}/>
        {choosing&&<CategorySheet api={api} cats={cats} kind={type} chosen={cat} onCreated={addCategory}
          onSelect={id=>{if(id!==cat){touch();C(id);a.clear()}}} onClose={()=>setChoosing(false)}/>}
        {!!cat&&!validCat&&<Caption>Chọn danh mục đang dùng để tiếp tục lịch.</Caption>}
        <PickerField label="Ví" mode="sheet" choices={availableWallets.map(w=>({id:w.id,title:w.name,icon:walletIcon(w.type,w.icon)}))} displayValue={wallet&&historicalWallet?.archived?historicalWallet.name+" (đã lưu trữ)":undefined} value={wallet} onChange={s=>{touch();W(s)}} empty="Tạo ví đang dùng trước khi đặt lịch."/>
      </>}
    <View style={{flexDirection:wide?"row":"column",gap:space.sm}}><View style={{flex:wide?1:undefined}}><PickerField label="Tần suất" choices={Object.entries(frequencies).map(([id,title])=>({id,title,icon:"repeat"}))} value={frequency} onChange={s=>{touch();K(s as Frequency)}}/></View><View style={{flex:wide?1:undefined}}><CalendarField labelMode="inline" label="Lần tới" value={day} onChange={s=>{touch();D(s)}}/></View></View>
    {(!rule||rule.active)&&day<=iso()&&<Caption>Lịch có thể tự ghi các kỳ đã đến hạn.</Caption>}
    {rule&&<View><Action label={rule.active?"Tạm dừng lịch":"Tiếp tục lịch"} icon="recurring" disabled={a.busy||blockedResume||needsSave} go={toggleActive}/>
      {needsSave&&<Caption>Lưu thay đổi trước khi {rule.active?"tạm dừng":"tiếp tục"} lịch.</Caption>}
      <Action label="Xóa lịch" icon="trash" tone="danger" disabled={a.busy} go={()=>ask("Xóa lịch định kỳ?","Không tạo thêm kỳ mới. Các giao dịch đã ghi vẫn còn.",()=>void a.run(()=>api.del("/recurring/"+rule.id),()=>saved("Đã xóa lịch định kỳ.")))}/></View>}
  </Overlay>
}

const columns=["clientRequestId","type","amount","walletId","toWalletId","categoryId","date","note","tagIds"] as const;
const csvEscape=(v:unknown)=>'"'+String(v??"").replace(/"/g,'""')+'"';
function csvRead(s:string){
  const rows:string[][]=[];let row:string[]=[],v="",quoted=false;
  for(let i=0;i<s.length;i++){
    const ch=s[i];
    if(ch==='"'){if(quoted&&s[i+1]==='"'){v+='"';i++}else quoted=!quoted}
    else if(!quoted&&ch===","){row.push(v);v=""}
    else if(!quoted&&(ch==="\n"||ch==="\r")){if(ch==="\r"&&s[i+1]==="\n")i++;row.push(v);rows.push(row);row=[];v=""}
    else v+=ch;
  }
  if(quoted)throw Error("CSV thiếu dấu ngoặc kép.");
  if(v||row.length)rows.push([...row,v]);return rows;
}
type ImportLine={line:number;category?:string;error?:string;skip?:boolean;data?:Entry&{clientRequestId:string}};
function readPreview(raw:string,cats:Cat[],wallets:Wallet[],tags:Tag[],known:Set<string>):ImportLine[]{
  const rows=csvRead(raw.replace(/^\uFEFF/,""));if(rows.shift()?.join(",")!==columns.join(","))throw Error("Đây không phải tệp CSV xuất từ Nummivio. Mở Xuất giao dịch để lấy tệp đúng định dạng.");
  const indexByCategory=categoryIndex(cats);
  const seen=new Set<string>(),checkWallet=(id:string)=>wallets.some(w=>w.id===id&&!w.archived);
  return rows.map((row,index)=>{
    const line=index+2;
    try{
      if(row.length!==columns.length)throw Error("Sai số cột.");
      const [id,type,val,wid,to,cid,day,note,tids]=row;
      if(!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)||seen.has(id))throw Error("Mã giao dịch thiếu, sai hoặc trùng trong tệp.");
      seen.add(id);if(known.has(id))return {line,skip:true};
      if(!Object.keys(typeLabels).includes(type))throw Error("Loại giao dịch không hợp lệ.");
      if(!/^-?\d+$/.test(val))throw Error("Số tiền không hợp lệ.");
      const value=Number(val);amount(type==="ADJUSTMENT"?String(Math.abs(value)):val);
      cleanDate(day);if(!checkWallet(wid))throw Error("Ví đã lưu trữ hoặc không thuộc tài khoản này.");
      if(type==="TRANSFER"?(wid===to||!checkWallet(to)):!!to)throw Error("Ví đích không hợp lệ.");
      if(type==="INCOME"||type==="EXPENSE"){
        const problem=indexByCategory.postingProblem({id:cid,kind:type});
        if(problem)throw Error(problem);
      }else if(cid)throw Error("Loại giao dịch này không dùng danh mục.");
      if(note.length>2000)throw Error("Ghi chú dài quá 2.000 ký tự.");
      const tagIds=tids?tids.split(";"):[];
      if(tagIds.length>50||new Set(tagIds).size!==tagIds.length||tagIds.some(id=>!tags.some(t=>t.id===id)))throw Error("Dòng này không thuộc tài khoản hiện tại.");
      return {line,category:indexByCategory.path(cid),data:{clientRequestId:id,type,amount:value,walletId:wid,toWalletId:to||undefined,categoryId:cid||undefined,date:day,note,tagIds}};
    }catch(e){return {line,error:e instanceof Error?e.message:String(e)}}
  });
}
function CsvSettings({api,back,changed,active}:CatalogProps){
  const [mode,M]=useState<"menu"|"import">("menu"),[raw,R]=useState(""),[preview,P]=useState<ImportLine[]>([]),[msg,I]=useState("");
  const [limit,L]=useState(20);const a=useAction(),{ask,dialog}=useConfirmDialog();
  const clear=(s:string)=>{R(s);P([]);I("");L(20);a.clear()};
  const exportCsv=()=>void a.run(async()=>{
    const tx=await api.get<Tx[]>("/transactions");
    const csv=[columns.join(","),...tx.map(x=>columns.map(k=>csvEscape(k==="clientRequestId"?x.clientRequestId||x.id:k==="tagIds"?(x.tagIds||[]).join(";"):x[k])).join(","))].join("\r\n");
    await shareFile(csv,"csv");
  });
  const inspect=()=>void a.run(async()=>{
    if(!raw.trim())throw Error("Chọn tệp hoặc dán nội dung CSV.");if(raw.length>2e6)throw Error("Tệp vượt quá 2 MB.");
    const [cats,wallets,tags,existing]=await Promise.all([api.get<Cat[]>("/categories"),api.get<Wallet[]>("/wallets"),api.get<Tag[]>("/tags"),api.get<Tx[]>("/transactions")]);
    const known=new Set(existing.flatMap(x=>[x.id,x.clientRequestId||x.id]));const rows=readPreview(raw,cats,wallets,tags,known);
    P(rows);L(20);I(rows.length?"":"Tệp không có dòng giao dịch.");
  });
  const apply=()=>void a.run(async()=>{
    const existing=await api.get<Tx[]>("/transactions"),known=new Set(existing.flatMap(x=>[x.id,x.clientRequestId||x.id]));
    const failed:ImportLine[]=[];let inserted=0,skipped=0;
    for(const x of preview){
      if(x.skip||!x.data||known.has(x.data.clientRequestId)){skipped++;continue}
      try{await api.post("/transactions",x.data);inserted++;}
      catch(e){failed.push({...x,error:errorMessage(e)})}
    }
    P(failed);
    const result="Đã nhập "+inserted+" giao dịch"+(skipped?" · bỏ qua "+skipped+" dòng đã có":"")+".";
    if(failed.length){I(result+" "+failed.length+" dòng chưa nhập. Kiểm tra lỗi bên dưới.");if(inserted)changed()}
    else if(inserted){I("");R("");changed(result)}
    else I("Không có giao dịch mới để nhập.");
  });
  useBack(active&&(a.busy||mode==="import"),()=>{if(!a.busy)M("menu")});
  const canAdd=preview.filter(x=>!x.skip&&x.data&&!x.error).length;
  if(mode==="menu")return <Screen title="Giao dịch CSV" back={()=>{if(!a.busy)back()}} working={a.busy}><Caption>Tệp chứa số tiền và ghi chú. Chỉ gửi đến nơi bạn tin cậy.</Caption>
    <View><Line title="Xuất giao dịch" meta={Platform.OS==="web"?"Tải tệp CSV từ sổ hiện tại":"Chia sẻ tệp CSV từ sổ hiện tại"} icon="upload" go={a.busy?undefined:exportCsv}/>
      <Line title="Nhập lại tệp Nummivio" meta="Chỉ nhận tệp CSV xuất từ tài khoản này" icon="download" go={a.busy?undefined:()=>{a.clear();M("import")}}/></View>
    <Notice error={a.error}/></Screen>;
  return <Screen title="Nhập lại tệp Nummivio" back={()=>{if(!a.busy)M("menu")}} working={a.busy}>
    <Caption>Chọn tệp CSV đã xuất từ tài khoản này. Sao kê ngân hàng và bảng tính khác chưa dùng được. Bạn sẽ xem từng dòng trước khi nhập.</Caption>
    <Action label="Chọn tệp CSV" icon="download" disabled={a.busy} go={()=>void a.run(async()=>{const f=await fileText(["text/csv","text/plain","application/csv","application/vnd.ms-excel"],2e6);if(f)clear(f.raw)})}/>
    <Field label="Hoặc dán nội dung CSV" multiline editable={!a.busy} maxLength={2000000} value={raw} onChangeText={clear} autoCapitalize="none" autoCorrect={false} style={{maxHeight:160}}/>
    <Notice error={a.error}/>{!!msg&&<Caption>{msg}</Caption>}
    {!preview.length||preview.some(x=>x.error)?<Action label="Kiểm tra trước khi nhập" tone="primary" go={inspect} disabled={a.busy}/>:null}
    {!!preview.length&&<View><Heading>Xem trước</Heading><Caption>{preview.length+" dòng · "+canAdd+" có dữ liệu để nhập"}</Caption>
      {preview.slice(0,limit).map(x=><Line key={x.line} title={"Dòng "+x.line} meta={x.error||(x.skip?"Đã có · sẽ bỏ qua":x.data?[x.category,x.data.note||typeLabels[x.data.type],prettyDay(x.data.date)].filter(Boolean).join(" · "):"")} amount={x.data?signedTx(x.data):undefined} danger={!!x.error}/>)}
      {limit<preview.length&&<Action label="Xem thêm dòng" go={()=>L(x=>x+30)}/>}
    </View>}
    {!!preview.length&&!preview.some(x=>x.error)&&canAdd>0&&<Action label={"Nhập "+canAdd+" giao dịch"} tone="primary" disabled={a.busy}
      go={()=>ask("Nhập "+canAdd+" giao dịch?","Các dòng đã có sẽ được bỏ qua.",apply,"Nhập giao dịch",false)}/>}
    {!!preview.length&&!canAdd&&!preview.some(x=>x.error)&&<Caption>Không có giao dịch mới để nhập.</Caption>}
    {dialog}
  </Screen>;
}
const backupKeys=["wallets","categories","tags","transactions","transactionTags","budgets","goals","contributions","recurring"] as const;
type Backup={version:1}&Record<(typeof backupKeys)[number],Record<string,unknown>[]>;
function validateBackup(v:unknown):Backup {
  if(!v||typeof v!=="object"||Array.isArray(v))throw Error("Bản sao lưu không hợp lệ.");
  const data=v as Record<string,unknown>;if(data.version!==1)throw Error("Phiên bản bản sao lưu không được hỗ trợ.");
  for(const key of backupKeys){const rows=data[key];if(!Array.isArray(rows)||rows.some(x=>!x||typeof x!=="object"||Array.isArray(x)))throw Error("Dữ liệu không hợp lệ: "+key);}
  return v as Backup;
}
function BackupSettings({api,back,changed,active}:CatalogProps){
  const [chosen,C]=useState<{name:string;data:Backup}|null>(null),a=useAction(),{ask,dialog}=useConfirmDialog();
  const pick=()=>void a.run(async()=>{
    C(null);const f=await fileText(["application/json","text/plain","application/octet-stream"],10e6);if(!f)return;
    let obj:unknown;try{obj=JSON.parse(f.raw)}catch{throw Error("Tệp không phải JSON hợp lệ.")}
    C({name:f.name,data:validateBackup(obj)});
  });
  const exportBackup=()=>void a.run(async()=>{await shareFile(JSON.stringify(validateBackup(await api.get("/backup"))),"json")});
  useBack(active&&a.busy,()=>{});
  return <Screen title="Sao lưu & khôi phục" back={()=>{if(!a.busy)back()}} working={a.busy}>
    <Caption>Bản sao JSON gồm toàn bộ sổ, không chứa mật khẩu. Cất tệp ở nơi riêng tư.</Caption>
    {!chosen?<View><Line title="Xuất bản sao JSON" meta="Lưu một bản của dữ liệu hiện tại" icon="backup" go={a.busy?undefined:exportBackup}/>
      <Line title="Khôi phục từ tệp" meta="Chọn tệp để kiểm tra trước" icon="restore" go={a.busy?undefined:pick}/></View>:
      <><View style={{gap:space.sm}}><Label>Bản sao đã chọn</Label><Heading>{chosen.name}</Heading>
        <Caption>{chosen.data.wallets.length+" ví · "+chosen.data.transactions.length+" giao dịch · "+chosen.data.budgets.length+" hạn mức · "+chosen.data.goals.length+" mục tiêu"}</Caption></View>
      <Caption>Khôi phục sẽ thay thế, không gộp, toàn bộ dữ liệu đang có. Xuất bản sao hiện tại trước nếu cần.</Caption>
      <Action label="Xuất bản sao hiện tại" go={exportBackup} disabled={a.busy} icon="backup"/>
      <Action label="Thay thế dữ liệu hiện tại" tone="danger" icon="restore" disabled={a.busy} go={()=>ask("Khôi phục toàn bộ sổ?",
        "Toàn bộ dữ liệu sổ hiện tại sẽ bị thay thế. Không thể hoàn tác nếu không có bản sao trước.",
        ()=>void a.run(()=>api.post("/backup/restore",chosen.data),()=>{C(null);changed("Đã khôi phục bản sao tài chính.")}),"Thay thế dữ liệu")}/>
      <Action label="Bỏ bản sao đã chọn" disabled={a.busy} go={()=>{C(null);a.clear()}}/></>}
    <Notice error={a.error}/>{dialog}
  </Screen>
}

