import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator, Alert, BackHandler, KeyboardAvoidingView, Platform,
  Pressable, RefreshControl, ScrollView, Text, TextInput, View,
} from "react-native";
import { Icon, type IconName } from "./brand";
import { useTheme } from "./theme";
import { MonthChooser } from "./Calendar";
import { Sheet } from "./LedgerUI";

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
export function confirm(title: string, message: string, go: () => void, action="Xóa") {
  Alert.alert(title,message,[{text:"Hủy",style:"cancel"},{text:action,style:"destructive",onPress:go}],{cancelable:true});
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
export function useData<T>(fetcher:()=>Promise<T>, deps: React.DependencyList) {
  const request=useCallback(fetcher,deps);
  const [seq,update]=useState(0);
  const reload=useCallback(()=>update(x=>x+1),[]);
  const [state,setState]=useState<{key:()=>Promise<T>;data?:T;error:string;loading:boolean}|null>(null);
  useEffect(()=>{
    let alive=true;
    setState(s=>({key:request,data:s?.key===request?s.data:undefined,error:"",loading:true}));
    Promise.resolve().then(request).then(
      data=>{if(alive)setState({key:request,data,error:"",loading:false})},
      (e:unknown)=>{if(alive)setState({key:request,error:e instanceof Error?e.message:String(e),loading:false})},
    );
    return ()=>{alive=false};
  },[request,seq]);
  return {data:state?.key===request?state.data:undefined, error:state?.key===request?state.error:"",
    loading:state?.key!==request || state.loading, reload};
}

export function useAction() {
  const lock=useRef(false), alive=useRef(true); const [busy,B]=useState(false),[error,E]=useState("");
  useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[]);
  const run=async(op:()=>Promise<unknown>,after?:()=>void) => {
    if(lock.current)return;
    lock.current=true; B(true); E("");
    try {await op(); if(alive.current)after?.();}
    catch(e){if(alive.current)E(e instanceof Error?e.message:String(e))}
    finally{lock.current=false;if(alive.current)B(false)}
  };
  return {busy,error,run,clear:()=>E("")};
}

