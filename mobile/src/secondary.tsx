import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator, BackHandler, KeyboardAvoidingView, Platform,
  Pressable, RefreshControl, ScrollView,  TextInput, View, useWindowDimensions,
} from "react-native";
import {AppText as Text,AppInput} from "./Typography";
import { BrandMark, Icon, Illustration, type IconName, type IllustrationName } from "./brand";
import { useTheme } from "./theme";
import { MonthChooser } from "./Calendar";
import { Confirm, Sheet, Segment } from "./LedgerUI";

export const money = (n: number) => Number(n).toLocaleString("vi-VN") + " ₫";
export const iso = (d = new Date()) => [d.getFullYear(), String(d.getMonth()+1).padStart(2,"0"), String(d.getDate()).padStart(2,"0")].join("-");
export const prettyDay = (s: string) => s.split("T")[0].split("-").reverse().join("/");
export const prettyMonth = (s: string) => "Tháng " + Number(s.slice(5,7)) + ", " + s.slice(0,4);
export const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/đ/g,"d").trim();
export const fmtSigned = (n: number) => (n > 0 ? "+" : n < 0 ? "−" : "") + money(Math.abs(n));
export function amount(s: string) {
  if (!/^\d+$/.test(s.trim())) throw Error("Nhập số tiền bằng đồng, không có phần lẻ.");
  const n = Number(s);
  if (!Number.isSafeInteger(n) || n <= 0 || n > 9e15) throw Error("Số tiền phải lớn hơn 0 và nằm trong giới hạn.");
  return n;
}
export function cleanDate(s: string) {
  const d = new Date(s + "T12:00:00");
  if (!/^\d{4}-\d\d-\d\d$/.test(s) || !Number.isFinite(+d) || iso(d)!==s) throw Error("Chọn một ngày hợp lệ.");
  return s;
}
type DialogRequest={title:string;detail:string;action:()=>void;confirm:string;danger:boolean;cancelLabel:string};
/** App-owned confirmation. No platform Alert dialog; callers mount node in their
 * current screen/sheet so cancel and hardware Back preserve the current draft. */
export function useConfirmDialog(){
  const [pending,P]=useState<DialogRequest|null>(null),latest=useRef<DialogRequest|null>(null);
  const ask=(title:string,detail:string,action:()=>void,confirm="Xóa",danger=true,cancelLabel="Hủy")=>{
    if(latest.current)return;
    const next={title,detail,action,confirm,danger,cancelLabel};latest.current=next;P(next);
  };
  const cancel=()=>{latest.current=null;P(null)};
  const accept=()=>{const current=latest.current;if(!current)return;cancel();current.action()};
  const dialog=pending?<Confirm title={pending.title} detail={pending.detail} confirm={pending.confirm}
    danger={pending.danger} cancelLabel={pending.cancelLabel} cancel={cancel} action={accept}/>:null;
  return {ask,dialog};
}

export function errorMessage(e:unknown) {
  const text=e instanceof Error?e.message:String(e);
  if(/network request failed|failed to fetch|networkerror|timed?\s*out|timeout|load failed|econnreset/i.test(text))
    return "Không kết nối được. Kiểm tra mạng rồi thử lại.";
  if(/update or pause the recurring rule first/i.test(text))return "Tạm dừng hoặc đổi danh mục của lịch định kỳ đang dùng trước.";
  if(/active child categories first/i.test(text))return "Lưu trữ hoặc chuyển các danh mục con đang dùng trước.";
  if(/active root category/i.test(text))return "Chọn nhóm cha đang dùng và cùng loại thu/chi.";
  if(/active leaf category/i.test(text))return "Chọn danh mục con đang dùng.";
  if(/category type cannot change/i.test(text))return "Không đổi được loại thu/chi. Tạo danh mục mới nếu cần.";
  if(/invalid category hierarchy/i.test(text))return "Danh mục chỉ có hai cấp. Kiểm tra lại nhóm cha.";
  if(/invalid wallet|invalid tags|invalid transaction/i.test(text))return "Kiểm tra loại giao dịch, số tiền, ví và danh mục.";
  if(/invalid backup/i.test(text))return "Bản sao không hợp lệ. Kiểm tra tệp khác rồi thử lại.";
  if(/(?:record |category )?not found|\(404\)/i.test(text))return "Mục này không còn tồn tại. Quay lại và tải lại danh sách.";
  if(/\(409\)|duplicate|conflict/i.test(text))return "Dữ liệu bị trùng hoặc đang được sử dụng. Kiểm tra lại trước khi thử.";
  if(/\(40[03]\)|bad request|invalid request/i.test(text))return "Không lưu được. Kiểm tra lại các thông tin đã nhập.";
  if(/\(5\d\d\)|internal server error/i.test(text))return "Máy chủ chưa xử lý được. Thử lại sau.";
  return text || "Chưa thực hiện được. Thử lại.";
}

