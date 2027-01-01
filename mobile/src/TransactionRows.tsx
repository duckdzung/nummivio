import React from "react";
import {View,StyleSheet,useWindowDimensions} from "react-native";
import {Pressable} from "./Pressable";
import {AppText as Text} from "./Typography";
import {Words} from "./LedgerUI";
import {useTheme,font,space} from "./theme";
import {Icon,categoryIcon} from "./brand";
import {money,kindNames,shortDate,walletPath,txAmount,groupDays,dayName,isoLocal,signed,type Tx,type Index} from "./ledger";
export function EntryRow({entry:t,index:i,open,wallet,reorderHint}:{entry:Tx;index:Index;open?:()=>void;wallet?:string;reorderHint?:boolean}){
  const c=useTheme(),{width,fontScale}=useWindowDimensions(),cat=t.categoryId?i.cats.get(t.categoryId):undefined;
  const note=t.note?.trim(),title=cat?.name||kindNames[t.type],path=i.path(t.categoryId),w=walletPath(t,i);
  const category=note&&note.toLocaleLowerCase("vi")!==title.toLocaleLowerCase("vi")?note:undefined;
  const walletLabel=w;
  const display=txAmount(t,wallet), stack=fontScale>=1.3||width/fontScale<310||display.length>19;
  const style={flexDirection:"row" as const,alignItems:"flex-start" as const,gap:space.md,minHeight:60};
  const content=<>
    <View style={{width:26,alignItems:"center",paddingTop:13}}><Icon name={categoryIcon(cat?.name||"",t.type,cat?.icon)} size={22}/></View>
    <View style={{flex:1,minHeight:60,paddingVertical:8,justifyContent:"center",flexDirection:stack?"column":"row",alignItems:stack?"stretch":"flex-start",gap:stack?4:10}}>
      <View style={{flex:stack?undefined:1,minWidth:0,gap:space.xs}}>
        <Words size={font.body} weight="500" numberOfLines={stack?4:3}>{title}</Words>
        {!!category&&<Words size={font.small} muted numberOfLines={2}>{category}</Words>}
      </View>
      <View style={{maxWidth:stack?"100%":"48%",alignSelf:stack?"flex-end":"flex-start",alignItems:"flex-end",gap:space.xs}}>
        <Text style={{fontWeight:"500",fontVariant:["tabular-nums"],fontSize:font.body,color:t.type==="INCOME"?c.income:t.type==="EXPENSE"?c.expense:t.type==="TRANSFER"?c.transfer:c.ink,textAlign:"right"}}>{display}</Text>
        {!!walletLabel&&<Words size={font.small} muted numberOfLines={2} style={{textAlign:"right"}}>{walletLabel}</Words>}
      </View>
    </View>
  </>;
  return open?<Pressable accessibilityRole="button" accessibilityLabel={[title,category,display,path,w,shortDate(t.date,true)].filter(Boolean).join(", ")}
    accessibilityHint={reorderHint?"Mở chi tiết hoặc nhấn giữ để kéo trong ngày":"Mở chi tiết giao dịch"} onPress={open}
    style={({pressed})=>({...style,opacity:pressed?.65:1})}>{content}</Pressable>:<View style={style}>{content}</View>;
}
export type Group=ReturnType<typeof groupDays>[number];
export function DayTitle({g}:{g:Group}){
 const c=useTheme(),name=dayName(g.title),today=isoLocal(),transfersOnly=g.data.every(t=>t.type==="TRANSFER");return <View style={{flexDirection:"row",alignItems:"baseline",justifyContent:"space-between",gap:space.sm,paddingTop:12,paddingBottom:2}}><Words size={font.small} muted weight="500" style={{flex:1}}>{name?name+" · ":""}{shortDate(g.title,g.title.slice(0,4)!==today.slice(0,4))}</Words>{g.data.length>1&&<Words size={font.small} muted weight="500">{g.net===0&&transfersOnly?"Chỉ chuyển ví":signed(g.net)}</Words>}</View>;
}
/** Days are separated by their heading and a hairline, so more of the ledger fits on screen. */
export function DayFooter(){const c=useTheme();return <View style={{height:StyleSheet.hairlineWidth,backgroundColor:c.border,marginTop:4}}/>}
export function DayGroup({g,index,wallet,open}:{g:Group;index:Index;wallet?:string;open:(tx:Tx)=>void}){return <View><DayTitle g={g}/>{g.data.map(t=><EntryRow key={t.id} entry={t} index={index} wallet={wallet} open={()=>open(t)}/>)}<DayFooter/></View>}
