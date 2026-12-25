import React from "react";
import {Text as NativeText,TextInput as NativeInput,StyleSheet,type TextProps,type TextInputProps,type TextStyle,type StyleProp} from "react-native";
import {useFonts} from "expo-font";

const Loaded=React.createContext(false);
const Selected=React.createContext(false);
const assets={
  ManropeRegular:require("../assets/fonts/Manrope-Regular.ttf"),
  ManropeMedium:require("../assets/fonts/Manrope-Medium.ttf"),
  ManropeSemiBold:require("../assets/fonts/Manrope-SemiBold.ttf"),
  ManropeBold:require("../assets/fonts/Manrope-Bold.ttf"),
};
export function FontLoader({children}:{children:React.ReactNode}){
  const [loaded,error]=useFonts(assets);
  return <Loaded.Provider value={loaded&&!error}>{children}</Loaded.Provider>;
}
export function TypographyScope({children}:{children:React.ReactNode}){
  return <Selected.Provider value>{children}</Selected.Provider>;
}
function useTypeface(style:StyleProp<TextStyle>){
  const loaded=React.useContext(Loaded),selected=React.useContext(Selected);
  if(!loaded||!selected)return style;
  const flattened=StyleSheet.flatten(style),weight=flattened?.fontWeight;
  // Static instances are bundled with distinct names, not synthetic weights.
  const n=weight==="bold"?700:weight==="normal"||!weight?400:Number(weight);
  const fontFamily=n>=700?"ManropeBold":n>=600?"ManropeSemiBold":n>=500?"ManropeMedium":"ManropeRegular";
  return [style,{fontFamily,fontWeight:"normal"} as TextStyle];
}
export function AppText({style,...props}:TextProps){
  return <NativeText {...props} style={useTypeface(style)}/>;
}
export const AppInput=React.forwardRef<NativeInput,TextInputProps>(function AppInput({style,...props},ref){
  return <NativeInput {...props} ref={ref} style={useTypeface(style)}/>;
});
