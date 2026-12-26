import React from "react";
import Svg,{Circle} from "react-native-svg";
import { Pressable,  View, useWindowDimensions } from "react-native";
import {AppText as Text} from "./Typography";
import { Icon, type IconName } from "./brand";
import { useTheme } from "./theme";

const currency = new Intl.NumberFormat("vi-VN");
const percent = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });
const money = (n:number) => currency.format(n) + " ₫";
const signed = (n:number) => (n < 0 ? "−" : n > 0 ? "+" : "") + money(Math.abs(n));
function share(n:number,total:number) {
  if (!(total > 0)) return "—";
  const p=100*n/total;
  return p>0&&p<.1?"<0,1%":percent.format(p)+"%";
}

function Bar({amount,total,color}:{amount:number;total:number;color:string}){
  const c=useTheme(), width=total>0?Math.max(0,Math.min(100,100*amount/total)):0;
  return <View accessible={false} importantForAccessibility="no-hide-descendants" style={{height:4,borderRadius:2,backgroundColor:c.palette.soft,overflow:"hidden"}}>
    <View style={{height:"100%",width:(width+"%") as `${number}%`,borderRadius:3,backgroundColor:color}}/>
  </View>;
}

/** A shared zero baseline makes these values comparable. The bars show
 * period cash flow; they never represent the current balance. */
export function FlowPair({income,expense}:{income:number;expense:number}){
  const c=useTheme(),{width,fontScale}=useWindowDimensions();
  const stack=width/fontScale<315;
  const max=Math.max(0,income,expense), credit=c.dark?"#BCD8C3":"#4F765D";
  const flows:[string,number,string][]=[["Thu",income,credit],["Chi",expense,c.ink]];
  return <View style={{flexDirection:stack?"column":"row",gap:16,paddingTop:5,paddingBottom:8}}>
    {flows.map(([label,value,color])=><View key={label} style={{flex:stack?undefined:1,minWidth:0,gap:6}}>
      <Text style={{fontSize:12,color:c.muted}}>{label}</Text>
      <Text numberOfLines={stack?undefined:1} adjustsFontSizeToFit={!stack} minimumFontScale={.72} style={{color:c.ink,fontSize:16,fontWeight:"500",fontVariant:["tabular-nums"]}}>{money(value)}</Text>
      <Bar amount={value} total={max} color={color}/>
    </View>)}
  </View>;
}
export function Cashflow({income,expense,net,period}:{income:number;expense:number;net:number;period?:React.ReactNode}){
  const c=useTheme(),{width,fontScale}=useWindowDimensions();
  return <View style={{gap:10,paddingBottom:9}}>
    <View style={{flexDirection:width/fontScale<325?"column":"row",alignItems:width/fontScale<325?"flex-start":"center",justifyContent:"space-between",gap:8}}>
      <Text style={{color:c.muted,fontSize:13,fontWeight:"400",flexShrink:1}}>Thu − chi trong kỳ</Text>{period}
    </View>
    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.6} style={{color:net<0?c.danger:c.ink,fontSize:36,fontWeight:"500",fontVariant:["tabular-nums"],letterSpacing:-1.1}}>{signed(net)}</Text>
    <FlowPair income={income} expense={expense}/>
  </View>;
}

export type CategoryDatum = {id:string;label:string;amount:number;icon:IconName;onPress:()=>void};

/** Show independent category totals only. Parent and its children should not
 * share one breakdown; the caller supplies one hierarchy level at a time. */
const chartColors=["#435F4A","#A38345","#587F8A","#9B6A7A","#80799C","#65785C","#B08E79","#53746A"];
export function CategoryBars({items,total,flow="chi",totalLabel}:{items:CategoryDatum[];total:number;flow?:string;totalLabel?:string}){
 const c=useTheme(),{width,fontScale}=useWindowDimensions(),ranked=items.filter(x=>x.amount>0).sort((a,b)=>b.amount-a.amount),size=Math.min(width-80,182),r=39,circ=2*Math.PI*r;
 let off=0;return <View style={{gap:4}}>{total>0&&<View style={{width:size,height:size,alignSelf:"center",justifyContent:"center",alignItems:"center",marginVertical:12}}>
 <Svg width={size} height={size} viewBox="0 0 100 100" style={{position:"absolute"}}>{ranked.map((x,i)=>{const len=Math.min(circ,x.amount/total*circ),dash=Math.max(0,len-(ranked.length>1?1:0)),start=off;off+=len;return <Circle key={x.id} cx="50" cy="50" r={r} stroke={chartColors[i%chartColors.length]} strokeWidth={20} fill="none" strokeDasharray={[dash,circ-dash]} strokeDashoffset={-start} rotation={-90} originX={50} originY={50}/>})}</Svg>
 <Text style={{fontSize:12,color:c.muted}}>{totalLabel||"Tổng "+flow}</Text><Text numberOfLines={1} adjustsFontSizeToFit style={{fontSize:17,fontWeight:"700",maxWidth:size*.72,color:c.ink,fontVariant:["tabular-nums"]}}>{money(total)}</Text></View>}
 {ranked.map((x,i)=><Pressable accessibilityRole="button" accessibilityLabel={x.label+", "+money(x.amount)+", "+share(x.amount,total)} key={x.id} onPress={x.onPress} style={{flexDirection:"row",alignItems:"center",minHeight:54,gap:10,paddingVertical:8,borderBottomWidth:.5,borderColor:c.border}}><View style={{width:5,height:20,borderRadius:4,backgroundColor:chartColors[i%chartColors.length]}}/><Icon name={x.icon} size={20}/><Text style={{flex:1,fontSize:16,color:c.ink}}>{x.label}</Text><View style={{alignItems:"flex-end",maxWidth:"48%"}}><Text style={{fontSize:15,fontWeight:"600",color:c.ink,textAlign:"right",fontVariant:["tabular-nums"]}}>{money(x.amount)}</Text><Text style={{fontSize:12,color:c.muted}}>{share(x.amount,total)}</Text></View><Icon name="next" size={15}/></Pressable>)}</View>;
}
export function DayBars({values,labels}:{values:number[];labels:string[]}){const c=useTheme(),max=Math.max(1,...values);return <View style={{height:150,flexDirection:"row",alignItems:"flex-end",gap:2,borderBottomWidth:1,borderColor:c.border}}>{values.map((v,i)=><View key={i} style={{flex:1,minWidth:0,height:"100%",justifyContent:"flex-end",alignItems:"center",gap:4}}><View style={{width:"88%",borderTopLeftRadius:3,borderTopRightRadius:3,backgroundColor:c.positive,height:Math.max(0,v/max*125)}}/><Text style={{fontSize:10,color:c.muted}}>{labels[i]||" "}</Text></View>)}</View>}
