import React from "react";
import Svg,{Circle,Path} from "react-native-svg";
import {View,useWindowDimensions} from "react-native";
import {Pressable} from "./Pressable";
import {AppText as Text} from "./Typography";
import { Icon, type IconName } from "./brand";
import {useTheme,font,space,radius} from "./theme";
import {budgetUsage} from "./budgetIdentity";
import {reportChartColors} from "./reportChartColors";

const currency = new Intl.NumberFormat("vi-VN");
const percent = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });
const money = (n:number) => currency.format(n) + " ₫";
const cardAmount = (n:number) => currency.format(n) + "\u00a0₫";
const cardTotalSize = 32;
const trillionVnd = 1_000_000_000_000;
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
export function CategoryBars({items,total,flow="chi"}:{items:CategoryDatum[];total:number;flow?:string}){
  const c=useTheme(),{width,fontScale}=useWindowDimensions();
  const compact=width/fontScale<350;
  const stackHeader=width/fontScale<300||(compact&&total>=1_000_000_000)||total>=trillionVnd;
  const ranked=items.filter(x=>x.amount>0).sort((a,b)=>b.amount-a.amount);
  const chartColors=reportChartColors(ranked.map(x=>x.id),c.chart);
  const size=compact?64:84,r=41,circ=2*Math.PI*r;
  let offset=0;
  return <View style={{backgroundColor:c.surface,borderRadius:radius.group,paddingHorizontal:space.md}}>
    {total>0&&<View style={{flexDirection:stackHeader?"column":"row",alignItems:stackHeader?"stretch":"center",gap:space.sm,paddingVertical:space.md}}>
      <View style={{flex:stackHeader?undefined:1,minWidth:0,gap:space.xxs}}>
        <Text style={{fontSize:font.label,color:c.muted}}>{"Tổng "+flow}</Text>
        <Text numberOfLines={1} adjustsFontSizeToFit style={{fontSize:compact?30:cardTotalSize,fontWeight:"600",color:c.ink,fontVariant:["tabular-nums"]}}>{cardAmount(total)}</Text>
      </View>
      <Svg width={size} height={size} viewBox="0 0 100 100" style={{alignSelf:stackHeader?"flex-end":"center"}} accessible={false} importantForAccessibility="no-hide-descendants">
        {ranked.map(x=>{
          const len=Math.min(circ,x.amount/total*circ),dash=Math.max(0,len-(ranked.length>1?1:0)),start=offset;
          offset+=len;
          return <Circle key={x.id} cx="50" cy="50" r={r} stroke={chartColors.get(x.id)} strokeWidth={16} fill="none" strokeDasharray={[dash,circ-dash]} strokeDashoffset={-start} rotation={-90} originX={50} originY={50}/>;
        })}
      </Svg>
    </View>}
    {ranked.map(x=>{
      const stack=width/fontScale<300||(compact&&x.amount>=1_000_000_000)||x.amount>=trillionVnd;
      return <Pressable accessibilityRole="button" accessibilityLabel={x.label+", "+money(x.amount)+", "+share(x.amount,total)} key={x.id} onPress={x.onPress}
        style={{minHeight:54,justifyContent:"center",paddingVertical:space.sm,borderTopWidth:.5,borderColor:c.border}}>
        <View style={{flexDirection:"row",alignItems:"center",gap:space.sm}}>
          <View style={{width:5,height:20,borderRadius:radius.full,backgroundColor:chartColors.get(x.id)}}/>
          <Icon name={x.icon} size={18}/>
          <View style={{flex:1,minWidth:0,flexDirection:stack?"column":"row",alignItems:stack?"stretch":"center",gap:space.xs}}>
            <Text style={{flex:stack?undefined:1,fontSize:font.body,fontWeight:"500",color:c.ink}}>{x.label}</Text>
            <View style={{maxWidth:stack?"100%":"48%"}}>
              <Text numberOfLines={1} adjustsFontSizeToFit style={{fontSize:font.body,fontWeight:"600",color:c.ink,textAlign:"right",fontVariant:["tabular-nums"]}}>{cardAmount(x.amount)}</Text>
              <Text style={{fontSize:font.small,color:c.muted,textAlign:"right"}}>{share(x.amount,total)}</Text>
            </View>
          </View>
          <Icon name="next" size={14} color={c.muted}/>
        </View>
      </Pressable>;
    })}
  </View>;
}
export function DayBars({values,labels,color}:{values:number[];labels:string[];color:string}){
 const c=useTheme(),max=Math.max(1,...values);
 // Labels are wider than a day's column, so they sit in their own row and may overlap empty neighbours.
 return <View style={{gap:space.xs}}>
  <View style={{height:130,flexDirection:"row",alignItems:"flex-end",gap:space.xxs,borderBottomWidth:1,borderColor:c.border}}>{values.map((v,i)=><View key={i} style={{flex:1,minWidth:0,height:"100%",justifyContent:"flex-end",alignItems:"center"}}>{v>0&&<View style={{width:"88%",height:Math.max(2,v/max*125),backgroundColor:color,borderTopLeftRadius:3,borderTopRightRadius:3}}/>}</View>)}</View>
  <View style={{flexDirection:"row",gap:space.xxs}}>{labels.map((label,i)=><View key={i} style={{flex:1,minWidth:0,alignItems:"center"}}><Text numberOfLines={1} style={{width:32,maxWidth:32,textAlign:"center",fontSize:font.small,color:c.muted}}>{label||" "}</Text></View>)}</View>
 </View>;
}

