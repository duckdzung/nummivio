import React from "react";
import {StyleSheet,View} from "react-native";
import {Pressable} from "./Pressable";
import {Icon,Wordmark,type IconName} from "./brand";
import {Words} from "./LedgerUI";
import {Btn} from "./components";
import {sidebarWidth} from "./layout";
import {useTheme,font,space,radius} from "./theme";

type Item={key:string;icon:IconName;label:string};
export function DesktopNav({items,selected,onSelect,addLabel,addDisabled,onAdd,settings,onSettings,onRefresh,refreshing,disabled}:{
  items:readonly Item[];selected:string;onSelect:(key:string)=>void;addLabel:string;addDisabled:boolean;onAdd:()=>void;
  settings:boolean;onSettings:()=>void;onRefresh:()=>void;refreshing:boolean;disabled:boolean;
}){
  const c=useTheme();
  const row=(label:string,icon:IconName,go:()=>void,active=false,role:"tab"|"button"="button",off=false)=><Pressable key={label} accessibilityRole={role} accessibilityLabel={label} accessibilityState={{selected:role==="tab"||active?active:undefined,disabled:disabled||off}} disabled={disabled||off} onPress={go}
    style={({pressed})=>({flexDirection:"row",alignItems:"center",gap:space.md,minHeight:44,paddingHorizontal:12,borderRadius:radius.control,backgroundColor:active?c.highlight:"transparent",opacity:pressed?.65:1})}>
    <Icon name={icon} size={21} color={active?c.ink:c.muted}/><Words size={font.label} weight={active?"600":"500"} muted={!active}>{label}</Words>
  </Pressable>;
  return <View role="navigation" aria-label="Điều hướng chính" style={{width:sidebarWidth,paddingHorizontal:14,paddingTop:18,paddingBottom:14,gap:space.xl,borderRightWidth:StyleSheet.hairlineWidth,borderColor:c.border,backgroundColor:c.bg,opacity:disabled?.5:1}}>
    <View style={{paddingHorizontal:10}}><Wordmark size={26}/></View>
    <Btn primary icon="plus" title={addLabel} disabled={disabled||addDisabled} onPress={onAdd}/>
    <View accessibilityRole="tablist" style={{gap:space.xs}}>{items.map(x=>row(x.label,x.icon,()=>onSelect(x.key),!settings&&x.key===selected,"tab"))}</View>
    <View style={{flex:1}}/>
    <View style={{gap:space.xs}}>{row("Tải lại dữ liệu","refresh",onRefresh,false,"button",refreshing)}{row("Cài đặt","settings",onSettings,settings)}</View>
  </View>;
}