export function useBack(enabled: boolean, go: () => void) {
  const latest=useRef(go); latest.current=go;
  useEffect(()=>{
    if(!enabled)return;
    const s=BackHandler.addEventListener("hardwareBackPress",()=>{latest.current();return true});
    return ()=>s.remove();
  },[enabled]);
}

/** A late response (e.g. previous reporting month) must never replace a newer scope. */
export function useData<T>(fetcher:()=>Promise<T>, deps: React.DependencyList, keepScope?:string) {
  const request=useCallback(fetcher,deps),source=deps[0];
  const [seq,update]=useState(0),settled=useRef(false),succeeded=useRef(false);
  const reload=useCallback(()=>update(x=>x+1),[]);
  type State={key:()=>Promise<T>;scope?:string;source:unknown;data?:T;error:string;loading:boolean};
  const [state,setState]=useState<State|null>(null);
  const keep=(s:State|null)=>!!s&&(s.key===request||(keepScope!==undefined&&s.scope===keepScope&&s.source===source));
  useEffect(()=>{
    let alive=true;
    const meta={key:request,scope:keepScope,source};
    setState(s=>({...meta,data:keep(s)?s?.data:undefined,error:"",loading:true}));
    Promise.resolve().then(request).then(
      data=>{if(alive){settled.current=true;succeeded.current=true;setState({...meta,data,error:"",loading:false})}},
      (e:unknown)=>{if(alive){settled.current=true;setState({...meta,error:errorMessage(e),loading:false})}},
    );
    return ()=>{alive=false};
  },[request,seq,keepScope,source]);
  return {data:keep(state)?state?.data:undefined,error:state?.key===request?state.error:"",
    loading:state?.key!==request || state.loading,reload,firstLoad:!settled.current,firstError:!succeeded.current&&state?.key===request&&!!state.error};
}

export function useAction() {
  const lock=useRef(false), alive=useRef(true); const [busy,B]=useState(false),[error,E]=useState("");
  useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[]);
  const run=async(op:()=>Promise<unknown>,after?:()=>void) => {
    if(lock.current)return;
    lock.current=true; B(true); E("");
    try {await op(); if(alive.current)after?.();}
    catch(e){if(alive.current)E(errorMessage(e))}
    finally{lock.current=false;if(alive.current)B(false)}
  };
  return {busy,error,run,clear:()=>E("")};
}

