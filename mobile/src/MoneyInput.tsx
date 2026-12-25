import React,{useRef,useState} from "react";
import {Keyboard,Pressable,View,useWindowDimensions} from "react-native";
import {AppText as Text} from "./Typography";
import {Icon} from "./brand";
import {useTheme} from "./theme";
import {BottomSheet,Words,Segment,restoreFocus} from "./LedgerUI";
import {money,amountPresets} from "./ledger";

export const MAX_VND=9e15;
/** All amounts are integer VND. Leading zeroes collapse; over-limit presses preserve input. */
export function moneyKey(digits:string,key:string,replace=false){
  if(key==="del")return digits.slice(0,-1);
  if(!/^\d+$/.test(key))return digits;
  const next=((replace?"":digits)+key).replace(/^0+(?=\d)/,"");
  return next.length<=16&&Number.isSafeInteger(Number(next))&&Number(next)<=MAX_VND?next:digits;
}
export function MoneyPad({digits,onKey,onPreset,onClear,onDone,disabled=false,doneLabel="Thu bàn phím số"}:{digits:string;onKey:(key:string)=>void;onPreset:(value:number)=>void;onClear:()=>void;onDone:()=>void;disabled?:boolean;doneLabel?:string}){
  const c=useTheme(),{fontScale}=useWindowDimensions();
  return <View pointerEvents={disabled?"none":"auto"} style={{backgroundColor:c.surface,paddingHorizontal:12,paddingTop:5,paddingBottom:5,borderRadius:8}}>
    {fontScale>=1.3&&<View style={{alignItems:"flex-end"}}><Pressable accessibilityRole="button" accessibilityLabel={doneLabel} disabled={disabled} onPress={onDone} style={{minHeight:48,justifyContent:"center",paddingHorizontal:12}}><Words size={14} weight="600">Xong</Words></Pressable></View>}
    <View style={{flexDirection:"row",gap:5,paddingBottom:3,alignItems:"center"}}>{amountPresets(digits).map(n=><Pressable key={n} accessibilityRole="button" accessibilityLabel={"Đặt số tiền "+money(n)} accessibilityHint="Thay thế số tiền đang nhập" disabled={disabled} onPress={()=>onPreset(n)} style={{flex:1,minHeight:48,alignItems:"center",justifyContent:"center",borderRadius:7,backgroundColor:c.bg,paddingHorizontal:3}}><Words size={12.5} weight="500" style={{textAlign:"center"}}>{n.toLocaleString("vi-VN")}</Words></Pressable>)}
      {fontScale<1.3&&<Pressable accessibilityRole="button" accessibilityLabel={doneLabel} disabled={disabled} onPress={onDone} style={{minHeight:48,minWidth:48,justifyContent:"center",alignItems:"center",paddingHorizontal:3}}><Words size={13} weight="600">Xong</Words></Pressable>}
    </View>
    {[[ "1","2","3" ],["4","5","6"],["7","8","9"],["000","0","del"]].map((row,i)=><View key={i} style={{flexDirection:"row"}}>{row.map(k=><Pressable key={k} accessibilityRole="button" accessibilityLabel={k==="del"?"Xóa một chữ số":k} accessibilityHint={k==="del"?"Giữ để xóa hết":undefined} disabled={disabled} onPress={()=>onKey(k)} delayLongPress={550} onLongPress={k==="del"?onClear:undefined} style={({pressed})=>({flex:1,minHeight:Math.max(48,34*fontScale),alignItems:"center",justifyContent:"center",borderRadius:7,backgroundColor:pressed?c.highlight:"transparent"})}>{k==="del"?<Icon name="backspace" size={25}/>:<Text style={{color:c.ink,fontSize:k==="000"?20:24,fontWeight:"500",fontVariant:["tabular-nums"]}}>{k}</Text>}</Pressable>)}</View>)}
  </View>;
}
export function MoneyField({label,value,onChange,disabled=false,allowNegative=false,onOpen}:{label:string;value:string;onChange:(value:string)=>void;disabled?:boolean;allowNegative?:boolean;onOpen?:()=>void}){
  const c=useTheme(),field=useRef<View>(null),[open,O]=useState(false),[digits,D]=useState(""),[negative,N]=useState(false),replace=useRef(false);
  const show=()=>{if(disabled)return;Keyboard.dismiss();onOpen?.();D(value.replace(/[^0-9]/g,""));N(allowNegative&&value.startsWith("-"));replace.current=!!value;O(true);};
  const close=()=>{O(false);restoreFocus(field.current);};
  const commit=()=>{onChange((negative&&digits&&Number(digits)!==0?"-":"")+digits);close();};
  return <View style={{gap:5}}>
    <Words size={12.5} muted>{label}</Words>
    <Pressable ref={field} accessibilityRole="button" accessibilityLabel={label+", "+(value?money(Number(value)):"Chưa nhập")} accessibilityHint="Mở bàn phím số" accessibilityState={{disabled,expanded:open}} disabled={disabled} onPress={show} style={{flexDirection:"row",alignItems:"center",gap:9,minHeight:52,paddingHorizontal:12,paddingVertical:8,borderRadius:10,borderColor:c.border,borderWidth:1,backgroundColor:c.surface,opacity:disabled?.5:1}}><Words size={17} weight="500" style={{flex:1}}>{value?money(Number(value)):"0 ₫"}</Words><Icon name="calculator" size={21}/></Pressable>
    {open&&<BottomSheet title={label} onClose={close}>
      <Text numberOfLines={1} adjustsFontSizeToFit style={{color:c.ink,fontSize:38,fontWeight:"600",fontVariant:["tabular-nums"]}}>{money(Number(digits||0)*(negative?-1:1))}</Text>
      {allowNegative&&<Segment options={[["positive","Dương"],["negative","Âm"]]} value={negative?"negative":"positive"} onChange={v=>N(v==="negative")}/>}
      <MoneyPad digits={digits} onKey={k=>{const fresh=replace.current&&k!=="del";replace.current=false;D(d=>moneyKey(d,k,fresh));}} onPreset={n=>{replace.current=false;D(String(n));}} onClear={()=>{replace.current=false;D("");}} onDone={commit} doneLabel="Xong số tiền"/>
    </BottomSheet>}
  </View>;
}
