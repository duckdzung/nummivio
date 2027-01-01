import React from "react";
import {View,useWindowDimensions} from "react-native";
import {Pressable} from "./Pressable";
import {AppText as Text} from "./Typography";
import {Icon} from "./brand";
import {useTheme,font,space,radius} from "./theme";
import {budgetPercent,budgetUsage} from "./budgetIdentity";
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

function Bar({amount,total,color,height=4}:{amount:number;total:number;color:string;height?:number}){
  const c=useTheme(), width=total>0?Math.max(0,Math.min(100,100*amount/total)):0;
  return <View accessible={false} importantForAccessibility="no-hide-descendants" style={{height,borderRadius:radius.full,backgroundColor:c.border,overflow:"hidden"}}>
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
type CategoryDatum = {id:string;label:string;amount:number;onPress:()=>void};

/** Show independent category totals only. Parent and its children should not
 * share one breakdown; the caller supplies one hierarchy level at a time. */
export function CategoryBars({items,total,flow,grouping}:{items:CategoryDatum[];total:number;flow:string;grouping?:React.ReactNode}){
  const c=useTheme(),{width,fontScale}=useWindowDimensions();
  const ranked=items.filter(x=>x.amount>0).sort((a,b)=>b.amount-a.amount);
  const chartColors=reportChartColors(ranked.map(x=>x.id),c.chart);
  return <View style={{backgroundColor:c.surface,borderRadius:radius.group,paddingHorizontal:space.md}}>
    <View style={{paddingTop:grouping?0:space.md,paddingBottom:space.md}}>
      <View style={{flexDirection:"row",flexWrap:"wrap",alignItems:"center",justifyContent:"space-between",columnGap:space.sm}}>
        <Text style={{fontSize:font.label,color:c.muted}}>{"Tổng "+flow}</Text>
        {grouping}
      </View>
      <Text numberOfLines={1} adjustsFontSizeToFit style={{fontSize:width<350?30:cardTotalSize,fontWeight:"600",color:c.ink,fontVariant:["tabular-nums"]}}>{cardAmount(total)}</Text>
    </View>
    {ranked.map(x=>{
      const stack=width/fontScale<300||(width/fontScale<350&&x.amount>=1_000_000_000)||x.amount>=trillionVnd;
      const pct=share(x.amount,total);
      return <Pressable accessibilityRole="button" accessibilityLabel={x.label+", "+money(x.amount)+", "+pct} key={x.id} onPress={x.onPress}
         style={{minHeight:54,justifyContent:"center",paddingVertical:space.sm,borderTopWidth:.5,borderColor:c.border}}>
        <View style={{flexDirection:"row",alignItems:"flex-start",gap:space.xs}}>
          <View style={{flex:1,minWidth:0,gap:space.xxs}}>
            <View style={{flexDirection:stack?"column":"row",alignItems:stack?"stretch":"baseline",gap:space.xs}}>
              <Text style={{flex:stack?undefined:1,fontSize:font.body,fontWeight:"500",color:c.ink}}>{x.label}</Text>
              <Text numberOfLines={1} adjustsFontSizeToFit style={{maxWidth:stack?"100%":"52%",fontSize:font.body,fontWeight:"600",color:c.ink,textAlign:"right",fontVariant:["tabular-nums"]}}>{cardAmount(x.amount)}</Text>
            </View>
            <View style={{flexDirection:"row",justifyContent:"space-between",alignItems:"center",gap:space.xs}}>
              <View style={{width:"56%"}}><Bar amount={x.amount} total={total} color={chartColors.get(x.id)??c.action}/></View>
              <Text style={{flexShrink:1,fontSize:font.small,color:c.muted,textAlign:"right",fontVariant:["tabular-nums"]}}>{pct}</Text>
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

export function BudgetSummary({spent,limit,detail=false}:{spent:number;limit:number;detail?:boolean}) {
  const c=useTheme(),{width,fontScale}=useWindowDimensions();
  const {remaining,tone,label}=budgetUsage(spent,limit,detail?"detail":"overview");
  const pct=budgetPercent(spent,limit);
  const spentColor=c[tone];
  const stack=width/fontScale<295||(width/fontScale<440&&Math.max(spent,limit)>=trillionVnd);
  const limitLabel=detail?"Ngân sách":"Ngân sách tổng";
  const totals=[{name:`Đã chi (${pct})`,value:spent},{name:limitLabel,value:limit}];
  return <View accessible accessibilityLabel={`${label}${remaining===0?"":" "+money(Math.abs(remaining))}. Đã chi ${money(spent)}, ${pct} hạn mức. ${limitLabel} ${money(limit)}.`}
    style={{padding:space.md,borderRadius:radius.group,backgroundColor:c.surface}}>
    <View style={{gap:space.xxs,marginBottom:space.lg}}>
      <Text style={{fontSize:remaining===0?font.title:font.label,fontWeight:remaining===0?"600":"400",color:tone==="positive"?c.muted:spentColor}}>{label}</Text>
      {remaining!==0&&<Text numberOfLines={1} adjustsFontSizeToFit style={{fontSize:width<350?30:cardTotalSize,fontWeight:"600",fontVariant:["tabular-nums"],color:tone==="danger"?c.danger:c.ink}}>{cardAmount(Math.abs(remaining))}</Text>}
    </View>
    <View style={{flexDirection:stack?"column":"row",gap:space.md,marginBottom:space.sm}}>
      {totals.map((x,i)=>{
        const textAlign=i===0||stack?"left":"right";
        return <View key={x.name} style={{flex:stack?undefined:1,minWidth:0,gap:space.xxs}}>
          <Text style={{fontSize:font.label,color:c.muted,textAlign}}>{x.name}</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit style={{fontSize:font.body,fontWeight:"600",color:c.ink,fontVariant:["tabular-nums"],textAlign}}>{cardAmount(x.value)}</Text>
        </View>;
      })}
    </View>
    <Bar amount={spent} total={limit} color={spentColor} height={8}/>
  </View>;
}
