import React from "react";
import Svg,{Circle,Path} from "react-native-svg";
import {View,useWindowDimensions} from "react-native";
import {Pressable} from "./Pressable";
import {AppText as Text} from "./Typography";
import { Icon, type IconName } from "./brand";
import {useTheme,font,space,radius} from "./theme";
import {budgetBalanceLabel,budgetGaugeFractions} from "./budgetIdentity";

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
      <Text style={{fontSize:font.small,color}}>{label}</Text>
      <Text numberOfLines={stack?undefined:1} adjustsFontSizeToFit={!stack} minimumFontScale={.72} style={{color,fontSize:font.body,fontWeight:"600",fontVariant:["tabular-nums"]}}>{money(value)}</Text>
      <Bar amount={value} total={max} color={color}/>
    </View>)}
  </View>;
}
export type CategoryDatum = {id:string;label:string;amount:number;icon:IconName;onPress:()=>void};

/** Show independent category totals only. Parent and its children should not
 * share one breakdown; the caller supplies one hierarchy level at a time. */
export function CategoryBars({items,total,flow="chi",totalLabel}:{items:CategoryDatum[];total:number;flow?:string;totalLabel?:string}){
 const c=useTheme(),{width,fontScale}=useWindowDimensions(),ranked=items.filter(x=>x.amount>0).sort((a,b)=>b.amount-a.amount),size=Math.min(width-80,160),r=41,circ=2*Math.PI*r;
 const colorFor=(id:string)=>{let hash=0;for(let i=0;i<id.length;i++)hash=(hash*31+id.charCodeAt(i))>>>0;return hash%c.chart.length;};
 let off=0;return <View style={{gap:space.xs}}>{total>0&&<View style={{alignItems:"center",paddingTop:4,paddingBottom:12}}>
 <Text style={{fontSize:font.small,color:c.muted}}>{totalLabel||"Tổng "+flow}</Text><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.6} style={{fontSize:font.title,fontWeight:"600",letterSpacing:-.8,maxWidth:"100%",color:c.ink,fontVariant:["tabular-nums"]}}>{money(total)}</Text>
 <Svg width={size} height={size} viewBox="0 0 100 100" style={{marginTop:12}}>{ranked.map(x=>{const len=Math.min(circ,x.amount/total*circ),dash=Math.max(0,len-(ranked.length>1?1:0)),start=off;off+=len;return <Circle key={x.id} cx="50" cy="50" r={r} stroke={c.chart[colorFor(x.id)]} strokeWidth={16} fill="none" strokeDasharray={[dash,circ-dash]} strokeDashoffset={-start} rotation={-90} originX={50} originY={50}/>})}</Svg></View>}
 {ranked.map(x=><Pressable accessibilityRole="button" accessibilityLabel={x.label+", "+money(x.amount)+", "+share(x.amount,total)} key={x.id} onPress={x.onPress} style={{flexDirection:"row",alignItems:"center",minHeight:54,gap:space.md,paddingVertical:8,borderBottomWidth:.5,borderColor:c.border}}><View style={{width:5,height:20,borderRadius:radius.full,backgroundColor:c.chart[colorFor(x.id)]}}/><Icon name={x.icon} size={20}/><Text style={{flex:1,fontSize:font.body,color:c.ink}}>{x.label}</Text><View style={{alignItems:"flex-end",maxWidth:"48%"}}><Text style={{fontSize:font.body,fontWeight:"600",color:c.ink,textAlign:"right",fontVariant:["tabular-nums"]}}>{money(x.amount)}</Text><Text style={{fontSize:font.small,color:c.muted}}>{share(x.amount,total)}</Text></View><Icon name="next" size={15}/></Pressable>)}</View>;
}
export function DayBars({values,labels,color,plannedValues=[]}:{values:number[];labels:string[];color:string;plannedValues?:number[]}){
 const c=useTheme(),max=Math.max(1,...values);
 // Labels are wider than a day's column, so they sit in their own row and may overlap empty neighbours.
 return <View style={{gap:space.xs}}>
  <View style={{height:130,flexDirection:"row",alignItems:"flex-end",gap:space.xxs,borderBottomWidth:1,borderColor:c.border}}>{values.map((v,i)=>{const planned=Math.max(0,Math.min(v,plannedValues[i]||0)),actual=Math.max(0,v-planned);return <View key={i} style={{flex:1,minWidth:0,height:"100%",justifyContent:"flex-end",alignItems:"center"}}>{v>0&&<View style={{width:"88%",height:Math.max(2,v/max*125),backgroundColor:planned?c.warning:color,borderTopLeftRadius:3,borderTopRightRadius:3,overflow:"hidden"}}>{planned>0&&<View style={{position:"absolute",left:0,right:0,bottom:0,height:((actual>0?Math.max(2,actual/v*100):0)+"%") as `${number}%`,backgroundColor:color}}/>}</View>}</View>})}</View>
  <View style={{flexDirection:"row",gap:space.xxs}}>{labels.map((label,i)=><View key={i} style={{flex:1,minWidth:0,alignItems:"center"}}><Text numberOfLines={1} style={{width:32,maxWidth:32,textAlign:"center",fontSize:font.small,color:c.muted}}>{label||" "}</Text></View>)}</View>
 </View>;
}

