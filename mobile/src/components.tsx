import React from "react";
import {
  TextInput,Pressable,View,ScrollView,KeyboardAvoidingView,
  Platform,TextInputProps,
} from "react-native";
import {AppText as Text,AppInput} from "./Typography";
import { useTheme } from "./theme";
import { Icon, IconName } from "./brand";
export const vnd = (n: number) => new Intl.NumberFormat("vi-VN").format(n) + " ₫";
export const localDate = (d = new Date()) =>
  [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
export function Page({ children,compact=false }: { children: React.ReactNode;compact?:boolean }) {
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS==="ios"?"padding":undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingHorizontal:20,paddingTop:compact?12:16,paddingBottom:compact?20:40,gap:compact?10:16}}>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
export function Title({ children }: { children: React.ReactNode }) {
  const c=useTheme();
  return <Text accessibilityRole="header" style={{fontSize:26,letterSpacing:-.7,lineHeight:32,fontWeight:"600",color:c.text}}>{children}</Text>;
}
export function Muted({ children }: { children: React.ReactNode }) {
  const c=useTheme();
  return <Text style={{color:c.muted,fontSize:14,lineHeight:20}}>{children}</Text>;
}
export function Money({value,size=38}:{value:number;size?:number}) {
  const c=useTheme();
  return <Text adjustsFontSizeToFit numberOfLines={1} minimumFontScale={.58}
    style={{fontSize:size,letterSpacing:-size*.045,fontWeight:"700",fontVariant:["tabular-nums"],color:c.ink}}>{vnd(value)}</Text>;
}
export function SectionLabel({children}:{children:React.ReactNode}){
  const c=useTheme();
  return <Text style={{fontSize:13,letterSpacing:.45,fontWeight:"600",color:c.muted}}>{children}</Text>;
}
export function Btn({title,onPress,primary=false,disabled=false,icon,selected,secondary=false,danger=false,accessibilityLabel}:{
  title:string;onPress:()=>void;primary?:boolean;disabled?:boolean;icon?:IconName;selected?:boolean;secondary?:boolean;danger?:boolean;accessibilityLabel?:string;
}) {
  const c=useTheme();
  const bg=selected?c.highlight:primary?c.ink:secondary?c.bg:c.surface;
  const fg=danger?c.danger:primary&&!selected?c.white:c.ink;
  return <Pressable
    accessibilityRole="button" accessibilityLabel={accessibilityLabel||title} accessibilityState={{disabled,selected}}
    disabled={disabled} onPress={onPress} style={({pressed})=>({
      minHeight:48,borderRadius:12,borderWidth:secondary||selected?1:0,borderColor:selected?c.ink:c.border,
      backgroundColor:bg,paddingHorizontal:15,paddingVertical:11,alignItems:"center",justifyContent:"center",
      flexDirection:"row",gap:8,opacity:disabled?.46:pressed?.74:1,maxWidth:"100%",
    })}>
    {!!icon&&<Icon name={icon} color={fg} size={19}/>}
    <Text style={{fontSize:14,fontWeight:primary||selected?"600":"500",color:fg,textAlign:"center",flexShrink:1}}>{title}</Text>
  </Pressable>;
}
export function Row({ children }: { children: React.ReactNode }) {
  return <View style={{flexDirection:"row",gap:8,flexWrap:"wrap",alignItems:"center"}}>{children}</View>;
}
export function Field({label,...props}: TextInputProps&{label:string}) {
  const c=useTheme();
  const {style,onFocus,onBlur,...other}=props;
  const [focused,F]=React.useState(false);
  return <View style={{gap:6}}>
    <Text style={{color:c.muted,fontSize:13,fontWeight:"600"}}>{label}</Text>
    <AppInput accessibilityLabel={label} placeholderTextColor={c.muted} {...other}
      onFocus={e=>{F(true);onFocus?.(e);}} onBlur={e=>{F(false);onBlur?.(e);}}
      style={[{fontSize:16,color:c.ink,minHeight:48,paddingHorizontal:13,paddingVertical:10,
        borderRadius:11,borderWidth:1,borderColor:focused?c.ink:c.border,backgroundColor:c.bg},style]}/>
  </View>;
}
export function Choices({items,value,change,iconFor}:{
  items:[string,string][];value:string;change:(v:string)=>void;iconFor?:(key:string)=>IconName|undefined;
}) {
  return <Row>{items.map(([k,t])=><Btn key={k} title={t} secondary selected={k===value}
    icon={iconFor?.(k)} onPress={()=>change(k)}/>)}</Row>;
}
