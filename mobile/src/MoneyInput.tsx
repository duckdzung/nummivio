import React,{useRef,useState} from "react";
import {Keyboard,View,useWindowDimensions} from "react-native";
import {Pressable} from "./Pressable";
import {AppText as Text} from "./Typography";
import {Icon} from "./brand";
import {useTheme,font,space,radius} from "./theme";
import {BottomSheet,Words,Segment,restoreFocus} from "./LedgerUI";
import {money} from "./ledger";
import {moneyKey,calculateMoney,MAX_VND} from "./moneyMath";
import {isTyping,padKey,useWebKeys} from "./webKeys";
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
export function MoneyPad({digits,onKey,onPreset,onClear,onDone,disabled=false,doneLabel="Thu bàn phím số",doneText="Xong"}:{digits:string;onKey:(key:string)=>void;onPreset?:(value:number)=>void;onClear:()=>void;onDone:()=>void;disabled?:boolean;doneLabel?:string;doneText?:string}){
 const c=useTheme(),{fontScale}=useWindowDimensions(),pad=useRef<View>(null),typed=useRef(false);
 // On web the physical keyboard drives the pad. Enter confirms after typing, unless Tab moved to another control.
 useWebKeys(!disabled,e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||isTyping(e.target))return;
  if(e.key==="Tab"){typed.current=false;return;}
  const k=padKey(e.key),target=e.target as Node|null;
  if(k){typed.current=true;if(k==="C")onClear();else onKey(k);}
  else if(e.key==="Enter"&&(typed.current||target===document.body||(pad.current as unknown as HTMLElement|null)?.contains(target)))onDone();
  else return;
  e.preventDefault();e.stopPropagation();
 });
 return <View ref={pad} pointerEvents={disabled?"none":"auto"} style={{backgroundColor:c.surface,padding:7,borderTopLeftRadius:radius.group,borderTopRightRadius:radius.group,gap:space.xs}}>
 { [["C","÷","×","del"],["7","8","9","−"],["4","5","6","+"],["1","2","3","="],["000","0","00","Xong"]].map((row,i)=><View key={i} style={{flexDirection:"row",gap:space.xs}}>{row.map((k,j)=>{const op=i===0||j===3;return <Pressable key={k} accessibilityRole="button" accessibilityLabel={k==="del"?"Xóa một chữ số":k==="C"?"Xóa toàn bộ số tiền":k==="Xong"?doneLabel:k} disabled={disabled} onPress={()=>k==="Xong"?onDone():k==="C"?onClear():onKey(k)} style={({pressed})=>({flex:1,minHeight:Math.max(48,32*fontScale),alignItems:"center",justifyContent:"center",borderRadius:radius.control,backgroundColor:pressed||k==="Xong"?c.highlight:op?c.palette.soft:c.bg})}>{k==="del"?<Icon name="backspace" size={23}/>:<Text style={{color:k==="C"?c.danger:c.ink,fontSize:k==="Xong"?font.label:font.title,fontWeight:k==="Xong"?"600":"500",fontVariant:["tabular-nums"]}}>{k==="Xong"?doneText:k}</Text>}</Pressable>})}</View>)}
 </View>
}
export function MoneyField({label,value,onChange,disabled=false,allowNegative=false,onOpen,labelMode="stacked",placeholder="0 ₫"}:{label:string;value:string;onChange:(value:string)=>void;disabled?:boolean;allowNegative?:boolean;onOpen?:()=>void;labelMode?:"stacked"|"inline"|"value";placeholder?:string}){
 const c=useTheme(),field=useRef<View>(null),[open,O]=useState(false),[digits,D]=useState(""),[negative,N]=useState(false),replace=useRef(false),calc=useMoneyCalculator(digits,D,replace);
 const show=()=>{if(disabled)return;Keyboard.dismiss();onOpen?.();calc.reset();D(value.replace(/[^0-9]/g,""));N(allowNegative&&value.startsWith("-"));replace.current=!!value;O(true)};
 const close=()=>{O(false);restoreFocus(field.current)};
 const commit=()=>{const n=calc.finish();if(n===undefined)return;onChange((negative&&Number(n)!==0?"-":"")+(n||(allowNegative?"0":"")));close()};
 return <View style={{gap:space.xs}}>{labelMode==="stacked"&&<Words size={font.small} muted>{label}</Words>}<Pressable ref={field} accessibilityRole="button" accessibilityLabel={label+", "+(value?money(Number(value)):"Chưa nhập")} accessibilityHint="Mở bàn phím số" accessibilityState={{disabled,expanded:open}} disabled={disabled} onPress={show} style={{flexDirection:"row",alignItems:"center",gap:space.sm,minHeight:52,paddingHorizontal:12,paddingVertical:8,borderRadius:radius.control,borderColor:c.controlBorder,borderWidth:1,backgroundColor:c.surface,opacity:disabled?.5:1}}><Words size={font.section} weight="500" style={{flex:1}}>{labelMode==="inline"&&<Words muted size={font.small}>{label+" · "}</Words>}{value?money(Number(value)):placeholder}</Words></Pressable>{open&&<BottomSheet title={label} onClose={close}><Text numberOfLines={1} adjustsFontSizeToFit style={{color:c.ink,fontSize:font.total,fontWeight:"600",fontVariant:["tabular-nums"]}}>{money(Number(digits||0)*(negative?-1:1))}</Text>{!!calc.expression&&<Words muted>{calc.expression}</Words>}{!!calc.error&&<Words danger>{calc.error}</Words>}{allowNegative&&<Segment options={[["positive","Dương"],["negative","Âm"]]} value={negative?"negative":"positive"} onChange={v=>N(v==="negative")}/>}<MoneyPad digits={digits} onKey={calc.key} onClear={calc.clear} onDone={commit} doneLabel="Xong số tiền"/></BottomSheet>}</View>
}
