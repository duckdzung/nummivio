import {errorMessage} from "./errors";
import {SelectField,type SelectOption} from "./Selection";
import {useIsPresent} from "./motion";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {ActivityIndicator,KeyboardAvoidingView,Platform,RefreshControl,ScrollView,TextInput,View,useWindowDimensions} from "react-native";
import {Pressable} from "./Pressable";
import {BackHandler} from "./back";
import {AppText as Text,AppInput} from "./Typography";
import { Icon, Illustration, type IconName, type IllustrationName } from "./brand";
import {useTheme,font,space,radius} from "./theme";
import {useGutter} from "./layout";
import { MonthChooser } from "./Calendar";
import { Confirm, Sheet, BottomSheet, Segment, IconButton } from "./LedgerUI";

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

export {errorMessage};

export function useBack(enabled: boolean, go: () => void) {
  const present=useIsPresent(),latest=useRef(go); latest.current=go;
  useEffect(()=>{
    if(!enabled||!present)return;
    const s=BackHandler.addEventListener("hardwareBackPress",()=>{latest.current();return true});
    return ()=>s.remove();
  },[enabled,present]);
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
  const c=useTheme(); return <Text accessibilityRole="header" style={{fontSize:font.body,letterSpacing:-.2,fontWeight:"600",color:c.ink}}>{children}</Text>;
}
export function Caption({children}:{children:React.ReactNode}){
  const c=useTheme();return <Text style={{fontSize:font.small,color:c.muted}}>{children}</Text>;
}
export function Label({children}:{children:React.ReactNode}){
  const c=useTheme();return <Text style={{fontSize:font.small,fontWeight:"400",color:c.muted}}>{children}</Text>;
}
export function Big({children,danger=false}:{children:React.ReactNode;danger?:boolean}){
  const c=useTheme();return <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.65} style={{color:danger?c.danger:c.ink,fontSize:font.total,letterSpacing:-1,fontWeight:"500",fontVariant:["tabular-nums"]}}>{children}</Text>;
}
export function Action({label,go,icon,tone="plain",disabled=false,busy=false}:{label:string;go:()=>void;icon?:IconName;tone?:"plain"|"primary"|"danger";disabled?:boolean;busy?:boolean}){
  const c=useTheme(), fg=tone==="primary"?c.bg:tone==="danger"?c.danger:c.ink;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled:disabled||busy,busy}} disabled={disabled||busy} onPress={go}
    style={({pressed})=>({flexDirection:"row",alignItems:"center",justifyContent:tone==="primary"?"center":"flex-start",gap:space.sm,minHeight:48,paddingVertical:8,paddingHorizontal:tone==="primary"?16:2,borderRadius:tone==="primary"?12:0,backgroundColor:tone==="primary"?c.action:"transparent",opacity:busy?1:disabled?.46:pressed?.66:1})}>
    {(icon||busy)&&<View style={{width:19,height:19,justifyContent:"center",alignItems:"center"}}>{busy?<ActivityIndicator color={fg} size="small"/>:icon&&<Icon name={icon} size={19} color={fg}/>}</View>}<Text style={{color:fg,fontWeight:"600",fontSize:tone==="primary"?14:16,flexShrink:1,textAlign:tone==="primary"?"center":"left"}}>{label}</Text>
  </Pressable>;
}
export function Line({title,meta,amount:sum,icon,go,mark,selected,danger=false,inset=0,last=false}:{title:string;meta?:string;amount?:string;icon?:IconName;go?:()=>void;mark?:IconName|null;selected?:boolean;danger?:boolean;inset?:number;last?:boolean}){
  const c=useTheme(), marker=mark===undefined?(go?"next":null):mark, large=useWindowDimensions().fontScale>1.24;
  const guts=<>{icon&&<Icon name={icon} size={21} color={danger?c.danger:c.ink}/>}<View style={{flex:1,gap:space.xs}}>
    <Text style={{fontSize:font.body,fontWeight:"400",color:danger?c.danger:c.ink}}>{title}</Text>
    {!!meta&&<Text style={{fontSize:font.small,color:c.muted}}>{meta}</Text>}
    {large&&sum!==undefined&&<Text style={{fontVariant:["tabular-nums"],fontWeight:"500",fontSize:font.body,color:c.ink}}>{sum}</Text>}</View>
    {!large&&sum!==undefined&&<Text style={{maxWidth:"49%",textAlign:"right",fontVariant:["tabular-nums"],fontWeight:"500",fontSize:font.body,color:c.ink}}>{sum}</Text>}
    {marker&&<Icon name={marker} size={16} color={c.muted}/>}</>;
  const style={flexDirection:"row" as const,alignItems:"center" as const,gap:space.md,minHeight:52,paddingVertical:11,paddingHorizontal:selected!==undefined?12:0,marginLeft:inset,borderBottomWidth:last?0:.5,borderBottomColor:c.palette.soft,backgroundColor:selected?c.highlight:"transparent",borderRadius:selected!==undefined?10:0};
  if(!go)return <View style={style}>{guts}</View>;
  return <Pressable accessibilityRole="button" accessibilityLabel={[title,meta,sum].filter(Boolean).join(", ")} accessibilityState={selected===undefined?undefined:{selected}} onPress={go} style={({pressed})=>[style,{opacity:pressed?.65:1}]}>{guts}</Pressable>;
}
export function Scene({name,width=160}:{name:IllustrationName;width?:number}){
  const screen=useWindowDimensions(),size=Math.min(width,Math.max(118,screen.width/(screen.fontScale>1.3?2.7:2.1)));
  return <View style={{alignSelf:"center"}}><Illustration name={name} width={size}/></View>;
}
export function Notice({error,retry,art=false}:{error?:string;retry?:()=>void;art?:boolean}){
  const c=useTheme();if(!error)return null;return <View style={{gap:space.sm}}>
    {art&&<Scene name="error" width={144}/>}
    <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={{color:c.danger,fontSize:font.body,lineHeight:21,textAlign:art?"center":"left"}}>{error}</Text>
    {retry&&<Action label="Thử lại" go={retry} icon="refresh"/>}
  </View>;
}
export function Pending({art=false}:{art?:boolean}={}){
  const c=useTheme();return <View accessible accessibilityRole="progressbar" accessibilityLabel="Đang tải" style={{paddingVertical:24,alignItems:"center",gap:space.xs}}>
    {art&&<Scene name="loading" width={144}/>}<ActivityIndicator color={c.ink}/></View>;
}
export function Empty({title,body,art}:{title:string;body?:string;art?:IllustrationName}){
  const c=useTheme();
  return <View style={{gap:space.md,paddingVertical:art?40:14,alignItems:art?"center":"stretch"}}>
    {art&&<Scene name={art} width={208}/>}
    <Text style={{fontSize:font.section,color:c.ink,fontWeight:"500",textAlign:art?"center":"left"}}>{title}</Text>
    {!!body&&<Text style={{fontSize:font.small,color:c.muted,textAlign:art?"center":"left"}}>{body}</Text>}
  </View>
}
export function Progress({value,max,label,danger=false,warning=false,success=false}:{value:number;max:number;label:string;danger?:boolean;warning?:boolean;success?:boolean}){
  const c=useTheme(),pct=max>0?Math.max(0,Math.min(100,100*value/max)):0;
  const color=danger?c.danger:warning?c.warning:success?c.income:c.action;
  return <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{min:0,max:100,now:Math.round(pct)}} style={{height:5,borderRadius:radius.full,overflow:"hidden",backgroundColor:c.border}}><View style={{height:"100%",width:`${pct}%`,backgroundColor:color,borderRadius:radius.full}}/></View>
}
export function Screen({title,back,backLabel="Quay lại",end,footer,children,refresh,refreshing=false,working,controls}:{title:string;controls?:React.ReactNode;back?:()=>void;backLabel?:string;end?:React.ReactNode;footer?:React.ReactNode;children:React.ReactNode;refresh?:()=>void;refreshing?:boolean;working?:boolean}){
  const c=useTheme(),gutter=useGutter();
  return <KeyboardAvoidingView behavior={Platform.OS==="ios"?"padding":undefined} style={{flex:1,backgroundColor:c.bg}}>
    {<View style={{paddingLeft:back?gutter-10:gutter,paddingRight:gutter-4,paddingTop:5,paddingBottom:3,flexDirection:"row",alignItems:"center",gap:space.xs,minHeight:57}}>
      {back&&<IconButton label={backLabel} name={backLabel==="Đóng"?"close":"back"} onPress={back}/>}
      <Text accessibilityRole="header" style={{fontSize:font.title,color:c.ink,fontWeight:"600",letterSpacing:-.6,flex:1}}>{title}</Text>
      {working!==undefined&&<View accessible={working} accessibilityRole="progressbar" accessibilityLabel="Đang xử lý" style={{width:26,opacity:working?1:0}}><ActivityIndicator animating={working} color={c.ink}/></View>}
      {end}
    </View>}{controls&&<View style={{paddingHorizontal:gutter-4,paddingBottom:4,backgroundColor:c.bg}}>{controls}</View>}
    <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
      refreshControl={refresh?<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.ink}/>:undefined}
      contentContainerStyle={{paddingHorizontal:gutter,paddingTop:8,paddingBottom:22,gap:space.md}}>{children}</ScrollView>
    {!!footer&&<View style={{paddingHorizontal:gutter,paddingVertical:10,backgroundColor:c.bg,borderTopWidth:.5,borderTopColor:c.palette.soft}}>{footer}</View>}
  </KeyboardAvoidingView>;
}
export function Overlay({title,close,children,busy=false,pageKey,dialog,footer,compact=false}:{compact?:boolean;title:string;close:()=>void;children:React.ReactNode;busy?:boolean;pageKey?:string;dialog?:React.ReactNode;footer?:React.ReactNode}){
  const Surface=compact?BottomSheet:Sheet;
  return <Surface title={title} onClose={close} footer={footer}>
    <View key={pageKey} pointerEvents={busy?"none":"auto"} style={{gap:space.md}}>{children}</View>
    {dialog}
  </Surface>;
}
export type Option=SelectOption;
export function PickerField(props:React.ComponentProps<typeof SelectField>){return <SelectField {...props}/>;}
export type Scope = {kind:"month"|"year";month:string};
export function PeriodChoice({scope,onChange,onOpenChange,monthsOnly=false,compact=false}:{scope:Scope;compact?:boolean;onChange:(s:Scope)=>void;onOpenChange?:(open:boolean)=>void;monthsOnly?:boolean}){
  const c=useTheme(), [open,O]=useState(false),[kind,K]=useState<Scope["kind"]>(scope.kind),[year,Y]=useState(Number(scope.month.slice(0,4)));
  const now=iso().slice(0,7), text=scope.kind==="month"?prettyMonth(scope.month):"Năm "+scope.month.slice(0,4);
  const setOpen=(value:boolean)=>{O(value);onOpenChange?.(value)};
  useEffect(()=>()=>onOpenChange?.(false),[onOpenChange]);
  function select(k:Scope["kind"],s:string){onChange({kind:k,month:s});setOpen(false)}
  const step=(n:number)=>{const d=new Date(Number(scope.month.slice(0,4)),Number(scope.month.slice(5,7))-1+(scope.kind==="year"?n*12:n),1,12);onChange({kind:scope.kind,month:String(d.getFullYear()).padStart(4,"0")+"-"+String(d.getMonth()+1).padStart(2,"0")})};
  return <><View style={{flexDirection:"row",alignItems:"center",justifyContent:"center",gap:space.xs}}><IconButton label="Kỳ trước" name="back" onPress={()=>step(-1)}/><Pressable accessibilityRole="button" accessibilityLabel={"Chọn kỳ: "+text} onPress={()=>{Y(Number(scope.month.slice(0,4)));K(scope.kind);setOpen(true)}}
    style={({pressed})=>({flexDirection:"row",alignItems:"center",gap:space.sm,minHeight:48,alignSelf:"center",opacity:pressed?.65:1})}>
    <View style={{paddingHorizontal:7,paddingVertical:7,flexDirection:"row",alignItems:"center",gap:space.sm}}><Text style={{color:c.ink,fontSize:font.body,fontWeight:"600",flexShrink:1}}>{text}</Text><Icon name="chevron-down" size={14}/></View></Pressable><IconButton label="Kỳ sau" name="next" onPress={()=>step(1)}/></View>
    {open&&<Overlay compact title={monthsOnly?"Chọn tháng":"Chọn kỳ báo cáo"} close={()=>setOpen(false)}>
      {!monthsOnly&&<Segment options={([["month","Theo tháng"],["year","Theo năm"]] as const)} value={kind} onChange={K}/>}
      {kind==="month"?<MonthChooser month={scope.month} onSelect={s=>select("month",s)}/>:<>
        <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}>
          <IconButton label="Năm trước" name="back" onPress={()=>Y(v=>Math.max(1000,v-1))}/><Heading>{year}</Heading>
          <IconButton label="Năm sau" name="next" onPress={()=>Y(v=>Math.min(9999,v+1))}/>
        </View>
        <Action label={"Xem năm "+year} tone="primary" go={()=>select("year",year+scope.month.slice(4))}/>
        <Action label="Về năm nay" icon="calendar" go={()=>select("year",now)}/>
      </>}
    </Overlay>}</>;
}
