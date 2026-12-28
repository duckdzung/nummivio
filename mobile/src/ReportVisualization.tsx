import React from "react";
import Svg,{Circle} from "react-native-svg";
import {View,useWindowDimensions} from "react-native";
import {Pressable} from "./Pressable";
import {AppText as Text} from "./Typography";
import { Icon, type IconName } from "./brand";
import {useTheme,font,space,radius} from "./theme";

const currency = new Intl.NumberFormat("vi-VN");
const percent = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });
const money = (n:number) => currency.format(n) + " ₫";
function share(n:number,total:number) {
  if (!(total > 0)) return "—";
  const p=100*n/total;
  return p>0&&p<.1?"<0,1%":percent.format(p)+"%";
}

function Bar({amount,total,color}:{amount:number;total:number;color:string}){
  const c=useTheme(), width=total>0?Math.max(0,Math.min(100,100*amount/total)):0;
  return <View accessible={false} importantForAccessibility="no-hide-descendants" style={{height:4,borderRadius:radius.full,backgroundColor:c.palette.soft,overflow:"hidden"}}>
    <View style={{height:"100%",width:(width+"%") as `${number}%`,borderRadius:radius.full,backgroundColor:color}}/>
  </View>;
}

/** A shared zero baseline makes these values comparable. The bars show
 * period cash flow; they never represent the current balance. */
export function FlowPair({income,expense}:{income:number;expense:number}){
  const c=useTheme(),{width,fontScale}=useWindowDimensions();
  const stack=width/fontScale<315;
  const max=Math.max(0,income,expense);
  const flows:[string,number,string][]=[["Thu",income,c.income],["Chi",expense,c.expense]];
  return <View style={{flexDirection:stack?"column":"row",gap:space.lg,paddingTop:5,paddingBottom:8}}>
    {flows.map(([label,value,color])=><View key={label} style={{flex:stack?undefined:1,minWidth:0,gap:space.sm}}>
      <Text style={{fontSize:font.small,color:c.muted}}>{label}</Text>
      <Text numberOfLines={stack?undefined:1} adjustsFontSizeToFit={!stack} minimumFontScale={.72} style={{color:c.ink,fontSize:font.body,fontWeight:"500",fontVariant:["tabular-nums"]}}>{money(value)}</Text>
      <Bar amount={value} total={max} color={color}/>
    </View>)}
  </View>;
}
export type CategoryDatum = {id:string;label:string;amount:number;icon:IconName;onPress:()=>void};

/** Show independent category totals only. Parent and its children should not
 * share one breakdown; the caller supplies one hierarchy level at a time. */
export function CategoryBars({items,total,flow="chi",totalLabel}:{items:CategoryDatum[];total:number;flow?:string;totalLabel?:string}){
 const c=useTheme(),{width,fontScale}=useWindowDimensions(),ranked=items.filter(x=>x.amount>0).sort((a,b)=>b.amount-a.amount),size=Math.min(width-80,160),r=41,circ=2*Math.PI*r;
 let off=0;return <View style={{gap:space.xs}}>{total>0&&<View style={{alignItems:"center",paddingTop:4,paddingBottom:12}}>
 <Text style={{fontSize:font.small,color:c.muted}}>{totalLabel||"Tổng "+flow}</Text><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.6} style={{fontSize:font.title,fontWeight:"600",letterSpacing:-.8,maxWidth:"100%",color:c.ink,fontVariant:["tabular-nums"]}}>{money(total)}</Text>
 <Svg width={size} height={size} viewBox="0 0 100 100" style={{marginTop:12}}>{ranked.map((x,i)=>{const len=Math.min(circ,x.amount/total*circ),dash=Math.max(0,len-(ranked.length>1?1:0)),start=off;off+=len;return <Circle key={x.id} cx="50" cy="50" r={r} stroke={c.chart[i%c.chart.length]} strokeWidth={16} fill="none" strokeDasharray={[dash,circ-dash]} strokeDashoffset={-start} rotation={-90} originX={50} originY={50}/>})}</Svg></View>}
 {ranked.map((x,i)=><Pressable accessibilityRole="button" accessibilityLabel={x.label+", "+money(x.amount)+", "+share(x.amount,total)} key={x.id} onPress={x.onPress} style={{flexDirection:"row",alignItems:"center",minHeight:54,gap:space.md,paddingVertical:8,borderBottomWidth:.5,borderColor:c.border}}><View style={{width:5,height:20,borderRadius:radius.full,backgroundColor:c.chart[i%c.chart.length]}}/><Icon name={x.icon} size={20}/><Text style={{flex:1,fontSize:font.body,color:c.ink}}>{x.label}</Text><View style={{alignItems:"flex-end",maxWidth:"48%"}}><Text style={{fontSize:font.body,fontWeight:"600",color:c.ink,textAlign:"right",fontVariant:["tabular-nums"]}}>{money(x.amount)}</Text><Text style={{fontSize:font.small,color:c.muted}}>{share(x.amount,total)}</Text></View><Icon name="next" size={15}/></Pressable>)}</View>;
}
export function DayBars({values,labels}:{values:number[];labels:string[]}){
 const c=useTheme(),max=Math.max(1,...values);
 // Labels are wider than a day's column, so they sit in their own row and may overlap empty neighbours.
 return <View style={{gap:space.xs}}>
  <View style={{height:130,flexDirection:"row",alignItems:"flex-end",gap:space.xxs,borderBottomWidth:1,borderColor:c.border}}>{values.map((v,i)=><View key={i} style={{flex:1,minWidth:0,height:"100%",justifyContent:"flex-end",alignItems:"center"}}><View style={{width:"88%",borderTopLeftRadius:3,borderTopRightRadius:3,backgroundColor:c.positive,height:Math.max(0,v/max*125)}}/></View>)}</View>
  <View style={{flexDirection:"row",gap:space.xxs}}>{labels.map((label,i)=><View key={i} style={{flex:1,minWidth:0,alignItems:"center"}}><Text numberOfLines={1} style={{width:32,maxWidth:32,textAlign:"center",fontSize:font.small,color:c.muted}}>{label||" "}</Text></View>)}</View>
 </View>;
}
