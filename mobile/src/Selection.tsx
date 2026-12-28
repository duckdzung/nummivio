import React,{useRef,useState,useEffect,useCallback} from "react";
import {View,ScrollView,StyleSheet,Keyboard,useWindowDimensions} from "react-native";
import {Pressable} from "./Pressable";
import {useSafeAreaInsets} from "react-native-safe-area-context";
import {Icon,type IconName} from "./brand";
import {Words,ActionRow,BottomSheet,SearchBox,ModalLayer,restoreFocus} from "./LedgerUI";
import {MotionSurface} from "./motion";
import {useTheme,font,space,radius} from "./theme";
import {normalizeSearch} from "./ledger";

export type SelectOption={id:string;title:string;meta?:string;icon?:IconName;disabled?:boolean};
type Anchor={x:number;y:number;width:number;height:number};
export function menuPlacement(anchor:Anchor,viewport:{width:number;height:number},contentHeight:number,insets:{top:number;bottom:number}){
 const margin=12,top=insets.top+margin,bottom=viewport.height-insets.bottom-margin;
 const width=Math.min(Math.max(anchor.width,184),viewport.width-margin*2);
 const x=Math.max(margin,Math.min(anchor.x,viewport.width-width-margin));
 const below=Math.max(0,bottom-anchor.y-anchor.height-4),above=Math.max(0,anchor.y-top-4);
 const opensAbove=below<contentHeight&&above>below;
 const height=Math.min(contentHeight,opensAbove?above:below);
 return {left:x,top:Math.max(top,opensAbove?anchor.y-height-4:anchor.y+anchor.height+4),width,height,opensAbove};
}
export function SelectionSheet({title,choices,value,onChange,onClose,empty="Chưa có lựa chọn phù hợp.",searchable=false,extra}:{title:string;choices:SelectOption[];value:string;onChange:(v:string)=>void;onClose:()=>void;empty?:string;searchable?:boolean;extra?:React.ReactNode}){
 const [query,Q]=useState(""),q=normalizeSearch(query);
 const filtered=choices.filter(x=>normalizeSearch(x.title+" "+(x.meta||"")).includes(q));
 const long=searchable||choices.length>7;
 const rows=<>{filtered.map(x=><ActionRow key={x.id} label={x.title} caption={x.meta} icon={x.icon} selected={x.id===value} disabled={x.disabled} endIcon={null} onPress={()=>{Keyboard.dismiss();onChange(x.id);onClose()}}/>)}
 {!filtered.length&&<Words muted size={font.label}>{query?"Không tìm thấy kết quả":empty}</Words>}{extra}</>;
 return <BottomSheet title={title} onClose={onClose} large={long} scroll={!long}>
  {long?<><SearchBox value={query} onChange={Q} placeholder="Tìm theo tên"/><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingBottom:10,gap:space.xxs}}>{rows}</ScrollView></>:rows}
 </BottomSheet>
}
export function SelectField({label,choices,value,onChange,displayValue,triggerText,empty,mode="auto",labelMode="value",appearance="field",disabled=false,searchable=false,icon}:{label:string;choices:SelectOption[];value:string;onChange:(v:string)=>void;displayValue?:string;triggerText?:string;empty?:string;mode?:"auto"|"menu"|"sheet";labelMode?:"value"|"inline"|"stacked";appearance?:"field"|"plain"|"row";disabled?:boolean;searchable?:boolean;icon?:IconName}){
 const c=useTheme(),dims=useWindowDimensions(),insets=useSafeAreaInsets(),ref=useRef<View>(null),[open,O]=useState(false),[anchor,A]=useState<Anchor|null>(null);
 const current=choices.find(x=>x.id===value),caption=triggerText||current?.title||displayValue||"Chọn "+label.toLowerCase();
 const small=mode==="menu"||mode==="auto"&&choices.length>0&&choices.length<=6&&!searchable&&choices.every(x=>!x.meta);
 const contentHeight=choices.length*50+12;
 const close=useCallback(()=>{O(false);setTimeout(()=>restoreFocus(ref.current),180)},[]);
 const opening=useRef(false),live=useRef(true);
 useEffect(()=>{live.current=true;return()=>{live.current=false}},[]);
 const measure=()=>{
  if(disabled||opening.current||open)return;
  opening.current=true;
  // Close an IME before measuring, so anchor and modal share the same coordinates.
  Keyboard.dismiss();
  const start=()=>{const el=ref.current; if(!live.current||!el){opening.current=false;return}
    el.measureInWindow((x,y,width,height)=>{opening.current=false;if(!live.current)return;const a={x,y,width,height};A(width>0&&height>0?a:null);O(true)});
  };
  if(Keyboard.isVisible?.())setTimeout(start,240);else requestAnimationFrame(start);
 };
 useEffect(()=>{if(open)close()},[dims.width]); // rotation invalidates anchor; typing in searchable sheet must not dismiss it
 const placement=anchor?menuPlacement(anchor,dims,contentHeight,insets):null;
 const useMenu=small&&!!placement&&placement.height>=Math.min(contentHeight,150)&&dims.fontScale<1.3;
 return <View style={{gap:space.xs,flexShrink:1,minWidth:0}}>
  {labelMode==="stacked"&&<Words muted size={font.small}>{label}</Words>}
  <Pressable ref={ref} collapsable={false} accessibilityRole="button" accessibilityLabel={label+", "+caption} accessibilityState={{expanded:open,disabled}} disabled={disabled} onPress={measure} style={({pressed})=>({minHeight:48,flexDirection:"row",alignItems:"center",gap:space.sm,paddingHorizontal:appearance==="field"?12:appearance==="row"?4:0,paddingVertical:8,borderWidth:appearance==="field"?1:0,borderColor:c.controlBorder,borderRadius:radius.control,opacity:disabled?.48:pressed?.7:1})}>
    {(current?.icon||icon)&&<Icon name={current?.icon||icon!} size={20}/>}<Words size={font.body} weight="500" style={{flex:appearance==="plain"?undefined:1,flexShrink:1}}>{labelMode==="inline"&&<Words muted size={font.small}>{label+" · "}</Words>}{caption}</Words><Icon name="chevron-down" size={15} color={c.muted}/>
  </Pressable>
  {open&&(useMenu&&placement?<ModalLayer transparent close={close} body={<View accessibilityViewIsModal style={{flex:1}}><Pressable testID="backdrop" accessibilityRole="button" accessibilityLabel="Đóng lựa chọn" onPress={close} style={StyleSheet.absoluteFillObject}/><MotionSurface kind="menu" style={{position:"absolute",left:placement.left,top:placement.top,width:placement.width,maxHeight:placement.height,backgroundColor:c.bg,borderRadius:radius.control,borderWidth:StyleSheet.hairlineWidth,borderColor:c.border,elevation:8,shadowColor:"#000",shadowOpacity:.18,shadowRadius:10,shadowOffset:{width:0,height:3},padding:5}}><ScrollView keyboardShouldPersistTaps="handled" bounces={false} style={{flexGrow:0}}>{choices.map(x=><ActionRow key={x.id} label={x.title} icon={x.icon} caption={x.meta} selected={x.id===value} disabled={x.disabled} endIcon={null} onPress={()=>{onChange(x.id);close()}}/>)}</ScrollView></MotionSurface></View>}/>:<SelectionSheet title={"Chọn "+label.toLowerCase()} choices={choices} value={value} onChange={onChange} onClose={close} empty={empty} searchable={searchable}/>)}
 </View>
}
