import React from "react";
import { View,  ActivityIndicator, ViewStyle, useWindowDimensions } from "react-native";
import {AppText as Text} from "./Typography";
import Svg, { Path, Circle, G } from "react-native-svg";
import softIcons from "../assets/brand/soft-icons.json";
import illustrations from "../assets/brand/illustrations.json";
import identity from "../assets/brand/identity.json";
import { useTheme } from "./theme";

export type IconName = keyof typeof softIcons;
const iconSpecs: Record<IconName,string> = softIcons;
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
export function Wordmark({size=29,mark=false,label="Nummivio",header=false}: {size?: number;mark?:boolean;label?:string;header?:boolean}) {
  const c=useTheme();
  return <View accessibilityLabel={label} accessibilityRole={header?"header":undefined} accessible style={{flexDirection:"row",alignItems:"center",gap:5,flexShrink:1}}>
    {mark&&<BrandMark size={size+6}/>}
    <Svg width={wordWidth*size/36} height={size} viewBox={identity.wordmarkViewBox} accessible={false}>
      {word.map(([x,d],i)=><G key={i} x={x}><Path d={d} fill={c.ink} fillRule="evenodd"/></G>)}
    </Svg>
  </View>;
}
/**
 * Nummivio Soft Ink: the original Clarity 02 stroke family, refined for
 * round silhouettes and equal optical weight. One 24dp drawing grid, round
 * caps/joins, no mixed fills. Accent is reserved for the selected UI state.
 */
export function Icon({name,size=24,color}:{name:IconName;size?:number;color?:string}) {
  const c=useTheme();
  const d=iconSpecs[name]||iconSpecs.other;
  return <Svg accessible={false} width={size} height={size} viewBox="0 0 24 24">
    <Path d={d} fill="none" stroke={color||c.ink} strokeWidth={1.65} strokeLinecap="round" strokeLinejoin="round"/>
  </Svg>;
}
export function Illustration({name,width=200}:{name:IllustrationName;width?:number}) {
  const c=useTheme();
  return <Svg accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" width={width} height={width*160/256} viewBox="0 0 256 160">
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
// All coordinates and individual opacities below come from the approved
// Clarity 02 backgrounds/ SVGs. The opaque paper rectangle is intentionally
// omitted so the parent owns the surface. Keep data text in the foreground.
const ringRadii=[56,85,114,143,172,201] as const;
const ledgerLines=[32,64,96,128,160,192,224,256,288,320] as const;
export type BrandMotifName = "contours"|"rings"|"ledger";
/** Place before content, in a naturally sized parent with overflow:hidden.
 * style adjusts the decorative bounds; opacity controls only this background.
 */
export function BrandMotif({name,opacity=.58,style}:{name:BrandMotifName;opacity?:number;style?:ViewStyle}) {
  const c=useTheme();
  return <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={[{position:"absolute",left:0,right:0,top:0,bottom:0,overflow:"hidden"},style,{opacity:Math.min(1,Math.max(0,opacity))}]}>
    <Svg accessible={false} width="100%" height="100%" viewBox="0 0 360 320" preserveAspectRatio={name==="contours"?"xMaxYMid slice":"xMaxYMax slice"}>
      {name==="contours"&&contours.map((d,i)=><Path key={i} d={d} stroke={c.palette.line} fill="none" strokeWidth={1.2}/>)}
      {name==="rings"&&<>
        {ringRadii.map(r=><Circle key={r} cx={358} cy={316} r={r} stroke={c.palette.line} fill="none" strokeWidth={1.1} opacity={.83}/>)}
        <Circle cx={300} cy={254} r={5} fill={c.palette.dot} opacity={.65}/>
      </>}
      {name==="ledger"&&<>
        {ledgerLines.map(y=><Path key={y} d={"M0 "+y+"h360"} stroke={c.palette.line} fill="none" strokeWidth={1.1} opacity={.58}/>)}
        <Path d="M284 320V270q0-35 34-35t34 35v50" stroke={c.palette.line} strokeWidth={1.5} fill="none"/>
      </>}
    </Svg>
  </View>;
}
export function Contours() { return <BrandMotif name="contours"/>; }
export function StateArt({name,title,description,compact=false}:{name:IllustrationName;title:string;description?:string;compact?:boolean}) {
  const c=useTheme(),{width}=useWindowDimensions();
  return <View style={{alignItems:"center",paddingVertical:compact?16:32,gap:10}}>
    <Illustration name={name} width={Math.min(compact?172:208,width-48)}/>
    <Text accessibilityRole="header" style={{fontSize:17,fontWeight:"600",color:c.ink,textAlign:"center"}}>{title}</Text>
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
/** Curated wallet glyphs; shared by settings, editor and wallet rows. */
export const walletIconChoices: ReadonlyArray<{name:IconName;label:string}> = [
  {name:"wallet",label:"Ví"},
  {name:"cash",label:"Tiền mặt"},
  {name:"bank",label:"Ngân hàng"},
  {name:"ewallet",label:"Ví điện tử"},
  {name:"savings",label:"Tiết kiệm"},
  {name:"card",label:"Thẻ"},
  {name:"work",label:"Công việc"},
  {name:"investment",label:"Đầu tư"},
  {name:"housing",label:"Nhà cửa"},
  {name:"shopping",label:"Mua sắm"},
  {name:"market",label:"Đi chợ"},
  {name:"travel",label:"Du lịch"},
  {name:"transport",label:"Ô tô"},
  {name:"motorbike",label:"Xe máy"},
  {name:"gift",label:"Quà tặng"},
  {name:"family",label:"Gia đình"},
  {name:"education",label:"Học tập"},
  {name:"health",label:"Sức khỏe"},
  {name:"fitness",label:"Thể thao"},
  {name:"utilities",label:"Hóa đơn"},
];
export function walletIcon(type:string,raw?:string|null):IconName {
  if(raw && Object.prototype.hasOwnProperty.call(iconSpecs,raw)) return raw as IconName;
  return ({CASH:"cash",BANK:"bank",E_WALLET:"ewallet",SAVINGS:"savings",OTHER:"wallet",CREDIT_CARD:"card"} as Record<string,IconName>)[type] || "wallet";
}
function normalized(name:string) {
  return name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/đ/g,"d");
}
const categoryRules:[RegExp,IconName][]=[
  [/ca phe|coffee|tra sua/,"coffee"],
  [/di cho|sieu thi|grocer|market/,"market"],
  [/xe may|xang xe|motorcycle|motorbike/,"motorbike"],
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
  // Explicit stored child glyphs are intentional (e.g. motorbike under transport).
  // Only fall back to label heuristics for old emoji or unknown glyph identifiers.
  if(raw && Object.prototype.hasOwnProperty.call(iconSpecs,raw)) return raw as IconName;
  const n=normalized(name);
  const rule=categoryRules.find(([re])=>re.test(n));
  if(rule)return rule[1];
  return type==="INCOME"?"income":"expense";
}