/** A half ring shows budget consumption, not a category distribution.
 * Numeric labels preserve meaning at zero and over limit. */
export function BudgetGauge({spent,limit,detail=false}:{spent:number;limit:number;detail?:boolean}) {
  const c=useTheme(),{width,fontScale}=useWindowDimensions();
  const {remaining,tone,label}=budgetUsage(spent,limit,detail?"detail":"overview");
  const used=limit>0?Math.min(1,Math.max(0,spent)/limit):0;
  // A 180° track; the consumption arc never exceeds the track.
  const R=128,X=150,Y=144,point=(fraction:number)=>{
    const angle=Math.PI*(1+fraction);return [X+R*Math.cos(angle),Y+R*Math.sin(angle)];
  };
  const arc=(start:number,end:number)=>{
    const [x1,y1]=point(start),[x2,y2]=point(end);
    return `M ${x1} ${y1} A ${R} ${R} 0 0 1 ${x2} ${y2}`;
  };
  const spentColor=c[tone];
  const stack=width/fontScale<295||(width/fontScale<440&&Math.max(spent,limit)>=trillionVnd);
  const outside=width/fontScale<320||fontScale>1.2||Math.abs(remaining)>=trillionVnd;
  const totals=[{name:"Đã chi",value:spent},{name:detail?"Ngân sách":"Ngân sách tổng",value:limit}];
  const amount=<View style={{alignItems:"center",gap:space.xxs}}>
    <Text style={{fontSize:font.label,color:c.muted,textAlign:"center"}}>{label}</Text>
    <Text numberOfLines={1} adjustsFontSizeToFit style={{fontSize:width<350?30:cardTotalSize,fontWeight:"600",fontVariant:["tabular-nums"],color:tone==="danger"?c.danger:c.ink,width:"100%",textAlign:"center"}}>{cardAmount(Math.abs(remaining))}</Text>
  </View>;
  return <View accessible accessibilityLabel={`${label}${remaining===0?"":" "+money(Math.abs(remaining))}. Đã chi ${money(spent)}. ${totals[1].name} ${money(limit)}.`}
    style={{alignItems:"center",gap:space.sm,padding:space.md,borderRadius:radius.group,backgroundColor:c.surface}}>
    <View style={{width:"100%",maxWidth:300,aspectRatio:300/160,position:"relative"}}>
      <Svg width="100%" height="100%" viewBox="0 0 300 160" accessible={false} importantForAccessibility="no-hide-descendants">
        <Path d={arc(0,1)} fill="none" stroke={c.palette.soft} strokeWidth={18} strokeLinecap="round"/>
        {used>0&&<Path d={arc(0,used)} fill="none" stroke={spentColor} strokeWidth={18} strokeLinecap="round"/>}
      </Svg>
      {!outside&&<View style={{position:"absolute",left:"13%",right:"13%",bottom:space.xs}}>{amount}</View>}
    </View>
    {outside&&<View style={{width:"100%"}}>{amount}</View>}
    <View style={{width:"100%",maxWidth:320,flexDirection:stack?"column":"row",gap:space.md,borderTopWidth:.5,borderColor:c.border,paddingTop:space.sm}}>
      {totals.map((x,i)=>{
        const textAlign=i===0||stack?"left":"right";
        return <View key={x.name} style={{flex:stack?undefined:1,minWidth:0,gap:space.xxs}}>
          <Text style={{fontSize:font.label,color:c.muted,textAlign}}>{x.name}</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit style={{fontSize:font.body,fontWeight:"600",color:c.ink,fontVariant:["tabular-nums"],textAlign}}>{cardAmount(x.value)}</Text>
        </View>;
      })}
    </View>
  </View>;
}
