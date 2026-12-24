import React from "react";
import { View, Text, ActivityIndicator, ViewStyle } from "react-native";
import Svg, { Path, Circle, G } from "react-native-svg";
import icons from "../assets/brand/icons.json";
import illustrations from "../assets/brand/illustrations.json";
import identity from "../assets/brand/identity.json";
import { useTheme } from "./theme";

export type IconName = keyof typeof icons;
export type IllustrationName = keyof typeof illustrations;
type PaletteToken = keyof ReturnType<typeof useTheme>["palette"];
type SceneLayer = [string,PaletteToken,PaletteToken,number,string?];
const word = identity.word as [number,string][];
const wordWidth = Number(identity.wordmarkViewBox.split(" ")[2]);
export function BrandMark({ size = 40, color, dot }: { size?:number; color?:string; dot?:string }) {
  const c = useTheme();
  return <Svg width={size} height={size} viewBox={identity.markViewBox} accessible={false}>
    <Path d={identity.mark} fill={color || c.ink}/>
    <Circle cx={identity.dot[0]} cy={identity.dot[1]} r={identity.dot[2]} fill={dot || c.dot}/>
  </Svg>;
}
export function Wordmark({size=29}: {size?: number}) {
  const c=useTheme();
  return <View accessibilityLabel="Nummivio" accessible style={{flexDirection:"row",alignItems:"center",gap:5,flexShrink:1}}>
    <BrandMark size={size+6}/>
    <Svg width={wordWidth*size/36} height={size} viewBox={identity.wordmarkViewBox} accessible={false}>
      {word.map(([x,d],i)=><G key={i} x={x}><Path d={d} fill={c.ink} fillRule="evenodd"/></G>)}
    </Svg>
  </View>;
}
export function Icon({name,size=24,color}:{name:IconName;size?:number;color?:string}) {
  const c=useTheme();
  return <Svg accessible={false} width={size} height={size} viewBox="0 0 24 24">
    <Path d={icons[name]} fill="none" stroke={color || c.ink} strokeWidth={1.65} strokeLinecap="round" strokeLinejoin="round"/>
  </Svg>;
}
export function Illustration({name,width=200}:{name:IllustrationName;width?:number}) {
  const c=useTheme();
  return <Svg accessible={false} width={width} height={width*160/256} viewBox="0 0 256 160">
    {(illustrations[name] as unknown as SceneLayer[]).map(([d,fill,stroke,w,transform],i)=>
      <Path key={i} d={d} fill={c.palette[fill]} stroke={c.palette[stroke]} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" transform={transform}/>)}
  </Svg>;
}
// Exact approved motif geometry; transparent in app so the parent sets the surface.
const contours = [
 "M173 355c-34-94 64-129 33-210-14-39-2-90 87-163",
 "M193 359c-34-92 69-129 36-212-17-40-2-91 86-163",
 "M216 362c-29-87 70-133 35-217-13-32 2-86 89-163",
 "M239 365c-27-80 70-133 36-219-11-32 5-86 89-162",
 "M263 366c-19-77 71-130 39-222-12-33 7-88 85-156",
];
export function Contours() {
  const c=useTheme();
  return <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={{position:"absolute",left:0,right:0,top:0,bottom:0}}>
    <Svg width="100%" height="100%" viewBox="0 0 360 320" preserveAspectRatio="xMidYMid slice">
      {contours.map((d,i)=><Path key={i} d={d} stroke={c.palette.line} strokeOpacity={.58} fill="none" strokeWidth={1.2}/>)}
    </Svg>
  </View>;
}
export function StateArt({name,title,description,compact=false}:{name:IllustrationName;title:string;description?:string;compact?:boolean}) {
  const c=useTheme();
  return <View style={{alignItems:"center",paddingVertical:compact?8:15,gap:5}}>
    <Illustration name={name} width={compact?150:200}/>
    <Text accessibilityRole="header" style={{fontSize:17,fontWeight:"700",color:c.ink,textAlign:"center"}}>{title}</Text>
    {!!description&&<Text style={{fontSize:13,color:c.muted,textAlign:"center",lineHeight:19,maxWidth:255}}>{description}</Text>}
  </View>;
}
export function BrandLoading() {
  const c=useTheme();
  return <View accessible accessibilityLabel="Đang tải dữ liệu" accessibilityRole="progressbar" accessibilityLiveRegion="polite" style={{padding:24,gap:10,alignItems:"center",justifyContent:"center"}}>
    <Illustration name="loading" width={160}/>
    <ActivityIndicator color={c.ink}/><Text style={{color:c.muted,fontSize:13}}>Đang tải…</Text>
  </View>;
}
export function IconBadge({name,highlight=false,size=40,style}:{name:IconName;highlight?:boolean;size?:number;style?:ViewStyle}) {
  const c=useTheme();
  return <View accessible={false} style={[{width:size,height:size,borderRadius:Math.round(size*.33),backgroundColor:highlight?c.highlight:c.surface,alignItems:"center",justifyContent:"center"},style]}>
    <Icon name={name} size={Math.round(size*.55)}/>
  </View>;
}
export function walletIcon(type:string):IconName {
  return ({CASH:"cash",BANK:"bank",E_WALLET:"ewallet",SAVINGS:"savings",OTHER:"wallet"} as Record<string,IconName>)[type] || "wallet";
}
function normalized(name:string) {
  return name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/đ/g,"d");
}
const categoryRules:[RegExp,IconName][]=[
  [/ca phe|coffee|tra sua/,"coffee"],
  [/an uong|thuc pham|nha hang|food|grocer|an sang|an trua|an toi/,"food"],
  [/di chuyen|xang|xe |transport|commute/,"transport"],
  [/quan ao|clothing|thoi trang/,"clothing"],
  [/mua sam|shopping/,"shopping"],
  [/nha o|thue nha|housing|rent/,"housing"],
  [/dien nuoc|hoa don|utility/,"utilities"],
  [/suc khoe|y te|health|thuoc/,"health"],
  [/giao duc|hoc tap|education|hoc phi/,"education"],
  [/giai tri|entertainment/,"entertainment"],
  [/du lich|travel/,"travel"],[/qua tang|gift|qua /,"gift"],
  [/thu cung|pet/,"pet"],[/gia dinh|family/,"family"],
  [/bao hiem|insurance/,"insurance"],[/thue thu nhap|tax/,"tax"],
  [/dau tu|invest|co tuc/,"investment"],[/luong|salary|thu nhap|thuong/,"salary"],
  [/dang ky|subscription/,"subscriptions"],[/dien thoai|phone/,"phone"],
  [/the thao|fitness/,"fitness"],[/cong viec|work/,"work"],
  [/tiet kiem|savings/,"savings"],[/khac|other/,"other"],
];
export function categoryIcon(name:string,type:string,raw?:string):IconName {
  if(type==="TRANSFER")return "transfer";
  if(type==="ADJUSTMENT")return "adjustment";
  const n=normalized(name);
  // Semantic labels keep legacy emoji-based records and categories readable.
  const rule=categoryRules.find(([re])=>re.test(n));
  if(rule)return rule[1];
  if(raw && Object.prototype.hasOwnProperty.call(icons,raw)) return raw as IconName;
  return type==="INCOME"?"income":"expense";
}