/** A half ring shows budget consumption, not a category distribution.
 * Numeric labels preserve meaning at zero, over limit and with planned entries. */
export function BudgetGauge({spent,planned,limit}:{spent:number;planned:number;limit:number}) {
  const c=useTheme(),{width,fontScale}=useWindowDimensions();
  const remaining=limit-spent,over=remaining<0,forecast=planned>0,actual=Math.max(0,spent-planned);
  const fractions=budgetGaugeFractions(spent,planned,limit),label=budgetBalanceLabel(remaining,planned,"overview");
  // A 180° track; the two arcs share one denominator and never exceed the track.
  const R=128,X=150,Y=144,point=(fraction:number)=>{
    const angle=Math.PI*(1+fraction);return [X+R*Math.cos(angle),Y+R*Math.sin(angle)];
  };
  const arc=(start:number,end:number)=>{
    const [x1,y1]=point(start),[x2,y2]=point(end);
    return `M ${x1} ${y1} A ${R} ${R} 0 0 1 ${x2} ${y2}`;
  };
  const actualColor=over?c.danger:c.positive,plannedColor=c.chart[1];
  const stack=width/fontScale<(forecast?300:245),outside=width/fontScale<260;
  const totals=[{name:"Đã chi",value:actual,color:actualColor},
    ...(forecast?[{name:"Dự kiến",value:planned,color:plannedColor}]:[]),
    {name:"Ngân sách",value:limit,color:undefined}];
  const amount=<View style={{alignItems:"center",gap:space.xxs}}>
    <Text style={{fontSize:font.small,color:c.muted,textAlign:"center"}}>{label}</Text>
    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.65} style={{fontSize:font.total,letterSpacing:-1,fontWeight:"500",fontVariant:["tabular-nums"],color:over?c.danger:c.ink,width:"100%",textAlign:"center"}}>{money(Math.abs(remaining))}</Text>
  </View>;
  return <View accessible accessibilityLabel={`${label} ${money(Math.abs(remaining))}. Đã chi ${money(actual)}${forecast?", dự kiến "+money(planned):""}. Ngân sách ${money(limit)}.`} style={{alignItems:"center",gap:space.sm,paddingTop:space.sm,paddingBottom:space.sm}}>
    <View style={{width:"100%",maxWidth:300,aspectRatio:300/160,position:"relative"}}>
      <Svg width="100%" height="100%" viewBox="0 0 300 160" accessible={false} importantForAccessibility="no-hide-descendants">
        <Path d={arc(0,1)} fill="none" stroke={c.palette.soft} strokeWidth={18} strokeLinecap="round"/>
        {fractions.actual>0&&<Path d={arc(0,fractions.actual)} fill="none" stroke={actualColor} strokeWidth={18} strokeLinecap="round"/>}
        {fractions.forecast>0&&<Path d={arc(fractions.actual,fractions.actual+fractions.forecast)} fill="none" stroke={plannedColor} strokeWidth={18} strokeLinecap={fractions.actual===0?"round":"butt"}/>}
      </Svg>
      {!outside&&<View style={{position:"absolute",left:"13%",right:"13%",bottom:space.sm}}>{amount}</View>}
    </View>
    {outside&&<View style={{width:"100%"}}>{amount}</View>}
    <View style={{width:"100%",maxWidth:forecast?390:320,flexDirection:stack?"column":"row",gap:space.md,justifyContent:"space-between"}}>
      {totals.map(x=><View key={x.name} style={{flex:stack?undefined:1,minWidth:0,alignItems:"center",gap:space.xxs}}>
        <View style={{flexDirection:"row",alignItems:"center",gap:space.xs}}>
          {forecast&&x.color&&<View style={{width:8,height:8,borderRadius:radius.full,backgroundColor:x.color}}/>}
          <Text style={{fontSize:font.small,color:c.muted}}>{x.name}</Text>
        </View>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.65} style={{fontSize:font.body,fontWeight:"500",color:c.ink,fontVariant:["tabular-nums"],width:"100%",textAlign:"center"}}>{money(x.value)}</Text>
      </View>)}
    </View>
  </View>;
}