export function Heading({children}:{children:React.ReactNode}) {
  const c=useTheme(); return <Text accessibilityRole="header" style={{fontSize:16,letterSpacing:-.2,fontWeight:"600",color:c.ink}}>{children}</Text>;
}
export function Caption({children}:{children:React.ReactNode}){
  const c=useTheme();return <Text style={{fontSize:13,color:c.muted}}>{children}</Text>;
}
export function Label({children}:{children:React.ReactNode}){
  const c=useTheme();return <Text style={{fontSize:13,fontWeight:"400",color:c.muted}}>{children}</Text>;
}
export function Big({children,danger=false}:{children:React.ReactNode;danger?:boolean}){
  const c=useTheme();return <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.65} style={{color:danger?c.danger:c.ink,fontSize:36,letterSpacing:-1,fontWeight:"500",fontVariant:["tabular-nums"]}}>{children}</Text>;
}
export function Action({label,go,icon,tone="plain",disabled=false,busy=false}:{label:string;go:()=>void;icon?:IconName;tone?:"plain"|"primary"|"danger";disabled?:boolean;busy?:boolean}){
  const c=useTheme(), fg=tone==="primary"?c.bg:tone==="danger"?c.danger:c.ink;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled:disabled||busy,busy}} disabled={disabled||busy} onPress={go}
    style={({pressed})=>({flexDirection:"row",alignItems:"center",justifyContent:tone==="primary"?"center":"flex-start",gap:8,minHeight:48,paddingVertical:8,paddingHorizontal:tone==="primary"?16:2,borderRadius:tone==="primary"?12:0,backgroundColor:tone==="primary"?c.ink:"transparent",opacity:busy?1:disabled?.48:pressed?.66:1})}>
    {(icon||busy)&&<View style={{width:19,height:19,justifyContent:"center",alignItems:"center"}}>{busy?<ActivityIndicator color={fg} size="small"/>:icon&&<Icon name={icon} size={19} color={fg}/>}</View>}<Text style={{color:fg,fontWeight:"600",fontSize:16,flexShrink:1,textAlign:tone==="primary"?"center":"left"}}>{label}</Text>
  </Pressable>;
}
export function IconAction({label,icon,go}:{label:string;icon:IconName;go:()=>void}){
  const c=useTheme();return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={go}
    style={({pressed})=>({minWidth:48,minHeight:48,alignItems:"center",justifyContent:"center",backgroundColor:pressed?c.surface:"transparent",borderRadius:10})}><Icon name={icon} size={21}/></Pressable>;
}
export function Line({title,meta,amount:sum,icon,go,mark,selected,danger=false,inset=0,last=false}:{title:string;meta?:string;amount?:string;icon?:IconName;go?:()=>void;mark?:IconName|null;selected?:boolean;danger?:boolean;inset?:number;last?:boolean}){
  const c=useTheme(), marker=mark===undefined?(go?"next":null):mark, large=useWindowDimensions().fontScale>1.24;
  const guts=<>{icon&&<Icon name={icon} size={21} color={danger?c.danger:c.ink}/>}<View style={{flex:1,gap:3}}>
    <Text style={{fontSize:16,fontWeight:"400",color:danger?c.danger:c.ink}}>{title}</Text>
    {!!meta&&<Text style={{fontSize:13,color:c.muted}}>{meta}</Text>}
    {large&&sum!==undefined&&<Text style={{fontVariant:["tabular-nums"],fontWeight:"500",fontSize:16,color:c.ink}}>{sum}</Text>}</View>
    {!large&&sum!==undefined&&<Text style={{maxWidth:"49%",textAlign:"right",fontVariant:["tabular-nums"],fontWeight:"500",fontSize:16,color:c.ink}}>{sum}</Text>}
    {marker&&<Icon name={marker} size={16} color={c.muted}/>}</>;
  const style={flexDirection:"row" as const,alignItems:"center" as const,gap:11,minHeight:52,paddingVertical:11,paddingHorizontal:selected?9:0,marginLeft:inset,borderBottomWidth:last?0:.5,borderBottomColor:c.palette.soft,backgroundColor:selected?c.highlight:"transparent",borderRadius:selected?8:0};
  if(!go)return <View style={style}>{guts}</View>;
  return <Pressable accessibilityRole="button" accessibilityLabel={[title,meta,sum].filter(Boolean).join(", ")} accessibilityState={selected===undefined?undefined:{selected}} onPress={go} style={({pressed})=>[style,{opacity:pressed?.65:1}]}>{guts}</Pressable>;
}
export function Segments<T extends string>({items,value,onChange,editorial=false}:{items:readonly (readonly [T,string])[];value:T;onChange:(v:T)=>void;editorial?:boolean}){
  const c=useTheme();if(editorial)return <Segment editorial options={items} value={value} onChange={v=>onChange(v as T)}/>;return <View accessibilityRole="tablist" style={{flexDirection:"row",backgroundColor:c.surface,borderRadius:10,padding:2}}>
    {items.map(([key,label])=><Pressable key={key} onPress={()=>onChange(key)} accessibilityRole="tab" accessibilityState={{selected:key===value}} accessibilityLabel={label} style={{flex:1,minHeight:48,paddingVertical:6,paddingHorizontal:4,alignItems:"center",justifyContent:"center",borderRadius:8,backgroundColor:key===value?c.highlight:"transparent"}}>
      <Text style={{color:key===value?c.ink:c.muted,fontSize:15,textAlign:"center",fontWeight:key===value?"600":"400"}}>{label}</Text>
    </Pressable>)}</View>;
}
/** Original Clarity 02 scenes; use only when the state actually calls for one. */
export function Scene({name,width=160}:{name:IllustrationName;width?:number}){
  const screen=useWindowDimensions(),size=Math.min(width,Math.max(118,screen.width/(screen.fontScale>1.3?2.7:2.1)));
  return <View style={{alignSelf:"center"}}><Illustration name={name} width={size}/></View>;
}
export function Notice({error,retry,art=false}:{error?:string;retry?:()=>void;art?:boolean}){
  const c=useTheme();if(!error)return null;return <View style={{gap:6}}>
    {art&&<Scene name="error" width={144}/>}
    <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={{color:c.danger,fontSize:15,lineHeight:21,textAlign:art?"center":"left"}}>{error}</Text>
    {retry&&<Action label="Thử lại" go={retry} icon="refresh"/>}
  </View>;
}
export function Pending({art=false}:{art?:boolean}={}){
  const c=useTheme();return <View accessible accessibilityRole="progressbar" accessibilityLabel="Đang tải" style={{paddingVertical:24,alignItems:"center",gap:4}}>
    {art&&<Scene name="loading" width={144}/>}<ActivityIndicator color={c.ink}/></View>;
}
export function Empty({title,body,art}:{title:string;body?:string;art?:IllustrationName}){
  const c=useTheme();
  return <View style={{gap:12,paddingVertical:art?40:14,alignItems:art?"center":"stretch"}}>
    {art&&<Scene name={art} width={208}/>}
    <Text style={{fontSize:17,color:c.ink,fontWeight:"500",textAlign:art?"center":"left"}}>{title}</Text>
    {!!body&&<Text style={{fontSize:13,color:c.muted,textAlign:art?"center":"left"}}>{body}</Text>}
  </View>
}
export function Progress({value,max,label,danger=false}:{value:number;max:number;label:string;danger?:boolean}){
  const c=useTheme(),pct=max>0?Math.max(0,Math.min(100,100*value/max)):0;
  return <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{min:0,max:100,now:Math.round(pct)}} style={{height:5,borderRadius:3,overflow:"hidden",backgroundColor:c.border}}><View style={{height:"100%",width:`${pct}%`,backgroundColor:danger?c.danger:c.ink,borderRadius:3}}/></View>
}
export function Screen({title,back,backLabel="Quay lại",end,footer,children,refresh,refreshing=false,working,editorial=false}:{title:string;editorial?:boolean;back?:()=>void;backLabel?:string;end?:React.ReactNode;footer?:React.ReactNode;children:React.ReactNode;refresh?:()=>void;refreshing?:boolean;working?:boolean}){
  const c=useTheme();
  return <KeyboardAvoidingView behavior={Platform.OS==="ios"?"padding":undefined} style={{flex:1,backgroundColor:c.bg}}>
    <View style={{paddingHorizontal:back?10:20,paddingRight:16,paddingTop:5,paddingBottom:3,flexDirection:"row",alignItems:"center",gap:4,minHeight:57}}>
      {back&&<IconAction label={backLabel} icon={backLabel==="Đóng"?"close":"back"} go={back}/>}
      {editorial&&!back&&<BrandMark size={21}/>}
      <Text accessibilityRole="header" style={{fontSize:back?23:editorial?22:24,color:c.ink,fontWeight:"600",letterSpacing:-.6,flex:1}}>{title}</Text>
      {working!==undefined&&<View accessible={working} accessibilityRole="progressbar" accessibilityLabel="Đang xử lý" style={{width:26,opacity:working?1:0}}><ActivityIndicator animating={working} color={c.ink}/></View>}
      {end}
    </View>
    <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
      refreshControl={refresh?<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.ink}/>:undefined}
      contentContainerStyle={{paddingHorizontal:20,paddingTop:8,paddingBottom:22,gap:12}}>{children}</ScrollView>
    {!!footer&&<View style={{paddingHorizontal:20,paddingVertical:10,backgroundColor:c.bg,borderTopWidth:.5,borderTopColor:c.palette.soft}}>{footer}</View>}
  </KeyboardAvoidingView>;
}
export function Overlay({title,close,children,busy=false,pageKey,dialog,footer}:{title:string;close:()=>void;children:React.ReactNode;busy?:boolean;pageKey?:string;dialog?:React.ReactNode;footer?:React.ReactNode}){
  return <Sheet title={title} onClose={close} footer={footer}>
    <View key={pageKey} pointerEvents={busy?"none":"auto"} style={{gap:12}}>{children}</View>
    {dialog}
  </Sheet>;
}
export type Option = {id:string;title:string;meta?:string;icon?:IconName};
export function PickerField({label,choices,value,onChange,displayValue,empty="Chưa có lựa chọn phù hợp."}:{label:string;choices:Option[];value:string;onChange:(id:string)=>void;empty?:string;displayValue?:string}){
  const c=useTheme(), [open,O]=useState(false),[query,Q]=useState(""), current=choices.find(r=>r.id===value);
  const found=choices.filter(r=>norm(r.title+" "+(r.meta||"")).includes(norm(query)));
  return <><View style={{gap:0}}><Label>{label}</Label><Line title={current?.title||displayValue||"Chọn "+label.toLowerCase()} meta={current?.meta} icon={current?.icon} go={()=>{Q("");O(true)}}/></View>
    {open&&<Overlay title={"Chọn "+label.toLowerCase()} close={()=>O(false)}>
      {choices.length>7&&<AppInput accessibilityLabel={"Tìm "+label.toLowerCase()} placeholder="Tìm theo tên" value={query} onChangeText={Q} placeholderTextColor={c.muted} style={{backgroundColor:c.surface,borderRadius:8,paddingHorizontal:12,minHeight:48,fontSize:16,color:c.ink}}/>}
      <View>{found.map(r=><Line key={r.id} title={r.title} meta={r.meta} icon={r.icon} selected={value===r.id} mark={value===r.id?"check":null} go={()=>{onChange(r.id);O(false)}}/>)}
      {!found.length&&<Empty title={query?"Không tìm thấy kết quả":empty}/>}</View>
    </Overlay>}</>;
}
export type Scope = {kind:"month"|"year";month:string};
export function PeriodChoice({scope,onChange,onOpenChange,monthsOnly=false,compact=false}:{scope:Scope;compact?:boolean;onChange:(s:Scope)=>void;onOpenChange?:(open:boolean)=>void;monthsOnly?:boolean}){
  const c=useTheme(), [open,O]=useState(false),[kind,K]=useState<Scope["kind"]>(scope.kind),[year,Y]=useState(Number(scope.month.slice(0,4)));
  const now=iso().slice(0,7), text=scope.kind==="month"?prettyMonth(scope.month):"Năm "+scope.month.slice(0,4);
  const setOpen=(value:boolean)=>{O(value);onOpenChange?.(value)};
  useEffect(()=>()=>onOpenChange?.(false),[onOpenChange]);
  function select(k:Scope["kind"],s:string){onChange({kind:k,month:s});setOpen(false)}
  return <><Pressable accessibilityRole="button" accessibilityLabel={"Chọn kỳ: "+text} onPress={()=>{Y(Number(scope.month.slice(0,4)));K(scope.kind);setOpen(true)}}
    style={({pressed})=>({flexDirection:"row",alignItems:"center",gap:7,minHeight:48,alignSelf:"flex-start",opacity:pressed?.65:1})}>
    <View style={{borderWidth:1,borderColor:c.border,borderRadius:24,paddingHorizontal:10,paddingVertical:7,flexDirection:"row",alignItems:"center",gap:6}}><Text style={{color:c.ink,fontSize:13,fontWeight:"500",flexShrink:1}}>{compact&&scope.kind==="month"&&scope.month.slice(0,4)===now.slice(0,4)?"Tháng "+Number(scope.month.slice(5,7)):text}</Text><Icon name="chevron-down" size={14}/></View></Pressable>
    {open&&<Overlay title={monthsOnly?"Chọn tháng":"Chọn kỳ báo cáo"} close={()=>setOpen(false)}>
      {!monthsOnly&&<Segments items={([["month","Theo tháng"],["year","Theo năm"]] as const)} value={kind} onChange={K}/>}
      {kind==="month"?<MonthChooser month={scope.month} onSelect={s=>select("month",s)}/>:<>
        <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}>
          <IconAction label="Năm trước" icon="back" go={()=>Y(v=>Math.max(1000,v-1))}/><Heading>{year}</Heading>
          <IconAction label="Năm sau" icon="next" go={()=>Y(v=>Math.min(9999,v+1))}/>
        </View>
        <Action label={"Xem năm "+year} tone="primary" go={()=>select("year",year+scope.month.slice(4))}/>
        <Action label="Về năm nay" icon="calendar" go={()=>select("year",now)}/>
      </>}
    </Overlay>}</>;
}
