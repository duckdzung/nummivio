import React from "react";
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
export function CategoryBars({items,total}:{items:CategoryDatum[];total:number}){
  const c=useTheme(),{width,fontScale}=useWindowDimensions();
  const stack=width/fontScale<340;
  const sum=Number(total);
  const ranked=[...items].filter(x=>Number(x.amount)>0).sort((a,b)=>Number(b.amount)-Number(a.amount)||a.label.localeCompare(b.label,"vi"));
  return <View>{ranked.map(x=>{
    const n=Number(x.amount),p=share(n,sum);
    return <Pressable key={x.id} accessibilityRole="button"
      accessibilityLabel={x.label+", "+signed(-n)+(sum>0?", "+p+" tổng chi":"")}
      accessibilityHint="Xem chi tiết khoản chi theo danh mục"
      onPress={x.onPress}
      style={({pressed})=>({minHeight:54,paddingVertical:10,gap:7,opacity:pressed?.62:1})}>
      <View style={{flexDirection:"row",alignItems:"flex-start",gap:9}}>
        <View style={{paddingTop:2}}><Icon name={x.icon} size={20}/></View>
        <View style={{flex:1,gap:5}}>
          <View style={{flexDirection:stack?"column":"row",alignItems:stack?"stretch":"flex-start",justifyContent:"space-between",gap:8}}>
            <Text style={{fontSize:16,fontWeight:"400",color:c.ink,flex:stack?undefined:1}}>{x.label}</Text>
            <Text style={{fontSize:16,fontWeight:"500",fontVariant:["tabular-nums"],color:c.ink,textAlign:stack?"left":"right",maxWidth:stack?"100%":"57%"}}>{signed(-n)}</Text>
          </View>
          {sum>0&&<View style={{flexDirection:"row",alignItems:"center",gap:9}}><View style={{flex:1}}><Bar amount={n} total={sum} color={c.ink}/></View><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.8} style={{fontSize:12,color:c.muted,fontVariant:["tabular-nums"],minWidth:Math.max(54,54*fontScale),maxWidth:"42%",textAlign:"right",flexShrink:0}}>{p}</Text></View>}
        </View>
        <View style={{paddingTop:3}}><Icon name="next" size={16} color={c.muted}/></View>
      </View>
    </Pressable>;
  })}</View>;
}

