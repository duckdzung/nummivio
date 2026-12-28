import {useEffect,useRef} from "react";
import {Platform} from "react-native";
/** Listens before any focused control does. Does nothing on native. */
export function useWebKeys(enabled:boolean,onKey:(e:KeyboardEvent)=>void){
  const latest=useRef(onKey);latest.current=onKey;
  useEffect(()=>{
    if(!enabled||Platform.OS!=="web")return;
    const listen=(e:KeyboardEvent)=>{if(!e.isComposing)latest.current(e);};
    document.addEventListener("keydown",listen,true);
    return()=>document.removeEventListener("keydown",listen,true);
  },[enabled]);
}
export const isTyping=(target:EventTarget|null)=>/^(INPUT|TEXTAREA|SELECT)$/.test((target as HTMLElement|null)?.tagName||"");
/** The MoneyPad key for a keyboard key, or undefined. */
export function padKey(key:string):string|undefined{
  if(/^[0-9]$/.test(key))return key;
  return ({Backspace:"del",Delete:"C","+":"+","-":"−","*":"×","/":"÷","=":"="} as Record<string,string>)[key];
}
