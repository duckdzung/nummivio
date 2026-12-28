import {BackHandler as Native} from "react-native";
/** `modal` runs before page handlers; `browserOnly` ignores Escape. Both matter on web only. */
export type BackOptions={modal?:boolean;browserOnly?:boolean};
export const BackHandler={
  addEventListener:(event:"hardwareBackPress",run:()=>boolean|null|undefined,_options?:BackOptions)=>Native.addEventListener(event,run),
};
