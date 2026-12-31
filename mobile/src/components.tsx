import React from "react";
import {TextInput,View,ScrollView,KeyboardAvoidingView,Platform,TextInputProps} from "react-native";
import {Pressable} from "./Pressable";
import {AppText as Text,AppInput} from "./Typography";
import {useTheme,font,space,radius} from "./theme";
import { Icon, IconName } from "./brand";
export const vnd = (n: number) => new Intl.NumberFormat("vi-VN").format(n) + " ₫";
export function Page({ children,compact=false }: { children: React.ReactNode;compact?:boolean }) {
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS==="ios"?"padding":undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingHorizontal:20,paddingTop:compact?12:16,paddingBottom:compact?20:40,gap:compact?10:16}}>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
export function Muted({ children }: { children: React.ReactNode }) {
  const c=useTheme();
  return <Text style={{color:c.muted,fontSize:font.label,lineHeight:20}}>{children}</Text>;
}
export function Btn({title,onPress,primary=false,disabled=false,icon,selected,secondary=false,danger=false,accessibilityLabel}:{
  title:string;onPress:()=>void;primary?:boolean;disabled?:boolean;icon?:IconName;selected?:boolean;secondary?:boolean;danger?:boolean;accessibilityLabel?:string;
}) {
  const c=useTheme();
  const bg=selected?c.highlight:primary?c.action:secondary?c.bg:c.surface;
  const fg=danger?c.danger:primary&&!selected?c.white:c.ink;
  return <Pressable
    accessibilityRole="button" accessibilityLabel={accessibilityLabel||title} accessibilityState={{disabled,selected}}
    disabled={disabled} onPress={onPress} style={({pressed})=>({
      minHeight:48,borderRadius:radius.control,borderWidth:secondary||selected?1:0,borderColor:selected?c.ink:c.controlBorder,
      backgroundColor:bg,paddingHorizontal:15,paddingVertical:11,alignItems:"center",justifyContent:"center",
      flexDirection:"row",gap:space.sm,opacity:disabled?.46:pressed?.74:1,maxWidth:"100%",
    })}>
    {!!icon&&<Icon name={icon} color={fg} size={19}/>}
    <Text style={{fontSize:font.label,fontWeight:primary||selected?"600":"500",color:fg,textAlign:"center",flexShrink:1}}>{title}</Text>
  </Pressable>;
}
/** A masked field always offers a labelled show/hide control. `error` replaces `help`. */
export function Field({label,help,error,...props}: TextInputProps&{label:string;help?:string;error?:string}) {
  const c=useTheme();
  const {style,onFocus,onBlur,secureTextEntry,...other}=props;
  const [focused,F]=React.useState(false),[shown,S]=React.useState(false);
  return <View style={{gap:space.sm}}>
    <Text style={{color:c.muted,fontSize:font.small,fontWeight:"600"}}>{label}</Text>
    <View style={{justifyContent:"center"}}>
      <AppInput accessibilityLabel={label} accessibilityHint={error||help} placeholderTextColor={c.muted} {...other} secureTextEntry={secureTextEntry&&!shown}
        onFocus={e=>{F(true);onFocus?.(e);}} onBlur={e=>{F(false);onBlur?.(e);}}
        style={[{fontSize:font.body,color:c.ink,minHeight:48,paddingHorizontal:13,paddingVertical:10,
          borderRadius:radius.control,borderWidth:1,borderColor:error?c.danger:focused?c.ink:c.controlBorder,backgroundColor:c.bg},secureTextEntry?{paddingRight:52}:null,style]}/>
      {secureTextEntry&&<Pressable accessibilityRole="button" accessibilityLabel={(shown?"Ẩn ":"Hiện ")+label.toLocaleLowerCase("vi")} onPress={()=>S(v=>!v)}
        style={({pressed})=>({position:"absolute",right:2,width:48,height:48,alignItems:"center",justifyContent:"center",opacity:pressed?.6:1})}><Icon name={shown?"eye-off":"eye"} size={20} color={c.muted}/></Pressable>}
    </View>
    {!!(error||help)&&<Text accessibilityRole={error?"alert":undefined} style={{color:error?c.danger:c.muted,fontSize:font.small}}>{error||help}</Text>}
  </View>;
}
