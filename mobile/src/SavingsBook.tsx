import React from "react";
import {View,useWindowDimensions} from "react-native";
import Svg,{Ellipse} from "react-native-svg";
import {Icon,walletIcon} from "./brand";
import {Words,Rule} from "./LedgerUI";
import {AppText as Text} from "./Typography";
import {font,radius,space,useTheme} from "./theme";
import {money,projectedInterest,shortDate,termStatus,type Wallet} from "./ledger";

export const annualRate=(bps:number)=>String(bps/100).replace(".",",")+"%/năm";

function Figure({label,value,interest=false,right=interest}:{label:string;value:string;interest?:boolean;right?:boolean}){
  const c=useTheme();
  return <View style={{gap:space.xs,maxWidth:"100%",alignItems:right?"flex-end":"flex-start"}}>
    <Words muted size={font.small}>{label}</Words>
    <Words weight="600" size={interest?font.section:font.body} style={{color:interest?c.positive:c.ink,fontVariant:["tabular-nums"]}}>{value}</Words>
  </View>;
}

type Deposit=Pick<Wallet,"principal"|"rateBps"|"termMonths"|"maturityDate"|"actualInterest">;

export function SavingsEstimate({deposit,preview=false}:{deposit:Deposit;preview?:boolean}){
  const c=useTheme(),{rateBps,termMonths,maturityDate}=deposit;
  const interest=deposit.actualInterest??(rateBps!=null&&termMonths&&deposit.principal?projectedInterest(deposit):null);
  if(!preview&&rateBps==null)return null;
  return <View accessibilityLiveRegion={preview?"polite":"none"} style={{flexDirection:"row",flexWrap:"wrap",justifyContent:"space-between",gap:space.sm,
    ...(preview?{backgroundColor:c.highlight,borderRadius:radius.control,padding:space.md}:{})}}>
    {preview&&maturityDate?<Figure label="Đáo hạn" value={shortDate(maturityDate,true)}/>:rateBps!=null&&<Figure label="Lãi suất" value={annualRate(rateBps)}/>}
    {interest!=null&&<Figure label={deposit.actualInterest!=null?"Lãi thực nhận":"Lãi dự kiến"} value={money(interest).replace(" ","\u00a0")} interest/>}
    {interest!=null&&deposit.principal!=null&&<View style={{width:"100%",flexDirection:"row",flexWrap:"wrap",justifyContent:"space-between",alignItems:"center"}}>
      <Words size={font.small} muted>{deposit.actualInterest!=null?"Gốc và lãi":"Tổng dự kiến"}</Words>
      <Words weight="600">{money(deposit.principal+interest)}</Words>
    </View>}
  </View>;
}

export function SavingsBook({wallet}:{wallet:Wallet}){
  const c=useTheme(),{bankName,principal,closedDate,startDate,maturityDate,termMonths,rateBps}=wallet;
  const {width,fontScale}=useWindowDimensions(),compact=width/fontScale<365;
  const dates=!!(startDate||maturityDate||termMonths);
  const term=termMonths!=null&&<View style={{flexDirection:"row",alignItems:"center",flexGrow:1,gap:space.xs}}>
    <View style={{height:1,flex:1,backgroundColor:c.line}}/>
    <Words size={font.small} weight="600" style={{color:c.action}}>{termMonths+" tháng"}</Words>
    <View style={{height:1,flex:1,backgroundColor:c.line}}/>
  </View>;
  return <View style={{borderRadius:radius.group,overflow:"hidden",backgroundColor:c.surface,marginVertical:space.sm}}>
    <View style={{backgroundColor:c.highlight,padding:space.lg,gap:space.xs,overflow:"hidden"}}>
      <View pointerEvents="none" aria-hidden style={{position:"absolute",top:-82,right:-88,opacity:.2}}>
        <Svg width={212} height={212} viewBox="-106 -106 212 212">
          {Array.from({length:30},(_,i)=><Ellipse key={i} rx={103} ry={46} rotation={i*6} fill="none" stroke={c.action} strokeWidth={.8}/>)}
        </Svg>
      </View>
      <View style={{flexDirection:"row",alignItems:"center",gap:space.sm,marginBottom:space.md}}>
        <Icon name={walletIcon(wallet.type,wallet.icon)} size={22}/>
        <Words weight="600" style={{flexShrink:1}}>{bankName||"Sổ tiết kiệm"}</Words>
      </View>
      <Words size={font.small}>Tiền gốc</Words>
      <Text numberOfLines={1} adjustsFontSizeToFit style={{color:c.ink,fontSize:font.total,fontWeight:"600",letterSpacing:-1,fontVariant:["tabular-nums"]}}>{money(principal??wallet.balance)}</Text>
      {maturityDate&&<Words size={font.small} weight="600">{closedDate?"Đã kết thúc ngày "+shortDate(closedDate,true):termStatus(maturityDate)}</Words>}
    </View>
    {(rateBps!=null||dates)&&<View style={{padding:space.lg,gap:space.md}}>
      <SavingsEstimate deposit={wallet}/>
      {compact&&term?term:rateBps!=null&&dates&&<Rule/>}
      {(startDate||maturityDate||(!compact&&term))&&<View style={{flexDirection:"row",flexWrap:"wrap",justifyContent:"space-between",alignItems:"center",gap:space.sm}}>
        {!!startDate&&<Figure label="Ngày gửi" value={shortDate(startDate,true)}/>}
        {!compact&&term}
        {!!maturityDate&&<Figure label="Đáo hạn" value={shortDate(maturityDate,true)} right/>}
      </View>}
    </View>}
  </View>;
}
