import React, { useRef, useState } from "react";
import { Alert, Pressable, Share, Text, TextInput, View } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import * as Files from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import type { ApiClient } from "../api";
import { useTheme } from "../theme";
import { categoryIcon, Icon, walletIcon, type IconName } from "../brand";
import { Field } from "../components";
import { CalendarField } from "../Calendar";
import { LockSetting } from "../AppLock";
import {
  Action, amount, Big, Caption, cleanDate, confirm, Empty, fmtSigned, Heading, iso, Label, Line, money, Notice, norm, Option,
  Overlay, Pending, PeriodChoice, PickerField, prettyDay, prettyMonth, Progress, Scope, Screen, Segments, useAction, useBack, useData,
} from "../secondary";

type Props = { api: ApiClient; onChanged?:()=>void; onLogout?:()=>void; onClose?:()=>void; onResetDemo?:()=>void; active?:boolean; refreshKey?:number; };
type NormalType = "EXPENSE"|"INCOME";
type Cat = { id:string; name:string; type:NormalType; icon?:string; parentId?:string|null; archived:boolean };
type Wallet = { id:string; name:string; type:string; archived:boolean };
type Tag = { id:string; name:string };
type Profile = {id:string;displayName:string;email:string;timezone:string};
type Entry = { type:string;amount:number;walletId:string;toWalletId?:string|null;categoryId?:string|null;date:string;note?:string|null;tagIds?:string[] };
type Tx = Entry & {id:string;clientRequestId?:string|null};
type EditTx = {id:string;type:string;amount:number;walletId:string;toWalletId?:string;categoryId?:string;date:string;note?:string;tagIds:string[]};
type Budget = {id:string;categoryId:string;month:string;limit:number;spent:number;remaining:number};
type Goal = {id:string;name:string;targetAmount:number;targetDate:string;savedAmount:number};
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
function catChoices(cats:Cat[],type:NormalType,includeParents:boolean): Option[] {
  return cats.filter(c=>c.type===type&&!c.archived&&(!c.parentId||!catBy(cats,c.parentId)?.archived)&&(includeParents||!hasKids(cats,c.id)))
    .map(c=>({id:c.id,title:pathOf(cats,c.id),meta:hasKids(cats,c.id)?"Cả nhóm, gồm danh mục con":undefined,icon:catGlyph(cats,c.id)}))
    .sort((a,b)=>a.title.localeCompare(b.title,"vi"));
}
function signedTx(x:Entry,walletId?:string) {
  if(x.type==="TRANSFER")return walletId?fmtSigned(x.walletId===walletId?-x.amount:x.amount):"↔ "+money(x.amount);
  return fmtSigned(x.type==="EXPENSE"?-x.amount:x.amount);
}
function editModel(x:Tx):EditTx{return {...x,toWalletId:x.toWalletId??undefined,categoryId:x.categoryId??undefined,note:x.note??undefined,tagIds:x.tagIds||[]}}
function useFormExit(close:()=>void,busy:boolean) {
  const dirty=useRef(false); const touch=()=>{dirty.current=true};
  const cancel=()=>{if(busy)return;if(!dirty.current){close();return}Alert.alert("Bỏ thay đổi?","Những thay đổi chưa lưu sẽ bị bỏ.",[{text:"Viết tiếp",style:"cancel"},{text:"Bỏ thay đổi",style:"destructive",onPress:close}],{cancelable:true})};
  return {touch,cancel};
}
function Save({action,label,submit}:{action:ReturnType<typeof useAction>;label:string;submit:()=>void}) {
  return <><Notice error={action.error}/><Action label={action.busy?"Đang lưu…":label} go={submit} disabled={action.busy} tone="primary"/></>
}
function InfoPair({label,value}:{label:string;value:string}){
  const c=useTheme();return <View style={{gap:3,flex:1}}><Label>{label}</Label><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.6} style={{fontVariant:["tabular-nums"],fontWeight:"600",fontSize:21,color:c.ink}}>{value}</Text></View>
}
function PlanRow({title,numbers,status,icon,pctValue,max,go}:{title:string;numbers:string;status:string;icon:IconName;pctValue:number;max:number;go:()=>void}){
  const c=useTheme();return <Pressable accessibilityRole="button" accessibilityLabel={[title,numbers,status].join(", ")} onPress={go}
    style={({pressed})=>({gap:8,minHeight:80,paddingVertical:15,borderBottomWidth:1,borderColor:c.line,opacity:pressed?.66:1})}>
    <View style={{flexDirection:"row",alignItems:"center",gap:9}}><Icon name={icon} size={21}/><Text style={{flex:1,color:c.ink,fontSize:17,lineHeight:22,fontWeight:"600"}}>{title}</Text><Icon name="next" size={16} color={c.muted}/></View>
    <View style={{marginLeft:30,gap:8}}><Text style={{fontVariant:["tabular-nums"],color:c.ink,fontSize:15}}>{numbers}</Text><Progress max={max} value={pctValue} label={status}/><Caption>{status}</Caption></View>
  </Pressable>
}
const budgetStatus=(b:Budget)=>b.remaining<0?"Vượt hạn mức "+money(-b.remaining):b.remaining===0?"Đã dùng hết hạn mức":(b.spent>=b.limit*.8?"Sắp hết · còn ":"Còn ")+money(b.remaining);
const goalStatus=(g:Goal)=>g.savedAmount>=g.targetAmount?"Đã đạt mục tiêu":"Còn thiếu "+money(g.targetAmount-g.savedAmount);
// A parent budget already covers its children. Aggregate only independent scopes.
function BudgetOverview({budgets,cats}:{budgets:Budget[];cats:Cat[]}) {
  const ids=new Set(budgets.map(b=>b.categoryId));
  const scopes=budgets.filter(b=>{const parent=catBy(cats,b.categoryId)?.parentId;return !parent||!ids.has(parent)});
  const total=scopes.reduce((a,b)=>a+Number(b.limit),0),spent=scopes.reduce((a,b)=>a+Number(b.spent),0),left=total-spent;
  return <View style={{gap:4}}><Label>{left<0?"Tổng vượt hạn mức":"Còn trong ngân sách"}</Label><Big>{money(Math.abs(left))}</Big>
    <Caption>{"Đã chi "+money(spent)+" / "+money(total)}{scopes.length!==budgets.length?" · Không cộng lặp hạn mức con":""}</Caption></View>;
}
type PlanDetail={kind:"budget"|"goal";id:string};
type PlanEditor={kind:"budget";item?:Budget}|{kind:"goal";item?:Goal}|{kind:"contribute";item:Goal};
export function BudgetScreen({api,onChanged,refreshKey=0,active=true,onEditTransaction}:Props&{onEditTransaction?:(tx:EditTx)=>void}) {
  const [tab,tabTo]=useState<"budget"|"goal">("budget"), [month,setMonth]=useState(iso().slice(0,7));
  const [detail,D]=useState<PlanDetail|null>(null), [form,F]=useState<PlanEditor|null>(null);
  const [rev,updated]=useState(0),[budgetTx,BT]=useState(false);
  const r=useData(async()=>{const [budgets,goals,cats]=await Promise.all([
    api.get<Budget[]>("/budgets?month="+month),api.get<Goal[]>("/goals"),api.get<Cat[]>("/categories"),
  ]);return {budgets,goals,cats}},[api,month,refreshKey]);
  const reload=()=>{r.reload();updated(x=>x+1)};
  const changed=()=>{reload();onChanged?.()};
  useBack(active&&!!detail&&!form,()=>budgetTx?BT(false):D(null));
  const data=r.data;
  function changeTab(t:"budget"|"goal"){tabTo(t);D(null);F(null)}
  const chosenBudget=detail?.kind==="budget"?data?.budgets.find(b=>b.id===detail.id):undefined;
  const chosenGoal=detail?.kind==="goal"?data?.goals.find(g=>g.id===detail.id):undefined;
  if(budgetTx&&chosenBudget&&data){
    const range=scopeRange({kind:"month",month:chosenBudget.month});
    return <BudgetTxPage api={api} cats={data.cats} budget={chosenBudget} range={range} back={()=>BT(false)} refreshKey={refreshKey}
      edit={onEditTransaction?x=>onEditTransaction(editModel(x)):undefined}/>;
  }
  return <>
    {detail&&data&&(chosenBudget||chosenGoal)?<PlanDetails api={api} budget={chosenBudget} goal={chosenGoal} cats={data.cats} back={()=>D(null)} edit={()=>chosenBudget?F({kind:"budget",item:chosenBudget}):chosenGoal&&F({kind:"goal",item:chosenGoal})} contribute={()=>chosenGoal&&F({kind:"contribute",item:chosenGoal})}
      browseBudget={()=>BT(true)} deleted={()=>{D(null);changed()}} changed={changed} refreshKey={refreshKey+":"+rev}/>:
      <Screen title="Kế hoạch" refresh={reload} refreshing={r.loading&&!!data}>
        <Segments items={([["budget","Ngân sách"],["goal","Mục tiêu"]] as const)} value={tab} onChange={changeTab}/>
        {tab==="budget"&&<PeriodChoice monthsOnly scope={{kind:"month",month}} onChange={s=>setMonth(s.month)}/>}
        <Notice error={r.error} retry={reload}/>{!data&&r.loading&&<Pending/>}
        {data&&<>
          {tab==="budget"&&data.budgets.length>0&&<BudgetOverview budgets={data.budgets} cats={data.cats}/>}
          {tab==="budget"?<View>{data.budgets.map(b=><PlanRow key={b.id} title={pathOf(data.cats,b.categoryId)} numbers={money(b.spent)+" / "+money(b.limit)} status={budgetStatus(b)} icon={catGlyph(data.cats,b.categoryId)} pctValue={b.spent} max={b.limit} go={()=>D({kind:"budget",id:b.id})}/>)}
            {!data.budgets.length&&<Empty title="Tháng này chưa có ngân sách" body="Đặt hạn mức cho một danh mục hoặc cả nhóm."/>}</View>:
            <View>{data.goals.map(g=><PlanRow key={g.id} title={g.name} numbers={money(g.savedAmount)+" / "+money(g.targetAmount)} status={goalStatus(g)+" · "+prettyDay(g.targetDate)} icon="goal" pctValue={g.savedAmount} max={g.targetAmount} go={()=>D({kind:"goal",id:g.id})}/>)}
              {!data.goals.length&&<Empty title="Chưa có mục tiêu" body="Chọn một khoản muốn để dành và ngày muốn đạt."/>}</View>}
          <Action label={tab==="budget"?"Đặt hạn mức":"Thêm mục tiêu"} icon="plus" tone="primary" go={()=>F({kind:tab})}/>
        </>}
      </Screen>}
    {form&&data&&<PlanForm key={form.kind+String(form.item?.id)} api={api} draft={form} cats={data.cats} month={month} close={()=>F(null)} saved={()=>{F(null);changed()}}/>}
  </>;
}
function PlanDetails({api,budget:b,goal:g,cats,back,edit,contribute,browseBudget,deleted,changed,refreshKey}:{
  api:ApiClient;budget?:Budget;goal?:Goal;cats:Cat[];back:()=>void;edit:()=>void;contribute:()=>void;browseBudget:()=>void;deleted:()=>void;changed:()=>void;refreshKey:string
}){
  const a=useAction(), hist=useData(()=>g?api.get<Contribution[]>("/goals/"+g.id+"/contributions"):Promise.resolve([]),[api,g?.id,refreshKey]);
  const remove=()=>confirm(b?"Xóa hạn mức?":"Xóa mục tiêu?",b?"Các giao dịch đã ghi không bị thay đổi.":"Mục tiêu và lịch sử góp vào mục tiêu này sẽ bị xóa. Số dư ví không thay đổi.",
    ()=>void a.run(()=>api.del((b?"/budgets/":"/goals/")+(b?.id||g?.id)),deleted));
  return <Screen title={b?"Chi tiết hạn mức":"Chi tiết mục tiêu"} back={back}>
    <View style={{gap:4}}><Label>{b?prettyMonth(b.month):g?"Hoàn thành trước "+prettyDay(g.targetDate):""}</Label><Heading>{b?pathOf(cats,b.categoryId):g?.name}</Heading></View>
    {b&&<><View><Label>{b.remaining<0?"Vượt hạn mức":"Còn trong hạn mức"}</Label><Big>{money(Math.abs(b.remaining))}</Big><Caption>{"Hạn mức "+money(b.limit)}</Caption></View>
      <Progress value={b.spent} max={b.limit} label={budgetStatus(b)}/><Caption>{"Đã chi "+money(b.spent)+" · "+budgetStatus(b)}</Caption>
      {hasKids(cats,b.categoryId)&&<Caption>Gồm khoản chi ghi trực tiếp vào nhóm và các danh mục con. Không cộng thêm các hạn mức con.</Caption>}
      <Action label="Xem khoản chi" tone="primary" go={browseBudget}/><Line title="Sửa hạn mức" icon="edit" go={edit}/></>}
    {g&&<><View><Label>Đã góp</Label><Big>{money(g.savedAmount)}</Big><Caption>{"Mục tiêu "+money(g.targetAmount)}</Caption></View>
      <Progress value={g.savedAmount} max={g.targetAmount} label={goalStatus(g)}/><Caption>{goalStatus(g)}</Caption>
      <Action label="Ghi khoản góp" tone="primary" icon="plus" go={contribute}/><View><Heading>Lịch sử góp</Heading>
        <Notice error={hist.error} retry={hist.reload}/>{hist.loading&&!hist.data&&<Pending/>}
        {!hist.loading&&hist.data?.length===0&&<Empty title="Chưa ghi khoản góp nào"/>}
        {hist.data?.map(x=><Line key={x.id} title={prettyDay(x.date)} amount={fmtSigned(x.amount)} icon="savings"
          go={()=>Alert.alert("Khoản góp "+money(x.amount),prettyDay(x.date),[{text:"Đóng",style:"cancel"},{text:"Xóa khoản góp",style:"destructive",onPress:()=>confirm("Xóa khoản góp?","Số tiền đã góp sẽ giảm "+money(x.amount)+". Số dư ví không thay đổi.",()=>void a.run(()=>api.del("/goals/"+g.id+"/contributions/"+x.id),changed))}])}/>)}</View>
      <Line title="Sửa mục tiêu" icon="edit" go={edit}/></>}
    <Notice error={a.error}/><Action label={b?"Xóa hạn mức":"Xóa mục tiêu"} tone="danger" icon="trash" disabled={a.busy} go={remove}/>
  </Screen>
}
function PlanForm({api,draft,cats,month,close,saved}:{api:ApiClient;draft:PlanEditor;cats:Cat[];month:string;close:()=>void;saved:()=>void}){
  const b=draft.kind==="budget"?draft.item:undefined,g=draft.kind==="goal"?draft.item:undefined;
  const [name,N]=useState(g?.name||""),[value,V]=useState(b?String(b.limit):g?String(g.targetAmount):"");
  const [day,D]=useState(g?.targetDate||iso()),[cat,C]=useState(b?.categoryId||"");
  const a=useAction(),{touch,cancel}=useFormExit(close,a.busy);
  const title=draft.kind==="contribute"?"Ghi khoản góp":draft.kind==="budget"?(b?"Sửa hạn mức":"Đặt hạn mức"):(g?"Sửa mục tiêu":"Thêm mục tiêu");
  function submit(){void a.run(async()=>{
    const sum=amount(value);
    if(draft.kind==="contribute")return api.post("/goals/"+draft.item.id+"/contributions",{amount:sum,date:cleanDate(day)});
    if(draft.kind==="budget") {
      if(!cat)throw Error("Chọn danh mục cần đặt hạn mức.");
      return b?api.patch("/budgets/"+b.id,{limit:sum}):api.post("/budgets",{month,limit:sum,categoryId:cat});
    }
    if(!name.trim())throw Error("Nhập tên mục tiêu.");
    const data={name:name.trim(),targetAmount:sum,targetDate:cleanDate(day)};
    return g?api.patch("/goals/"+g.id,data):api.post("/goals",{...data,icon:"goal"});
  },saved)}
  return <Overlay title={title} close={cancel}>
    {draft.kind==="budget"&&<><Caption>{prettyMonth(month)}</Caption>{b?<Line title={pathOf(cats,cat)} icon={catGlyph(cats,cat)}/>:<PickerField label="Danh mục" value={cat} onChange={s=>{touch();C(s)}} choices={catChoices(cats,"EXPENSE",true)} empty="Chưa có danh mục chi đang dùng."/>}</>}
    {draft.kind==="goal"&&<Field label="Tên mục tiêu" value={name} maxLength={128} onChangeText={x=>{touch();N(x)}} placeholder="Ví dụ: Quỹ đi Đà Lạt"/>}
    {draft.kind==="contribute"&&<Heading>{draft.item.name}</Heading>}
    <Field label={draft.kind==="budget"?"Hạn mức (₫)":draft.kind==="contribute"?"Số tiền góp (₫)":"Số tiền mục tiêu (₫)"} value={value} onChangeText={x=>{touch();V(x)}} keyboardType="number-pad" placeholder="0"/>
    {draft.kind!=="budget"&&<CalendarField label={draft.kind==="goal"?"Ngày hoàn thành":"Ngày góp"} value={day} onChange={s=>{touch();D(s)}}/>}
    {draft.kind==="contribute"&&<Caption>Khoản góp chỉ cập nhật tiến độ mục tiêu, không trừ tiền trong ví.</Caption>}
    <Save action={a} label={draft.kind==="contribute"?"Lưu khoản góp":draft.kind==="goal"?"Lưu mục tiêu":"Lưu hạn mức"} submit={submit}/>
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
function expenseShare(n:number,total:number){return total>0?new Intl.NumberFormat("vi-VN",{maximumFractionDigits:1}).format(n*100/total)+"%":""}
function RankedCategory({title,total,value,icon,go}:{title:string;total:number;value:number;icon:IconName;go:()=>void}) {
  const c=useTheme(),share=expenseShare(value,total),width=total>0?Math.max(0,Math.min(100,value*100/total)):0;
  return <Pressable accessibilityRole="button" accessibilityLabel={[title,fmtSigned(-value),share+" tổng chi"].join(", ")} onPress={go}
    style={({pressed})=>({paddingVertical:11,minHeight:59,borderBottomWidth:1,borderBottomColor:c.line,opacity:pressed?.65:1,gap:6})}>
    <View style={{flexDirection:"row",alignItems:"center",gap:9}}><Icon name={icon} size={20}/><Text style={{flex:1,color:c.ink,fontSize:16,fontWeight:"600"}}>{title}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit style={{color:c.ink,fontVariant:["tabular-nums"],maxWidth:"46%",fontWeight:"600",fontSize:16}}>{fmtSigned(-value)}</Text><Icon name="next" size={15} color={c.muted}/></View>
    <View style={{marginLeft:29,flexDirection:"row",alignItems:"center",gap:9}}><View style={{width:"35%",height:4,borderRadius:3,backgroundColor:c.border}}><View style={{width:`${width}%`,height:4,borderRadius:3,backgroundColor:c.ink}}/></View>
      <Text style={{color:c.muted,fontSize:12}}>{share+" tổng chi"}</Text></View>
  </Pressable>;
}
export function ReportsScreen({api,refreshKey=0,active=true,onEditTransaction}:{onEditTransaction?:(tx:EditTx)=>void}&Props) {
  const [scope,S]=useState<Scope>({kind:"month",month:iso().slice(0,7)});
  const [stack,st]=useState<ReportRoute[]>([{page:"summary"}]),route=stack[stack.length-1];
  const push=(next:ReportRoute)=>st(xs=>[...xs,next]); const pop=()=>st(xs=>xs.length>1?xs.slice(0,-1):xs);
  useBack(active&&stack.length>1,pop);
  const {from,to}=scopeRange(scope),q="?from="+from+"&to="+to;
  const r=useData(async()=>{const [summary,cats,wallets]=await Promise.all([api.get<Summary>("/reports/summary"+q),api.get<Cat[]>("/categories"),api.get<Wallet[]>("/wallets")]);return {summary,cats,wallets}},[api,q,refreshKey]);
  const {summary:a,cats=[],wallets=[]}=r.data||{},period=scope.kind==="month"?prettyMonth(scope.month):"Năm "+scope.month.slice(0,4);
  const roots=a?.byParentCategory||rootSummary(a?.byCategory||[],cats);
  function intoCat(id:string|null) {
    if(id&&hasKids(cats,id)){push({page:"parents",id});return}
    push({page:"transactions",filter:{mode:"cat",id,exact:true,title:catBy(cats,id)?.name||"Không phân loại"}})
  }
  const edit=(x:Tx,wallet?:string)=>onEditTransaction?onEditTransaction(editModel(x)):push({page:"entry",tx:x,wallet});
  if(route.page==="transactions")return <ReportTransactions api={api} filter={route.filter} period={period} from={from} to={to} cats={cats} wallets={wallets} back={pop} edit={edit} refreshKey={refreshKey}/>;
  if(route.page==="entry"){const x=route.tx;return <Screen title="Chi tiết giao dịch" back={pop}><View><Label>{typeLabels[x.type]}</Label><Big>{signedTx(x,route.wallet)}</Big></View>
    <Line title="Ghi chú" meta={x.note||"Không có ghi chú"}/><Line title="Ngày giao dịch" meta={prettyDay(x.date)}/>
    <Line title="Ví" meta={getWallet(wallets,x.walletId)}/>{x.toWalletId&&<Line title="Ví nhận" meta={getWallet(wallets,x.toWalletId)}/>}
    {x.categoryId&&<Line title="Danh mục" meta={pathOf(cats,x.categoryId)}/>}</Screen>}
  const name=route.page==="summary"?"Báo cáo":route.page==="parents"?(catBy(cats,route.id)?.name||"Chi theo nhóm"):route.page==="wallets"?"Theo ví":"Theo ngày";
  return <Screen title={name} back={stack.length>1?pop:undefined} refresh={r.reload} refreshing={r.loading&&!!a}>
    {route.page==="summary"?<PeriodChoice scope={scope} onChange={S}/>:<Caption>{period}</Caption>}
    <Notice error={r.error} retry={r.reload}/>{!a&&r.loading&&<Pending/>}
    {a&&route.page==="summary"&&<>
      <View><Label>Thu trừ chi trong kỳ</Label><Big>{fmtSigned(a.net)}</Big></View>
      <View style={{flexDirection:"row",gap:12}}><InfoPair label="Tổng thu" value={fmtSigned(a.income)}/><InfoPair label="Tổng chi" value={fmtSigned(-a.expense)}/></View>
      <View style={{gap:3}}><Heading>Chi theo danh mục</Heading>
        {roots.length===0&&<Empty title="Chưa có khoản chi trong kỳ" body="Các khoản chuyển ví không được tính là thu hay chi."/>}
        {roots.map(v=><RankedCategory key={v.categoryId||"none"} title={catBy(cats,v.categoryId)?.name||"Không phân loại"}
          total={a.expense} value={v.amount} icon={catGlyph(cats,v.categoryId)} go={()=>intoCat(v.categoryId)}/>)}
      </View>
      <View><Heading>Xem theo</Heading><Line title="Ví" icon="wallet" go={()=>push({page:"wallets"})}/>
        <Line title="Ngày giao dịch" icon="calendar" go={()=>push({page:"days"})}/></View>
    </>}
    {a&&route.page==="parents"&&(()=>{
      const id=route.id, parent=catBy(cats,id), rows=a.byCategory.filter(x=>x.categoryId===id||catBy(cats,x.categoryId)?.parentId===id);
      const total=Number(roots.find(x=>x.categoryId===id)?.amount??rows.reduce((s,x)=>s+Number(x.amount),0));
      const label=parent?.name||"Nhóm danh mục";
      return <><View><Label>Tổng chi của nhóm</Label><Big>{fmtSigned(-total)}</Big></View><View><Heading>Theo danh mục con</Heading>
        {rows.map(v=>{const direct=v.categoryId===id,title=direct?"Ghi trực tiếp vào nhóm":catBy(cats,v.categoryId)?.name||"Không phân loại";
          return <Line key={v.categoryId||"none"} title={title} meta={direct?"Khoản ghi trước khi có mục con":expenseShare(v.amount,total)+" của nhóm"}
            icon={catGlyph(cats,v.categoryId)} amount={fmtSigned(-v.amount)} go={()=>push({page:"transactions",filter:{mode:"cat",id:v.categoryId,exact:true,title:direct?label+" · Ghi trực tiếp":title}})}/>})}
        {rows.length===0&&<Empty title="Không có khoản chi trong kỳ"/>}</View>
        <Action label="Xem tất cả giao dịch của nhóm" icon="receipt" go={()=>push({page:"transactions",filter:{mode:"cat",id,exact:false,title:label}})}/>
      </>
    })()}
    {a&&route.page==="wallets"&&<><View><Label>Số dư hiện tại của tất cả ví</Label><Big>{money(a.balance)}</Big><Caption>Số dư hiện tại không bị giới hạn bởi kỳ báo cáo.</Caption></View>
      <View><Heading>Thu trừ chi theo ví</Heading>{a.byWallet.map(v=>{const w=wallets.find(x=>x.id===v.walletId);return <Line key={v.walletId} title={w?.name||"Ví"} icon={walletIcon(w?.type||"OTHER")}
        meta={"Thu "+money(v.income)+" · Chi "+money(v.expense)} amount={fmtSigned(v.income-v.expense)} go={()=>push({page:"transactions",filter:{mode:"wallet",id:v.walletId,title:w?.name||"Ví"}})}/>})}
      {!a.byWallet.length&&<Empty title="Chưa có ví"/>}</View></>}
    {a&&route.page==="days"&&<View><Heading>Thu trừ chi theo ngày</Heading>{[...a.byDay].sort((x,y)=>y.date.localeCompare(x.date)).map(v=><Line key={v.date} title={prettyDay(v.date)}
      meta={"Thu "+money(v.income)+" · Chi "+money(v.expense)} amount={fmtSigned(v.income-v.expense)} go={()=>push({page:"transactions",filter:{mode:"day",date:v.date,title:prettyDay(v.date)}})}/>)}
      {!a.byDay.length&&<Empty title="Kỳ này chưa có thu chi"/>}</View>}
  </Screen>;
}
function ReportTransactions({api,filter,period,from,to,cats,wallets,back,edit,refreshKey}:{
  api:ApiClient;filter:Filter;period:string;from:string;to:string;cats:Cat[];wallets:Wallet[];back:()=>void;edit?:((x:Tx,wallet?:string)=>void);refreshKey:number
}){
  const wallet=filter.mode==="wallet"?filter.id:undefined,cat=filter.mode==="cat"?filter.id:undefined,exact=filter.mode==="cat"&&filter.exact;
  const date=filter.mode==="day"?filter.date:undefined;
  const q="?from="+(date||from)+"&to="+(date||to)+(wallet?"&walletId="+encodeURIComponent(wallet):"")+
    (filter.mode==="cat"?"&type=EXPENSE"+(cat?"&categoryId="+encodeURIComponent(cat):""):"");
  const r=useData(async()=>{const tx=await api.get<Tx[]>("/transactions"+q);
    // The server includes children for a root. The historical-direct row must not.
    return tx.filter(t=>cat===undefined||!exact||(t.categoryId??null)===cat)
      .sort((a,b)=>b.date.localeCompare(a.date));
  },[api,q,cat,exact,refreshKey]);
  return <Screen title={filter.title} back={back} refresh={r.reload} refreshing={r.loading&&!!r.data}>
    <Caption>{period}{filter.mode==="cat"?" · Khoản chi":""}</Caption>{wallet&&<Caption>Gồm cả chuyển ví và điều chỉnh. Các khoản này không tính vào tổng thu chi.</Caption>}
    <Notice error={r.error} retry={r.reload}/>{!r.data&&r.loading&&<Pending/>}
    {r.data&&<View><Heading>Giao dịch</Heading>{r.data.map(x=>{
      const w=getWallet(wallets,x.walletId),name=typeLabels[x.type]||"Giao dịch";
      const detail=x.type==="TRANSFER"?w+" → "+getWallet(wallets,x.toWalletId):[x.categoryId?pathOf(cats,x.categoryId):name,w].join(" · ");
      return <Line key={x.id} title={x.note?.trim()||((x.categoryId&&catBy(cats,x.categoryId)?.name)||name)} meta={prettyDay(x.date)+" · "+detail}
        icon={x.type==="TRANSFER"?"transfer":x.type==="ADJUSTMENT"?"adjustment":catGlyph(cats,x.categoryId)} amount={signedTx(x,wallet)} go={edit?()=>edit(x,wallet):undefined}/>
    })}{!r.data.length&&<Empty title="Không có giao dịch trong kỳ"/>}</View>}
  </Screen>
}


function BudgetTxPage({api,cats,budget:b,range,back,refreshKey,edit}:{api:ApiClient;cats:Cat[];budget:Budget;range:{from:string;to:string};back:()=>void;refreshKey:number;edit?:(t:Tx)=>void}){
  const w=useData(()=>api.get<Wallet[]>("/wallets"),[api,refreshKey]);
  if(!w.data)return <Screen title="Khoản chi" back={back}><Notice error={w.error} retry={w.reload}/>{w.loading&&<Pending/>}</Screen>;
  return <ReportTransactions api={api} cats={cats} wallets={w.data} filter={{mode:"cat",id:b.categoryId,exact:!hasKids(cats,b.categoryId),title:pathOf(cats,b.categoryId)}}
    period={prettyMonth(b.month)} {...range} back={back} edit={edit} refreshKey={refreshKey}/>;
}

type Dest = "root"|"account"|"cats"|"tags"|"rules"|"data"|"csv"|"backup";
type CatalogProps={api:ApiClient;back:()=>void;changed:()=>void;refreshKey:number};
export function SettingsScreen({api,onChanged,onLogout,onClose,onResetDemo,refreshKey=0,active=true}:Props) {
  const [dest,G]=useState<Dest>("root");
  const back=()=>{if(dest==="root")onClose?.();else if(dest==="csv"||dest==="backup")G("data");else G("root")};
  useBack(active&&(dest!=="root"||!!onClose),back);
  const p={api,back,changed:()=>onChanged?.(),refreshKey};
  if(dest==="account")return <AccountSettings {...p} logout={onLogout}/>;
  if(dest==="cats")return <CategoriesSettings {...p}/>;
  if(dest==="tags")return <TagsSettings {...p}/>;
  if(dest==="rules")return <RecurringSettings {...p}/>;
  if(dest==="csv"&&!api.isDemo)return <CsvSettings {...p}/>;
  if(dest==="backup"&&!api.isDemo)return <BackupSettings {...p}/>;
  if(dest==="data")return <Screen title="Dữ liệu & riêng tư" back={back}>{api.isDemo?
    <><Empty title="Đây là dữ liệu mẫu" body="Sổ dùng thử chạy trên máy và tự xóa khi thoát. Không nhập dữ liệu cá nhân vào đây."/>
      <Caption>Nhập, xuất CSV và sao lưu, khôi phục JSON chỉ có trên tài khoản thật. Dùng thử không đọc tệp của bạn.</Caption>
      {onResetDemo&&<Action label="Đặt lại dữ liệu mẫu" icon="restore" go={onResetDemo}/>}</>:
    <><View><Line title="Giao dịch CSV" meta="Xuất giao dịch hoặc kiểm tra tệp trước khi nhập" icon="csv" go={()=>G("csv")}/>
      <Line title="Sao lưu và khôi phục" meta="Lưu hoặc thay thế toàn bộ sổ bằng tệp JSON" icon="backup" go={()=>G("backup")}/></View>
      <Caption>Các tệp có thể chứa số dư và ghi chú riêng tư. Chỉ chia sẻ với nơi bạn tin cậy.</Caption></>}
  </Screen>;
  return <SettingsHome api={api} refreshKey={refreshKey} open={G} close={onClose}/>;
}
function SettingsHome({api,refreshKey,open:G,close:onClose}:{api:ApiClient;refreshKey:number;open:(v:Dest)=>void;close?:()=>void}) {
  const r=useData(async()=>{const [cats,rules]=await Promise.all([api.get<Cat[]>("/categories"),api.get<Rule[]>("/recurring")]);
    return {expenses:cats.filter(c=>!c.archived&&c.type==="EXPENSE").length,incomes:cats.filter(c=>!c.archived&&c.type==="INCOME").length,
      active:rules.filter(x=>x.active).length,total:rules.length}},[api,refreshKey]);
  return <Screen title="Cài đặt" backLabel="Đóng" back={onClose}>
    <View><Line title="Tài khoản & bảo mật" icon="profile" meta={api.isDemo?"Hồ sơ dùng thử":undefined} go={()=>G("account")}/>
    <Line title="Danh mục" icon="category" meta={r.data?r.data.expenses+" mục chi · "+r.data.incomes+" mục thu":"Nhóm và danh mục con"} go={()=>G("cats")}/>
    <Line title="Nhãn" icon="tag" go={()=>G("tags")}/>
    <Line title="Giao dịch định kỳ" icon="recurring" meta={r.data?(r.data.total?r.data.active+" đang chạy · "+r.data.total+" lịch":"Chưa có lịch"):undefined} go={()=>G("rules")}/>
    <Line title="Dữ liệu & riêng tư" icon="backup" go={()=>G("data")}/></View>
  </Screen>;
}
function AccountSettings({api,back,changed,refreshKey,logout}:CatalogProps&{logout?:()=>void}) {
  const r=useData(()=>api.get<Profile>("/me"),[api,refreshKey]),[open,O]=useState(false),a=useAction();
  const p=r.data;
  return <Screen title="Tài khoản & bảo mật" back={back} refresh={r.reload} refreshing={r.loading&&!!p}>
    <Notice error={r.error} retry={r.reload}/>{r.loading&&!p&&<Pending/>}
    {p&&<><View style={{gap:4}}><Heading>{p.displayName}</Heading><Caption>{p.email}</Caption></View>
      <Line title="Hồ sơ" meta={p.timezone} icon="profile" go={()=>O(true)}/>
      {api.isDemo?<Caption>Đây là hồ sơ mẫu. Khóa ứng dụng và xóa tài khoản chỉ có trên tài khoản thật.</Caption>:
        <View><Heading>Bảo mật</Heading><LockSetting/></View>}
      {logout&&<Action label={api.isDemo?"Thoát dùng thử":"Đăng xuất"} icon="logout" go={logout}/>}
      {!api.isDemo&&<><Notice error={a.error}/><Action label="Xóa tài khoản" icon="trash" tone="danger" disabled={a.busy}
        go={()=>confirm("Xóa tài khoản?","Toàn bộ ví, giao dịch và dữ liệu tài chính của tài khoản sẽ bị xóa. Thao tác này không thể hoàn tác.",
          ()=>void a.run(async()=>{await api.del("/me");await api.clear()},()=>logout?.()),"Xóa tài khoản")}/></>}
      {open&&<ProfileForm api={api} profile={p} close={()=>O(false)} saved={()=>{O(false);r.reload();changed()}}/>}
    </>}
  </Screen>
}
function ProfileForm({api,profile:p,close,saved}:{api:ApiClient;profile:Profile;close:()=>void;saved:()=>void}) {
  const [name,N]=useState(p.displayName),[zone,Z]=useState(p.timezone),a=useAction(),{touch,cancel}=useFormExit(close,a.busy);
  return <Overlay title="Sửa hồ sơ" close={cancel}><Field label="Tên hiển thị" value={name} maxLength={100} onChangeText={s=>{touch();N(s)}}/>
    <Field label="Múi giờ" value={zone} autoCapitalize="none" autoCorrect={false} onChangeText={s=>{touch();Z(s)}} placeholder="Asia/Ho_Chi_Minh"/>
    <Save action={a} label="Lưu hồ sơ" submit={()=>void a.run(async()=>{if(!name.trim()||!zone.trim())throw Error("Nhập tên và múi giờ.");
      try{new Intl.DateTimeFormat("vi",{timeZone:zone.trim()}).format(new Date())}catch{throw Error("Múi giờ không hợp lệ. Ví dụ: Asia/Ho_Chi_Minh.")}
      await api.patch("/me",{displayName:name.trim(),timezone:zone.trim()})},saved)}/></Overlay>;
}
type CategoryDraft={kind:"new";type:NormalType;parentId?:string}|{kind:"edit";cat:Cat};
function CategoriesSettings({api,back,changed,refreshKey}:CatalogProps){
  const r=useData(()=>api.get<Cat[]>("/categories"),[api,refreshKey]),[type,T]=useState<NormalType>("EXPENSE");
  const color=useTheme(),[query,Q]=useState("");
  const [expanded,E]=useState(""),[archived,A]=useState(false),[form,F]=useState<CategoryDraft|null>(null);
  const cats=r.data||[], roots=cats.filter(c=>c.type===type&&!c.archived&&!c.parentId),hidden=cats.filter(c=>c.type===type&&c.archived);
  const changeType=(s:NormalType)=>{T(s);E("");A(false);Q("")};
  const edit=(cat:Cat)=>F({kind:"edit",cat});
  const matches=query.trim()?cats.filter(c=>c.type===type&&norm(pathOf(cats,c.id)).includes(norm(query))):[];
  const add=()=>F({kind:"new",type,parentId:roots.find(c=>c.id===expanded)?.id});
  return <Screen title="Danh mục" back={back} refresh={r.reload} refreshing={r.loading&&!!r.data}
    end={r.data&&<Pressable accessibilityRole="button" accessibilityLabel="Thêm danh mục" onPress={add} style={{flexDirection:"row",alignItems:"center",gap:5,minHeight:48,paddingHorizontal:8}}>
      <Icon name="plus" size={18}/><Text style={{fontSize:15,color:color.ink,fontWeight:"600"}}>Thêm</Text></Pressable>}>
    <Segments items={types} value={type} onChange={changeType}/><Notice error={r.error} retry={r.reload}/>{!r.data&&r.loading&&<Pending/>}
    {r.data&&<>{(r.data.filter(c=>c.type===type).length>7||!!query)&&<View style={{minHeight:48,flexDirection:"row",alignItems:"center",gap:9,backgroundColor:color.surface,borderRadius:9,paddingHorizontal:12}}>
      <Icon name="search" size={18} color={color.muted}/><TextInput accessibilityLabel="Tìm danh mục" placeholder="Tìm nhóm hoặc danh mục con" value={query} onChangeText={Q} placeholderTextColor={color.muted} style={{flex:1,minHeight:48,color:color.ink,fontSize:15}}/></View>}
    {query.trim()?<View>{matches.map(c=><Line key={c.id} title={c.name} meta={[catBy(cats,c.parentId)?.name,c.archived?"Đã lưu trữ":""].filter(Boolean).join(" · ")} icon={catGlyph(cats,c.id)} go={()=>edit(c)}/>)}
      {!matches.length&&<Empty title="Không tìm thấy danh mục"/>}</View>:<><View>{roots.map(root=>{
      const kids=cats.filter(c=>c.parentId===root.id&&!c.archived);
      if(!hasKids(cats,root.id))return <Line key={root.id} title={root.name} icon={catGlyph(cats,root.id)} go={()=>edit(root)}/>;
      const open=expanded===root.id;
      return <View key={root.id}><Line title={root.name} meta={kids.length+" mục con đang dùng"} icon={catGlyph(cats,root.id)} mark={open?"chevron-up":"chevron-down"} go={()=>E(open?"":root.id)}/>
        {open&&<><Line inset={30} title="Thông tin nhóm" icon="edit" go={()=>edit(root)}/>
          {kids.map(c=><Line key={c.id} inset={30} title={c.name} icon={catGlyph(cats,c.id)} go={()=>edit(c)}/>)}</>}</View>
    })}{!roots.length&&<Empty title={type==="EXPENSE"?"Chưa có danh mục chi":"Chưa có danh mục thu"}/>}</View>
    {hidden.length>0&&<View><Line title={"Đã lưu trữ ("+hidden.length+")"} icon="archive" mark={archived?"chevron-up":"chevron-down"} go={()=>A(v=>!v)}/>
      {archived&&hidden.map(c=><Line key={c.id} inset={30} title={pathOf(cats,c.id)} go={()=>edit(c)}/>)}</View>}</>}
    {form&&<CategoryForm api={api} cats={cats} draft={form} close={()=>F(null)} saved={parent=>{F(null);if(parent)E(parent);r.reload();changed()}}/>}</>}
  </Screen>;
}
function CategoryForm({api,cats,draft,close,saved}:{api:ApiClient;cats:Cat[];draft:CategoryDraft;close:()=>void;saved:(parent?:string)=>void}){
  const old=draft.kind==="edit"?draft.cat:undefined;
  const [name,N]=useState(old?.name||""),[type,T]=useState<NormalType>(draft.kind==="new"?draft.type:draft.cat.type);
  const [parent,P]=useState(old?.parentId||(draft.kind==="new"?draft.parentId:"")||"");
  const a=useAction(),{touch,cancel}=useFormExit(close,a.busy),isGroup=!!old&&hasKids(cats,old.id);
  const parents:Option[]=[{id:"",title:"Không có nhóm cha",meta:"Đặt ở cấp đầu",icon:"category"},
    ...cats.filter(c=>c.id!==old?.id&&!c.parentId&&c.type===type&&(!c.archived||c.id===old?.parentId))
    .map(c=>({id:c.id,title:c.name,icon:catGlyph(cats,c.id)}))];
  const archBlocked=old&&!old.archived&&cats.some(c=>c.parentId===old.id&&!c.archived);
  const restoreBlocked=old?.archived&&old.parentId&&catBy(cats,old.parentId)?.archived;
  async function save(){
    const n=name.trim();if(!n)throw Error("Nhập tên danh mục.");
    const data={name:n,type,parentId:isGroup?null:parent||null,icon:categoryIcon(n,type,old?.icon)};
    if(old)await api.patch("/categories/"+old.id,data);else await api.post("/categories",data);
  }
  return <Overlay title={old?"Sửa danh mục":"Thêm danh mục"} close={cancel}>
    {old?<Caption>{[type==="EXPENSE"?"Khoản chi":"Khoản thu",old.archived?"Đã lưu trữ":isGroup?"Nhóm cấp 1":undefined].filter(Boolean).join(" · ")}</Caption>:
      <Segments items={types} value={type} onChange={v=>{if(v!==type){touch();T(v);P("")}}}/>}
    <Field label="Tên danh mục" value={name} maxLength={100} onChangeText={s=>{touch();N(s)}} placeholder="Ví dụ: Cà phê"/>
    {!isGroup&&<PickerField label="Nhóm cha" value={parent} choices={parents} onChange={id=>{touch();P(id)}}/>}
    {isGroup&&<Caption>Nhóm này có danh mục con nên luôn ở cấp đầu.</Caption>}
    {!!parent&&!hasKids(cats,parent)&&<Caption>Khi thêm mục con đầu tiên, các khoản mới sẽ chọn mục con. Giao dịch cũ ở nhóm vẫn được giữ.</Caption>}
    <Save action={a} label="Lưu danh mục" submit={()=>void a.run(save,()=>saved(parent))}/>
    {old&&<View style={{gap:3}}>{!!archBlocked&&<Caption>Lưu trữ hoặc di chuyển các mục con đang dùng trước khi lưu trữ nhóm.</Caption>}
      {!!restoreBlocked&&<Caption>Khôi phục nhóm cha trước khi khôi phục danh mục con.</Caption>}
      <Action label={old.archived?"Khôi phục danh mục":"Lưu trữ danh mục"} icon={old.archived?"restore":"archive"} disabled={a.busy||!!archBlocked||!!restoreBlocked}
        go={()=>{const act=()=>void a.run(()=>api.patch("/categories/"+old.id,{archived:!old.archived}),()=>saved(old.parentId||undefined));
          if(old.archived)act();else confirm("Lưu trữ "+old.name+"?","Danh mục sẽ ẩn khi ghi khoản mới. Giao dịch và báo cáo cũ vẫn được giữ.",act,"Lưu trữ")}}/>
    </View>}
  </Overlay>
}
function TagsSettings({api,back,changed,refreshKey}:CatalogProps){
  const r=useData(()=>api.get<Tag[]>("/tags"),[api,refreshKey]),[selected,S]=useState<Tag|"new"|null>(null);
  return <Screen title="Nhãn" back={back} refresh={r.reload} refreshing={r.loading&&!!r.data}>
    <Notice error={r.error} retry={r.reload}/>{!r.data&&r.loading&&<Pending/>}{r.data&&<><View>{r.data.map(t=><Line key={t.id} title={"#"+t.name} icon="tag" go={()=>S(t)}/>)}
      {!r.data.length&&<Empty title="Chưa có nhãn" body="Dùng nhãn để tìm các khoản thuộc cùng một chuyến đi hoặc sự kiện."/>}</View>
      <Action label="Thêm nhãn" tone="primary" icon="plus" go={()=>S("new")}/></>}
    {selected&&<TagEditor api={api} tag={selected==="new"?undefined:selected} close={()=>S(null)} saved={()=>{S(null);r.reload();changed()}}/>}
  </Screen>
}
function TagEditor({api,tag,close,saved}:{api:ApiClient;tag?:Tag;close:()=>void;saved:()=>void}){
  const [name,N]=useState(""),a=useAction(),{touch,cancel}=useFormExit(close,a.busy);
  return <Overlay title={tag?"Chi tiết nhãn":"Thêm nhãn"} close={cancel}>{tag?<><Heading>{"#"+tag.name}</Heading>
    <Caption>Xóa nhãn sẽ gỡ nhãn khỏi các giao dịch đã gắn, không xóa giao dịch.</Caption><Notice error={a.error}/>
    <Action label="Xóa nhãn" tone="danger" icon="trash" disabled={a.busy} go={()=>confirm("Xóa nhãn #"+tag.name+"?","Nhãn sẽ được gỡ, các giao dịch vẫn còn.",()=>void a.run(()=>api.del("/tags/"+tag.id),saved))}/></>:
    <><Field label="Tên nhãn" value={name} maxLength={100} onChangeText={s=>{touch();N(s)}}/><Save label="Lưu nhãn" action={a} submit={()=>void a.run(async()=>{
      const n=name.trim().replace(/^#+/,"");if(!n)throw Error("Nhập tên nhãn.");await api.post("/tags",{name:n})},saved)}/></>}</Overlay>
}


function RecurringSettings({api,back,changed,refreshKey}:CatalogProps) {
  const r=useData(async()=>{const [rules,cats,wallets]=await Promise.all([api.get<Rule[]>("/recurring"),api.get<Cat[]>("/categories"),api.get<Wallet[]>("/wallets")]);return {rules,cats,wallets}},[api,refreshKey]);
  const [selected,S]=useState<Rule|"new"|null>(null),d=r.data;
  return <Screen title="Giao dịch định kỳ" back={back} refresh={r.reload} refreshing={!!d&&r.loading}>
    <Notice error={r.error} retry={r.reload}/>{!d&&r.loading&&<Pending/>}{d&&<><View>{d.rules.map(x=>{
      const entry=x.transaction;return <Line key={x.id} title={entry.note?.trim()||pathOf(d.cats,entry.categoryId)} icon="recurring"
        meta={(x.active?"Lần tới "+prettyDay(x.nextDate):"Đã tạm dừng")+" · "+frequencies[x.frequency]} amount={signedTx(entry)} go={()=>S(x)}/>
    })}{!d.rules.length&&<Empty title="Chưa có lịch định kỳ" body="Tạo lịch cho khoản thu hoặc chi lặp lại, chẳng hạn tiền nhà."/>}</View>
    <Action label="Thêm lịch định kỳ" tone="primary" icon="plus" go={()=>S("new")}/>
    {api.isDemo&&<Caption>Lịch mẫu không tự tạo giao dịch ngoài phiên dùng thử.</Caption>}
    {selected&&<RuleForm api={api} rule={selected==="new"?undefined:selected} cats={d.cats} wallets={d.wallets} close={()=>S(null)}
      saved={()=>{S(null);r.reload();changed()}}/>}</>}
  </Screen>
}
function RuleForm({api,rule,cats,wallets,close,saved}:{api:ApiClient;rule?:Rule;cats:Cat[];wallets:Wallet[];close:()=>void;saved:()=>void}){
  const prev=rule?.transaction,unknown=!!prev&&!["EXPENSE","INCOME"].includes(prev.type);
  const [type,T]=useState<NormalType>(prev?.type==="INCOME"?"INCOME":"EXPENSE");
  const [sum,V]=useState(prev?String(prev.amount):""),[note,N]=useState(prev?.note||"");
  const [cat,C]=useState(prev?.categoryId||""),[wallet,W]=useState(prev?.walletId||(wallets.filter(w=>!w.archived).length===1?wallets.find(w=>!w.archived)!.id:""));
  const [day,D]=useState(rule?.nextDate||iso()),[frequency,K]=useState<Frequency>(rule?.frequency||"MONTHLY");
  const a=useAction(),{touch,cancel}=useFormExit(close,a.busy);
  const availableCats=catChoices(cats,type,false),availableWallets=wallets.filter(w=>!w.archived);
  const submit=()=>void a.run(async()=>{
    const data:{nextDate:string;frequency:Frequency;transaction?:Entry;active?:boolean}={nextDate:cleanDate(day),frequency};
    const templateChanged=!prev||type!==prev.type||sum!==String(prev.amount)||note!==(prev.note||"")||cat!==(prev.categoryId||"")||wallet!==prev.walletId;
    if(!unknown&&templateChanged) {
      if(!availableWallets.some(w=>w.id===wallet))throw Error("Chọn ví đang hoạt động.");
      if(!availableCats.some(c=>c.id===cat))throw Error("Chọn một danh mục đang dùng. Nếu nhóm có mục con, hãy chọn mục con.");
      data.transaction={...prev,type,amount:amount(sum),walletId:wallet,toWalletId:null,categoryId:cat,date:day,note:note.trim(),tagIds:prev?.tagIds||[]};
    }
    if(rule)return api.patch("/recurring/"+rule.id,data);
    return api.post("/recurring",{...data,active:true});
  },saved);
  function toggleActive(){
    if(!rule)return;
    const go=()=>void a.run(()=>api.patch("/recurring/"+rule.id,{active:!rule.active}),saved);
    if(!rule.active&&rule.nextDate<=iso())confirm("Tiếp tục lịch định kỳ?","Lịch có kỳ đã đến hạn. Máy chủ có thể ghi giao dịch ngay sau khi tiếp tục.",go,"Tiếp tục");else go()
  }
  return <Overlay title={rule?"Lịch định kỳ":"Thêm lịch định kỳ"} close={cancel}>
    {!!rule&&<Caption>{rule.active?"Đang hoạt động":"Đã tạm dừng"}</Caption>}
    {unknown&&prev?<Line title={prev.note||typeLabels[prev.type]||"Giao dịch"} meta={typeLabels[prev.type]} amount={signedTx(prev)}/>:
      <><Segments items={types} value={type} onChange={v=>{if(type!==v){touch();T(v);C("")}}}/>
        <Field label="Số tiền (₫)" value={sum} keyboardType="number-pad" onChangeText={s=>{touch();V(s)}} placeholder="0"/>
        <Field label="Ghi chú" maxLength={2000} value={note} onChangeText={s=>{touch();N(s)}} placeholder="Ví dụ: Tiền nhà"/>
        <PickerField label="Danh mục" choices={availableCats} value={cat} onChange={s=>{touch();C(s)}} empty="Tạo danh mục phù hợp trong Cài đặt › Danh mục."/>
        <PickerField label="Ví" choices={availableWallets.map(w=>({id:w.id,title:w.name,icon:walletIcon(w.type)}))} value={wallet} onChange={s=>{touch();W(s)}} empty="Tạo ví đang dùng trước khi đặt lịch."/>
      </>}
    <CalendarField label="Ngày ghi tiếp theo" value={day} onChange={s=>{touch();D(s)}}/>
    <PickerField label="Tần suất" choices={Object.entries(frequencies).map(([id,title])=>({id,title,icon:"repeat"}))} value={frequency} onChange={s=>{touch();K(s as Frequency)}}/>
    {(!rule||rule.active)&&day<=iso()&&<Caption>Lịch đang hoạt động có thể ghi các kỳ đã đến hạn. Đổi ngày bắt đầu nếu chỉ muốn ghi từ tương lai.</Caption>}
    <Save action={a} label="Lưu lịch" submit={submit}/>
    {rule&&<View><Action label={rule.active?"Tạm dừng lịch":"Tiếp tục lịch"} icon="recurring" disabled={a.busy} go={toggleActive}/>
      <Action label="Xóa lịch" icon="trash" tone="danger" disabled={a.busy} go={()=>confirm("Xóa lịch định kỳ?","Không tạo thêm kỳ mới. Các giao dịch đã ghi vẫn còn.",()=>void a.run(()=>api.del("/recurring/"+rule.id),saved))}/></View>}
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
async function fileText(types:string[],limit:number){
  const res=await DocumentPicker.getDocumentAsync({type:types,copyToCacheDirectory:true});if(res.canceled)return null;
  const f=res.assets[0];
  try{
    const stat=await Files.getInfoAsync(f.uri);
    if(!stat.exists||stat.isDirectory||stat.size>limit||(f.size??0)>limit)throw Error("Tệp không hợp lệ hoặc vượt quá "+limit/1e6+" MB.");
    const raw=await Files.readAsStringAsync(f.uri);if(raw.length>limit)throw Error("Tệp quá lớn.");
    return {name:f.name,raw:raw.replace(/^\uFEFF/,"")};
  }finally{await Files.deleteAsync(f.uri,{idempotent:true})}
}
async function shareFile(content:string,ext:"csv"|"json"){
  if(!Files.cacheDirectory||!(await Sharing.isAvailableAsync())){
    if(ext==="csv"){await Share.share({message:content});return}
    throw Error("Thiết bị không hỗ trợ chia sẻ tệp.");
  }
  const uri=Files.cacheDirectory+"nummivio-"+Date.now()+"."+ext;
  try{
    await Files.writeAsStringAsync(uri,content);
    await Sharing.shareAsync(uri,{mimeType:ext==="csv"?"text/csv":"application/json",UTI:ext==="csv"?"public.comma-separated-values-text":"public.json",dialogTitle:ext==="csv"?"Xuất giao dịch":"Lưu bản sao tài chính"});
  }finally{await Files.deleteAsync(uri,{idempotent:true})}
}
type ImportLine={line:number;error?:string;skip?:boolean;data?:Entry&{clientRequestId:string}};
function readPreview(raw:string,cats:Cat[],wallets:Wallet[],tags:Tag[],known:Set<string>):ImportLine[]{
  const rows=csvRead(raw.replace(/^\uFEFF/,""));if(rows.shift()?.join(",")!==columns.join(","))throw Error("Tiêu đề cần là: "+columns.join(","));
  const seen=new Set<string>(),checkWallet=(id:string)=>wallets.some(w=>w.id===id&&!w.archived);
  return rows.map((row,index)=>{
    const line=index+2;
    try{
      if(row.length!==columns.length)throw Error("Sai số cột.");
      const [id,type,val,wid,to,cid,day,note,tids]=row;
      if(!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)||seen.has(id))throw Error("Mã UUID thiếu, sai hoặc trùng trong tệp.");
      seen.add(id);if(known.has(id))return {line,skip:true};
      if(!Object.keys(typeLabels).includes(type))throw Error("Loại giao dịch không hợp lệ.");
      if(!/^-?\d+$/.test(val))throw Error("Số tiền không hợp lệ.");
      const value=Number(val);amount(type==="ADJUSTMENT"?String(Math.abs(value)):val);
      cleanDate(day);if(!checkWallet(wid))throw Error("Ví không hoạt động.");
      if(type==="TRANSFER"?(wid===to||!checkWallet(to)):!!to)throw Error("Ví đích không hợp lệ.");
      if(type==="INCOME"||type==="EXPENSE"){
        if(!cats.some(c=>c.id===cid&&c.type===type&&!c.archived&&!hasKids(cats,c.id)))throw Error("Chọn danh mục thu/chi ở cấp cuối đang dùng.");
      }else if(cid)throw Error("Loại giao dịch này không dùng danh mục.");
      if(note.length>2000)throw Error("Ghi chú dài quá 2.000 ký tự.");
      const tagIds=tids?tids.split(";"):[];
      if(tagIds.length>50||new Set(tagIds).size!==tagIds.length||tagIds.some(id=>!tags.some(t=>t.id===id)))throw Error("Nhãn không hợp lệ.");
      return {line,data:{clientRequestId:id,type,amount:value,walletId:wid,toWalletId:to||undefined,categoryId:cid||undefined,date:day,note,tagIds}};
    }catch(e){return {line,error:e instanceof Error?e.message:String(e)}}
  });
}
function CsvSettings({api,back,changed}:CatalogProps){
  const [mode,M]=useState<"menu"|"import">("menu"),[raw,R]=useState(""),[preview,P]=useState<ImportLine[]>([]),[msg,I]=useState("");
  const [limit,L]=useState(20);const a=useAction();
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
      catch(e){failed.push({...x,error:e instanceof Error?e.message:String(e)})}
    }
    P(failed);I("Đã nhập "+inserted+" dòng; bỏ qua "+skipped+" dòng đã có."+(failed.length?" "+failed.length+" dòng chưa nhập.":""));if(inserted)changed();
  });
  useBack(mode==="import",()=>{if(!a.busy)M("menu")});
  const canAdd=preview.filter(x=>!x.skip&&x.data&&!x.error).length;
  if(mode==="menu")return <Screen title="Giao dịch CSV" back={back}><Caption>Tệp chứa số tiền và ghi chú. Chỉ gửi đến nơi bạn tin cậy.</Caption>
    <View><Line title="Xuất giao dịch" meta="Chia sẻ tệp CSV từ sổ hiện tại" icon="upload" go={a.busy?undefined:exportCsv}/>
      <Line title="Nhập giao dịch" meta="Xem từng dòng trước khi nhập" icon="download" go={()=>{a.clear();M("import")}}/></View>
    {a.busy&&<Pending/>}<Notice error={a.error}/></Screen>;
  return <Screen title="Nhập giao dịch CSV" back={()=>{if(!a.busy)M("menu")}}>
    <Caption>Dùng tệp xuất từ sổ này hoặc cùng cấu trúc cột. Ví, danh mục và nhãn phải thuộc tài khoản này.</Caption>
    <Action label="Chọn tệp CSV" icon="download" disabled={a.busy} go={()=>void a.run(async()=>{const f=await fileText(["text/csv","text/plain","application/csv","application/vnd.ms-excel"],2e6);if(f)clear(f.raw)})}/>
    <Field label="Hoặc dán nội dung CSV" multiline editable={!a.busy} maxLength={2000000} value={raw} onChangeText={clear} autoCapitalize="none" autoCorrect={false} style={{maxHeight:160}}/>
    <Notice error={a.error}/>{!!msg&&<Caption>{msg}</Caption>}
    {!preview.length||preview.some(x=>x.error)?<Action label="Kiểm tra trước khi nhập" tone="primary" go={inspect} disabled={a.busy}/>:null}
    {!!preview.length&&<View><Heading>Xem trước</Heading><Caption>{preview.length+" dòng · "+canAdd+" có dữ liệu để nhập"}</Caption>
      {preview.slice(0,limit).map(x=><Line key={x.line} title={"Dòng "+x.line} meta={x.error||(x.skip?"Đã có · sẽ bỏ qua":x.data?(x.data.note||typeLabels[x.data.type])+" · "+prettyDay(x.data.date):"")} amount={x.data?signedTx(x.data):undefined} danger={!!x.error}/>)}
      {limit<preview.length&&<Action label="Xem thêm dòng" go={()=>L(x=>x+30)}/>}
    </View>}
    {!!preview.length&&!preview.some(x=>x.error)&&canAdd>0&&<Action label={"Nhập "+canAdd+" giao dịch"} tone="primary" disabled={a.busy}
      go={()=>Alert.alert("Nhập "+canAdd+" giao dịch?","Các dòng đã có sẽ được bỏ qua.",[{text:"Hủy",style:"cancel"},{text:"Nhập giao dịch",onPress:apply}])}/>}
    {!!preview.length&&!canAdd&&!preview.some(x=>x.error)&&<Caption>Không có giao dịch mới để nhập.</Caption>}
    {a.busy&&<Pending/>}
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
function BackupSettings({api,back,changed}:CatalogProps){
  const [chosen,C]=useState<{name:string;data:Backup}|null>(null),[info,I]=useState(""),a=useAction();
  const pick=()=>void a.run(async()=>{
    C(null);I("");const f=await fileText(["application/json","text/plain","application/octet-stream"],10e6);if(!f)return;
    let obj:unknown;try{obj=JSON.parse(f.raw)}catch{throw Error("Tệp không phải JSON hợp lệ.")}
    C({name:f.name,data:validateBackup(obj)});
  });
  const exportBackup=()=>void a.run(async()=>{I("");await shareFile(JSON.stringify(validateBackup(await api.get("/backup"))),"json")});
  return <Screen title="Sao lưu & khôi phục" back={back}>
    <Caption>Bản sao JSON gồm toàn bộ sổ, không chứa mật khẩu. Cất tệp ở nơi riêng tư.</Caption>
    {!chosen?<View><Line title="Xuất bản sao JSON" meta="Lưu một bản của dữ liệu hiện tại" icon="backup" go={a.busy?undefined:exportBackup}/>
      <Line title="Khôi phục từ tệp" meta="Chọn tệp để kiểm tra trước" icon="restore" go={a.busy?undefined:pick}/></View>:
      <><View style={{gap:6}}><Label>Bản sao đã chọn</Label><Heading>{chosen.name}</Heading>
        <Caption>{chosen.data.wallets.length+" ví · "+chosen.data.transactions.length+" giao dịch · "+chosen.data.budgets.length+" ngân sách · "+chosen.data.goals.length+" mục tiêu"}</Caption></View>
      <Caption>Khôi phục sẽ thay thế, không gộp, toàn bộ dữ liệu đang có. Xuất bản sao hiện tại trước nếu cần.</Caption>
      <Action label="Xuất bản sao hiện tại" go={exportBackup} disabled={a.busy} icon="backup"/>
      <Action label="Thay thế dữ liệu hiện tại" tone="danger" icon="restore" disabled={a.busy} go={()=>confirm("Khôi phục toàn bộ sổ?",
        "Tất cả ví, giao dịch, danh mục, nhãn, ngân sách, mục tiêu và lịch định kỳ sẽ bị thay thế. Không thể hoàn tác nếu không có bản sao trước.",
        ()=>void a.run(()=>api.post("/backup/restore",chosen.data),()=>{C(null);I("Đã khôi phục bản sao tài chính.");changed()}),"Thay thế dữ liệu")}/>
      <Action label="Bỏ bản sao đã chọn" disabled={a.busy} go={()=>{C(null);I("");a.clear()}}/></>}
    {a.busy&&<Pending/>}<Notice error={a.error}/>{!!info&&<Caption>{info}</Caption>}
  </Screen>
}

