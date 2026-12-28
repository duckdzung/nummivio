import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import {AppState,View} from "react-native";
import {Pressable} from "./Pressable";
import {AppText as Text} from "./Typography";
import * as Local from "expo-local-authentication";
import * as Store from "expo-secure-store";
import { Icon } from "./brand";
import { Action, Empty, Notice, Pending, errorMessage } from "./secondary";
import {useTheme,font,space} from "./theme";
import { PrivacyShield } from "./LedgerUI";

type DeviceLock = {enabled:boolean;busy:boolean;error:string;toggle:()=>Promise<boolean|undefined>};
const LockContext=createContext<DeviceLock|null>(null);

/** Render only inside the real account's security settings, never inside the demo. */
export function LockSetting({onFeedback}:{onFeedback?:(message:string)=>void}={}) {
  const s=useContext(LockContext),c=useTheme(); if(!s)return null;
  const toggle=async()=>{const result=await s.toggle();if(result!==undefined)onFeedback?.(result?"Đã bật khóa ứng dụng.":"Đã tắt khóa ứng dụng.")};
  return <View><Pressable accessibilityRole="switch" accessibilityLabel="Khóa ứng dụng trên thiết bị"
    accessibilityState={{checked:s.enabled,disabled:s.busy,busy:s.busy}} disabled={s.busy} onPress={()=>void toggle()}
    style={{flexDirection:"row",alignItems:"center",borderBottomWidth:1,borderBottomColor:c.line,gap:space.md,minHeight:60,paddingVertical:9}}>
    <Icon name="fingerprint" size={22}/><View style={{flex:1,gap:space.xs}}><Text style={{fontSize:font.body,fontWeight:"600",color:c.ink}}>Khóa ứng dụng</Text>
    <Text style={{fontSize:font.small,color:c.muted}}>Yêu cầu xác thực khi mở lại sổ</Text></View>
    <Text style={{fontSize:font.label,fontWeight:"600",color:c.ink}}>{s.busy?"Đang xác thực…":s.enabled?"Đang bật":"Đang tắt"}</Text>
  </Pressable><Notice error={s.error}/></View>;
}
export function AppLock({id,logout,children}:{id:string;settings?:boolean;logout:()=>void;children:React.ReactNode}) {
  const c=useTheme(),key="nummivio.lock."+id;
  const [ready,R]=useState(false),[enabled,E]=useState(false),[locked,L]=useState(true),[busy,B]=useState(false),[error,X]=useState("");
  // Nothing is mounted before the first unlock; afterwards the lock only covers it.
  const running=useRef(false),opened=useRef(false);
  useEffect(()=>{
    let alive=true;
    R(false);L(true);
    Store.getItemAsync(key).then(value=>{if(alive){E(value==="1");L(value==="1");R(true)}}).catch(()=>{if(alive){E(true);L(true);R(true)}});
    return ()=>{alive=false};
  },[key]);
  useEffect(()=>{const s=AppState.addEventListener("change",next=>{if(enabled&&next==="background")L(true)});return ()=>s.remove()},[enabled]);
  async function verify(toggle:boolean){
    if(running.current)return;running.current=true;B(true);X("");
    try{
      if(toggle&&!enabled&&(!(await Local.hasHardwareAsync())||!(await Local.isEnrolledAsync())))
        throw Error("Đăng ký vân tay hoặc khuôn mặt trên thiết bị trước khi bật khóa.");
      const result=await Local.authenticateAsync({promptMessage:"Mở khóa Nummivio",fallbackLabel:"Dùng mã khóa thiết bị",cancelLabel:"Hủy",disableDeviceFallback:false});
      if(!result.success){
        if(!["user_cancel","app_cancel","system_cancel"].includes(result.error))throw Error("Không thể xác thực. Hãy thử lại hoặc đăng xuất.");
        return;
      }
      if(toggle){await Store.setItemAsync(key,enabled?"0":"1");E(!enabled)}
      L(false);return toggle?!enabled:undefined;
    }catch(e){X(errorMessage(e));return undefined}finally{running.current=false;B(false)}
  }
  if(!ready)return <Pending art/>;
  const covered=locked&&enabled;if(!covered)opened.current=true;
  const cover=covered?<View style={{flex:1,justifyContent:"center",paddingHorizontal:28,gap:space.lg,backgroundColor:c.bg}}>
    <Empty art="secure" title="Sổ đang khóa" body="Xác thực trên thiết bị để xem dữ liệu."/>
    <Notice error={error}/><Action label="Mở khóa" tone="primary" icon="lock" go={()=>void verify(false)} busy={busy}/><Action label="Đăng xuất" go={logout} disabled={busy}/>
  </View>:null;
  if(!opened.current)return cover;
  return <LockContext.Provider value={{enabled,busy,error,toggle:()=>verify(true)}}><PrivacyShield cover={cover}>{children}</PrivacyShield></LockContext.Provider>;
}
