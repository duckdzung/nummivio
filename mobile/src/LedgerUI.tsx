import React from "react";
import {View,Text,TextInput,Pressable,ScrollView,Modal,Platform,KeyboardAvoidingView,StyleSheet,type ViewStyle} from "react-native";
import {SafeAreaView} from "react-native-safe-area-context";
import {useTheme} from "./theme";
import {Icon, type IconName} from "./brand";

export function Words({children,size=16,weight="400",muted=false,danger=false,numberOfLines,style,header=false}:{children:React.ReactNode;size?:number;weight?:"400"|"500"|"600"|"700"|"800";muted?:boolean;danger?:boolean;numberOfLines?:number;style?:import("react-native").TextStyle;header?:boolean}){
  const c=useTheme();
  return <Text accessibilityRole={header?"header":undefined} numberOfLines={numberOfLines} style={[{fontSize:size,color:danger?c.danger:muted?c.muted:c.ink,fontWeight:weight,letterSpacing:size>=24?-.8:0},style]}>{children}</Text>;
}
export function Rule(){const c=useTheme();return <View style={{height:StyleSheet.hairlineWidth,backgroundColor:c.border}}/>;}
export function IconButton({label,name,onPress,disabled=false}:{label:string;name:IconName;onPress:()=>void;disabled?:boolean}){
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={({pressed})=>({height:48,width:46,alignItems:"center",justifyContent:"center",opacity:disabled?.26:pressed?.6:1})}><Icon name={name} size={22}/></Pressable>;
}
export function Heading({title,children}:{title:string;children?:React.ReactNode}){
  return <View style={{flexDirection:"row",minHeight:54,alignItems:"center",justifyContent:"space-between",gap:6}}><View style={{flex:1}}><Words header size={27} weight="700">{title}</Words></View>{children}</View>;
}
export function Segment({options,value,onChange,accent=false}:{options:readonly (readonly [string,string])[];value:string;onChange:(s:string)=>void;accent?:boolean}){
  const c=useTheme();return <View style={{flexDirection:"row",backgroundColor:c.surface,padding:3,borderRadius:10}}>{options.map(([key,label])=><Pressable key={key} accessibilityRole="tab" accessibilityState={{selected:value===key}} onPress={()=>onChange(key)} style={({pressed})=>({flex:1,minHeight:42,alignItems:"center",justifyContent:"center",borderRadius:7,backgroundColor:value===key?(accent?c.highlight:c.bg):"transparent",opacity:pressed?.7:1,paddingHorizontal:2})}><Words size={14} muted={value!==key} weight={value===key?"700":"500"}>{label}</Words></Pressable>)}</View>;
}
export function ActionRow({label,caption,icon,onPress,endIcon="next",selected,indent=false,disabled=false,danger=false}:{label:string;caption?:string;icon?:IconName;onPress:()=>void;endIcon?:IconName|null;selected?:boolean;indent?:boolean;disabled?:boolean;danger?:boolean}){
  const c=useTheme();return <Pressable accessibilityRole="button" accessibilityLabel={[label,caption].filter(Boolean).join(", ")} accessibilityState={{selected,disabled}} disabled={disabled} onPress={onPress} style={({pressed})=>({flexDirection:"row",alignItems:"center",minHeight:50,paddingVertical:9,paddingLeft:indent?16:0,paddingRight:4,gap:10,opacity:disabled?.48:pressed?.64:1,backgroundColor:selected?c.highlight:"transparent",borderRadius:selected?8:0})}>{icon&&<Icon name={icon} size={21} color={danger?c.danger:c.ink}/>}<View style={{flex:1,gap:2}}><Words size={16} weight="600" danger={danger}>{label}</Words>{!!caption&&<Words size={13} muted>{caption}</Words>}</View>{endIcon&&<Icon name={endIcon} size={18} color={c.muted}/>}</Pressable>;
}
export function SearchBox({value,onChange,placeholder,autoFocus=false}:{value:string;onChange:(s:string)=>void;placeholder:string;autoFocus?:boolean}){
  const c=useTheme();return <View style={{flexDirection:"row",alignItems:"center",gap:8,paddingLeft:12,backgroundColor:c.surface,borderRadius:9,minHeight:48}}><Icon name="search" size={19} color={c.muted}/><TextInput accessibilityLabel={placeholder} autoFocus={autoFocus} autoCapitalize="none" autoCorrect={false} returnKeyType="search" value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={c.muted} style={{flex:1,color:c.ink,fontSize:16,minHeight:46,paddingVertical:6}}/>{!!value&&<IconButton name="close" label="Xóa từ khóa" onPress={()=>onChange("")}/>}</View>;
}
export function Sheet({title,onClose,children,footer,scroll=true}:{title:string;onClose:()=>void;children:React.ReactNode;footer?:React.ReactNode;scroll?:boolean}){
  const c=useTheme();const content:ViewStyle={paddingHorizontal:20,paddingBottom:16,gap:12};
  return <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}><SafeAreaView style={{flex:1,backgroundColor:c.bg}}><KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==="ios"?"padding":undefined}>
    <View style={{paddingLeft:20,paddingRight:10,paddingTop:5}}><Heading title={title}><IconButton label="Đóng" name="close" onPress={onClose}/></Heading></View>
    {scroll?<ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={content}>{children}</ScrollView>:<View style={[content,{flex:1}]}>{children}</View>}
    {!!footer&&<View style={{paddingHorizontal:20,paddingBottom:10,paddingTop:6}}>{footer}</View>}
  </KeyboardAvoidingView></SafeAreaView></Modal>;
}
export function Confirm({title,detail,confirm,action,cancel,danger=false}:{title:string;detail:string;confirm:string;action:()=>void;cancel:()=>void;danger?:boolean}){
  const c=useTheme();return <Modal transparent visible animationType="fade" onRequestClose={cancel}><View accessibilityViewIsModal style={{flex:1,justifyContent:"center",alignItems:"center",backgroundColor:"rgba(0,0,0,.38)",padding:22}}><View style={{width:"100%",maxWidth:420,backgroundColor:c.bg,borderRadius:18,padding:20,gap:14}}><Words size={21} header weight="700">{title}</Words><Words muted>{detail}</Words><View style={{flexDirection:"row",justifyContent:"flex-end",flexWrap:"wrap",gap:9}}><Pressable accessibilityRole="button" onPress={cancel} style={{minHeight:48,paddingHorizontal:10,justifyContent:"center"}}><Words weight="600">Quay lại</Words></Pressable><Pressable accessibilityRole="button" onPress={action} style={{minHeight:48,borderRadius:10,backgroundColor:danger?c.danger:c.ink,paddingHorizontal:15,justifyContent:"center"}}><Text style={{fontSize:16,fontWeight:"700",color:c.bg}}>{confirm}</Text></Pressable></View></View></View></Modal>;
}