export function Heading({children}:{children:React.ReactNode}) {
  const c=useTheme(); return <Text accessibilityRole="header" style={{fontSize:19,lineHeight:25,letterSpacing:-.5,fontWeight:"700",color:c.ink}}>{children}</Text>;
}
export function Caption({children}:{children:React.ReactNode}){
  const c=useTheme();return <Text style={{fontSize:14,lineHeight:20,color:c.muted}}>{children}</Text>;
}
export function Label({children}:{children:React.ReactNode}){
  const c=useTheme();return <Text style={{fontSize:13,lineHeight:18,fontWeight:"600",color:c.muted}}>{children}</Text>;
}
export function Big({children}:{children:React.ReactNode}){
  const c=useTheme();return <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.65} style={{color:c.ink,fontSize:37,lineHeight:47,letterSpacing:-1.3,fontWeight:"700",fontVariant:["tabular-nums"]}}>{children}</Text>;
}
export function Action({label,go,icon,tone="plain",disabled=false}:{label:string;go:()=>void;icon?:IconName;tone?:"plain"|"primary"|"danger";disabled?:boolean}){
  const c=useTheme(), fg=tone==="primary"?c.bg:tone==="danger"?c.danger:c.ink;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={go}
    style={({pressed})=>({flexDirection:"row",alignItems:"center",justifyContent:tone==="primary"?"center":"flex-start",gap:8,minHeight:48,paddingVertical:8,paddingHorizontal:tone==="primary"?16:2,borderRadius:tone==="primary"?12:0,backgroundColor:tone==="primary"?c.ink:"transparent",opacity:disabled?.48:pressed?.66:1})}>
    {icon&&<Icon name={icon} size={19} color={fg}/>}<Text style={{color:fg,fontWeight:"600",fontSize:16,lineHeight:22,flexShrink:1}}>{label}</Text>
  </Pressable>;
}
export function IconAction({label,icon,go}:{label:string;icon:IconName;go:()=>void}){
  const c=useTheme();return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={go}
    style={({pressed})=>({minWidth:48,minHeight:48,alignItems:"center",justifyContent:"center",backgroundColor:pressed?c.surface:"transparent",borderRadius:10})}><Icon name={icon} size={21}/></Pressable>;
}
export function Line({title,meta,amount:sum,icon,go,mark,selected,danger=false,inset=0,last=false}:{title:string;meta?:string;amount?:string;icon?:IconName;go?:()=>void;mark?:IconName|null;selected?:boolean;danger?:boolean;inset?:number;last?:boolean}){
  const c=useTheme(), marker=mark===undefined?(go?"next":null):mark;
  const guts=<>{icon&&<Icon name={icon} size={21} color={danger?c.danger:c.ink}/>}<View style={{flex:1,gap:3}}>
    <Text style={{fontSize:16,lineHeight:21,fontWeight:"600",color:danger?c.danger:c.ink}}>{title}</Text>
    {!!meta&&<Text style={{fontSize:13,lineHeight:18,color:c.muted}}>{meta}</Text>}</View>
    {sum!==undefined&&<Text adjustsFontSizeToFit minimumFontScale={.68} numberOfLines={1} style={{maxWidth:"49%",fontVariant:["tabular-nums"],fontWeight:"600",fontSize:16,color:c.ink}}>{sum}</Text>}
    {marker&&<Icon name={marker} size={16} color={c.muted}/>}</>;
  const style={flexDirection:"row" as const,alignItems:"center" as const,gap:11,minHeight:52,paddingVertical:11,paddingHorizontal:selected?9:0,marginLeft:inset,borderBottomWidth:last?0:1,borderBottomColor:c.line,backgroundColor:selected?c.highlight:"transparent",borderRadius:selected?8:0};
  if(!go)return <View style={style}>{guts}</View>;
  return <Pressable accessibilityRole="button" accessibilityLabel={[title,meta,sum].filter(Boolean).join(", ")} accessibilityState={selected===undefined?undefined:{selected}} onPress={go} style={({pressed})=>[style,{opacity:pressed?.65:1}]}>{guts}</Pressable>;
}
export function Segments<T extends string>({items,value,onChange}:{items:readonly (readonly [T,string])[];value:T;onChange:(v:T)=>void}){
  const c=useTheme();return <View accessibilityRole="tablist" style={{flexDirection:"row",backgroundColor:c.surface,borderRadius:10,padding:2}}>
    {items.map(([key,label])=><Pressable key={key} onPress={()=>onChange(key)} accessibilityRole="tab" accessibilityState={{selected:key===value}} accessibilityLabel={label} style={{flex:1,minHeight:46,alignItems:"center",justifyContent:"center",borderRadius:8,backgroundColor:key===value?c.highlight:"transparent"}}>
      <Text style={{color:key===value?c.ink:c.muted,fontSize:15,fontWeight:key===value?"700":"500"}}>{label}</Text>
    </Pressable>)}</View>;
}
export function Notice({error,retry}:{error?:string;retry?:()=>void}){
  const c=useTheme();if(!error)return null;return <View style={{gap:3}}><Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={{color:c.danger,fontSize:15,lineHeight:21}}>{error}</Text>{retry&&<Action label="Thử lại" go={retry} icon="refresh"/>}</View>;
}
export function Pending(){const c=useTheme();return <View accessible accessibilityRole="progressbar" accessibilityLabel="Đang tải" style={{paddingVertical:24,alignItems:"center"}}><ActivityIndicator color={c.ink}/></View>}
export function Empty({title,body}:{title:string;body?:string}) {const c=useTheme();return <View style={{gap:6,paddingVertical:14}}><Text style={{fontSize:17,color:c.ink,fontWeight:"600"}}>{title}</Text>{!!body&&<Caption>{body}</Caption>}</View>}
export function Progress({value,max,label}:{value:number;max:number;label:string}){
  const c=useTheme(),pct=max>0?Math.max(0,Math.min(100,100*value/max)):0;
  return <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{min:0,max:100,now:Math.round(pct)}} style={{height:5,borderRadius:3,overflow:"hidden",backgroundColor:c.border}}><View style={{height:"100%",width:`${pct}%`,backgroundColor:c.ink,borderRadius:3}}/></View>
}
export function Screen({title,back,backLabel="Quay lại",end,children,refresh,refreshing=false}:{title:string;back?:()=>void;backLabel?:string;end?:React.ReactNode;children:React.ReactNode;refresh?:()=>void;refreshing?:boolean}){
  const c=useTheme();
  return <KeyboardAvoidingView behavior={Platform.OS==="ios"?"padding":undefined} style={{flex:1,backgroundColor:c.bg}}>
    <View style={{paddingHorizontal:back?10:20,paddingRight:16,paddingTop:5,paddingBottom:3,flexDirection:"row",alignItems:"center",gap:4,minHeight:57}}>
      {back&&<IconAction label={backLabel} icon={backLabel==="Đóng"?"close":"back"} go={back}/>}
      <Text accessibilityRole="header" style={{fontSize:back?23:27,lineHeight:33,color:c.ink,fontWeight:"700",letterSpacing:-.9,flex:1}}>{title}</Text>
      {end}
    </View>
    <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
      refreshControl={refresh?<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.ink}/>:undefined}
      contentContainerStyle={{paddingHorizontal:20,paddingTop:8,paddingBottom:84,gap:16}}>{children}</ScrollView>
  </KeyboardAvoidingView>;
}
export function Overlay({title,close,children}:{title:string;close:()=>void;children:React.ReactNode}){
  return <Sheet title={title} onClose={close}>{children}</Sheet>;
}
export type Option = {id:string;title:string;meta?:string;icon?:IconName};
export function PickerField({label,choices,value,onChange,empty="Chưa có lựa chọn phù hợp."}:{label:string;choices:Option[];value:string;onChange:(id:string)=>void;empty?:string}){
  const c=useTheme(), [open,O]=useState(false),[query,Q]=useState(""), current=choices.find(r=>r.id===value);
  const found=choices.filter(r=>norm(r.title+" "+(r.meta||"")).includes(norm(query)));
  return <><View style={{gap:0}}><Label>{label}</Label><Line title={current?.title||"Chọn "+label.toLowerCase()} meta={current?.meta} icon={current?.icon} go={()=>{Q("");O(true)}}/></View>
    {open&&<Overlay title={"Chọn "+label.toLowerCase()} close={()=>O(false)}>
      {choices.length>7&&<TextInput accessibilityLabel={"Tìm "+label.toLowerCase()} placeholder="Tìm theo tên" value={query} onChangeText={Q} placeholderTextColor={c.muted} style={{backgroundColor:c.surface,borderRadius:8,paddingHorizontal:12,minHeight:48,fontSize:16,color:c.ink}}/>}
      <View>{found.map(r=><Line key={r.id} title={r.title} meta={r.meta} icon={r.icon} selected={value===r.id} mark={value===r.id?"check":null} go={()=>{onChange(r.id);O(false)}}/>)}
      {!found.length&&<Empty title={query?"Không tìm thấy kết quả":empty}/>}</View>
    </Overlay>}</>;
}
export type Scope = {kind:"month"|"year";month:string};
export function PeriodChoice({scope,onChange,monthsOnly=false}:{scope:Scope;onChange:(s:Scope)=>void;monthsOnly?:boolean}){
  const c=useTheme(), [open,O]=useState(false),[kind,K]=useState<Scope["kind"]>(scope.kind),[year,Y]=useState(Number(scope.month.slice(0,4)));
  const now=iso().slice(0,7), text=scope.kind==="month"?prettyMonth(scope.month):"Năm "+scope.month.slice(0,4);
  function select(k:Scope["kind"],s:string){onChange({kind:k,month:s});O(false)}
  return <><Pressable accessibilityRole="button" accessibilityLabel={"Chọn kỳ: "+text} onPress={()=>{Y(Number(scope.month.slice(0,4)));K(scope.kind);O(true)}}
    style={({pressed})=>({flexDirection:"row",alignItems:"center",gap:7,minHeight:48,alignSelf:"flex-start",opacity:pressed?.65:1})}>
    <Icon name="calendar" size={18}/><Text style={{color:c.ink,fontSize:16,fontWeight:"600"}}>{text}</Text><Icon name="chevron-down" size={15}/></Pressable>
    {open&&<Overlay title={monthsOnly?"Chọn tháng":"Chọn kỳ báo cáo"} close={()=>O(false)}>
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
