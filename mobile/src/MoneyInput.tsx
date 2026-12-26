import React,{useRef,useState} from "react";
import {Keyboard,Pressable,View,useWindowDimensions} from "react-native";
import {AppText as Text} from "./Typography";
import {Icon} from "./brand";
import {useTheme} from "./theme";
import {BottomSheet,Words,Segment,restoreFocus} from "./LedgerUI";
import {money} from "./ledger";
import {moneyKey,calculateMoney,MAX_VND} from "./moneyMath";
export {moneyKey,MAX_VND};
export function useMoneyCalculator(digits:string,D:(n:string)=>void,replace:React.MutableRefObject<boolean>){
 const [tokens,T]=useState<string[]>([]),[error,E]=useState(""),[fresh,F]=useState(false);
 const clear=()=>{T([]);D("");E("");F(false);replace.current=false;};
 const reset=()=>{T([]);E("");F(false);};
 function finish(){if(!tokens.length)return digits;try{if(fresh)throw Error("Nhập số tiếp theo.");const n=calculateMoney([...tokens,digits||"0"]);D(n);T([]);E("");F(false);replace.current=true;return n}catch(e){E((e as Error).message);return undefined}}
 function key(k:string){E("");if(k==="C"){clear();return}if(k==="="){finish();return}if(["+","−","×","÷"].includes(k)){if(fresh){T([...tokens.slice(0,-1),k]);return}T([...tokens,digits||"0",k]);F(true);replace.current=true;return}
  if(k==="del"&&fresh){T(tokens.slice(0,-2));F(false);replace.current=false;return}D(moneyKey(digits,k,replace.current&&k!=="del"));replace.current=false;F(false);
 }
 return {key,finish,clear,reset,error,pending:tokens.length>0,expression:tokens.length?tokens.join(" ")+(fresh?"":" "+digits):""};
}
export function MoneyPad({digits,onKey,onPreset,onClear,onDone,disabled=false,doneLabel="Thu bàn phím số"}:{digits:string;onKey:(key:string)=>void;onPreset?:(value:number)=>void;onClear:()=>void;onDone:()=>void;disabled?:boolean;doneLabel?:string}){
 const c=useTheme(),{height,fontScale}=useWindowDimensions();
 return <View pointerEvents={disabled?"none":"auto"} style={{backgroundColor:c.surface,padding:7,borderTopLeftRadius:16,borderTopRightRadius:16,gap:4}}>
 { [["C","÷","×","del"],["7","8","9","−"],["4","5","6","+"],["1","2","3","="],["000","0","00","Xong"]].map((row,i)=><View key={i} style={{flexDirection:"row",gap:4}}>{row.map((k,j)=>{const op=i===0||j===3;return <Pressable key={k} accessibilityRole="button" accessibilityLabel={k==="del"?"Xóa một chữ số":k==="C"?"Xóa toàn bộ số tiền":k==="Xong"?doneLabel:k} disabled={disabled} onPress={()=>k==="Xong"?onDone():k==="C"?onClear():onKey(k)} style={({pressed})=>({flex:1,minHeight:Math.max(44,height<700?44:48,32*fontScale),alignItems:"center",justifyContent:"center",borderRadius:10,backgroundColor:pressed||k==="Xong"?c.highlight:op?c.palette.soft:c.bg})}>{k==="del"?<Icon name="backspace" size={23}/>:<Text style={{color:k==="C"?c.danger:c.ink,fontSize:k==="Xong"?14:23,fontWeight:k==="Xong"?"600":"500",fontVariant:["tabular-nums"]}}>{k}</Text>}</Pressable>})}</View>)}
 </View>
}
export function MoneyField({label,value,onChange,disabled=false,allowNegative=false,onOpen,labelMode="stacked"}:{label:string;value:string;onChange:(value:string)=>void;disabled?:boolean;allowNegative?:boolean;onOpen?:()=>void;labelMode?:"stacked"|"inline"|"value"}){
 const c=useTheme(),field=useRef<View>(null),[open,O]=useState(false),[digits,D]=useState(""),[negative,N]=useState(false),replace=useRef(false),calc=useMoneyCalculator(digits,D,replace);
 const show=()=>{if(disabled)return;Keyboard.dismiss();onOpen?.();calc.reset();D(value.replace(/[^0-9]/g,""));N(allowNegative&&value.startsWith("-"));replace.current=!!value;O(true)};
 const close=()=>{O(false);restoreFocus(field.current)};
 const commit=()=>{const n=calc.finish();if(n===undefined)return;onChange((negative&&Number(n)!==0?"-":"")+(n||(allowNegative?"0":"")));close()};
 return <View style={{gap:5}}>{labelMode==="stacked"&&<Words size={12.5} muted>{label}</Words>}<Pressable ref={field} accessibilityRole="button" accessibilityLabel={label+", "+(value?money(Number(value)):"Chưa nhập")} accessibilityHint="Mở bàn phím số" accessibilityState={{disabled,expanded:open}} disabled={disabled} onPress={show} style={{flexDirection:"row",alignItems:"center",gap:9,minHeight:52,paddingHorizontal:12,paddingVertical:8,borderRadius:10,borderColor:c.border,borderWidth:1,backgroundColor:c.surface,opacity:disabled?.5:1}}><Words size={17} weight="500" style={{flex:1}}>{labelMode==="inline"&&<Words muted size={13}>{label+" · "}</Words>}{value?money(Number(value)):"0 ₫"}</Words></Pressable>{open&&<BottomSheet title={label} onClose={close}><Text numberOfLines={1} adjustsFontSizeToFit style={{color:c.ink,fontSize:38,fontWeight:"600",fontVariant:["tabular-nums"]}}>{money(Number(digits||0)*(negative?-1:1))}</Text>{!!calc.expression&&<Words muted>{calc.expression}</Words>}{!!calc.error&&<Words danger>{calc.error}</Words>}{allowNegative&&<Segment options={[["positive","Dương"],["negative","Âm"]]} value={negative?"negative":"positive"} onChange={v=>N(v==="negative")}/>}<MoneyPad digits={digits} onKey={calc.key} onClear={calc.clear} onDone={commit} doneLabel="Xong số tiền"/></BottomSheet>}</View>
}
