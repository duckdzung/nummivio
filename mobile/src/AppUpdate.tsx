import {font,radius,space,useTheme} from "./theme";
import {errorMessage} from "./errors";
import React,{useEffect,useState,useRef} from "react";
import {NativeModules,Platform,View} from "react-native";
import type {ApiClient} from "./api";
import {productionRelease} from "./releaseConfig";
import {Line,Caption} from "./secondary";
import {BottomSheet} from "./LedgerUI";
import {Btn} from "./components";
import {AppText as Text} from "./Typography";

type Build={versionName:string;versionCode:number};
import {validUpdate,type Manifest} from "./updateManifest";
const native=Platform.OS==="android"?NativeModules.NummivioAppUpdate:undefined;
export function AppUpdateSetting({api}:{api:ApiClient}){
  const c=useTheme();
  const [build,B]=useState<Build|null>(null),[manifest,M]=useState<Extract<Manifest,{available:true}>|null>(null);
  const [open,O]=useState(false),[busy,S]=useState(false),[message,Q]=useState("");
  const pending=useRef(false);
  useEffect(()=>{if(native)native.getVersion().then(B).catch(()=>{});},[]);
  if(!productionRelease||!native)return null;
  async function check(){
    O(true);
    if(pending.current)return;
    pending.current=true;S(true);M(null);
    if(!open)Q("");
    try{
      const installed:Build=await native.getVersion();B(installed);
      const data=await api.get<Manifest>("/app-updates/android");
      if(data?.available===false){Q("Chưa có bản cập nhật");return;}
      if(!validUpdate(data))throw Error("Thông tin bản cập nhật không hợp lệ.");
      if(data.versionCode<=installed.versionCode){Q("Bạn đang dùng bản mới nhất");return;}
      Q("");M(data);
    }catch{Q("Không kiểm tra được cập nhật");}
    finally{pending.current=false;S(false);}
  }
  async function install(){
    if(!manifest||pending.current)return;pending.current=true;S(true);Q("Đang tải và kiểm tra chữ ký…");
    try{
      const token=api.session?.accessToken;
      if(!token)throw Error("Vui lòng đăng nhập lại.");
      await native.install(manifest.versionCode,manifest.size,manifest.sha256,token);
      Q("Xác nhận cập nhật trong trình cài đặt Android.");
    }catch(e){Q(errorMessage(e));}
    finally{pending.current=false;S(false);}
  }
  const action=manifest
    ?<Btn primary title={busy?"Đang xử lý…":"Tải và cài đặt"} disabled={busy} onPress={()=>void install()}/>
    :<Btn secondary title={busy&&message?"Đang kiểm tra…":"Kiểm tra lại"} disabled={busy} onPress={()=>void check()}/>;
  return <><Line title="Cập nhật ứng dụng" meta={build?.versionName} icon="download" go={()=>void check()}/>
    {open&&<BottomSheet title="Cập nhật ứng dụng" onClose={()=>{if(!busy||!manifest)O(false)}} footer={action}>
      <View style={{backgroundColor:c.surface,borderRadius:radius.control,padding:space.md,gap:space.xs}}>
        <Caption>Phiên bản hiện tại: {build?.versionName||"—"}</Caption>
        <Text accessibilityLiveRegion="polite" style={{color:c.ink,fontSize:font.body,fontWeight:"600"}}>
          {manifest?`Có bản cập nhật ${manifest.versionName}`:message||"Đang kiểm tra…"}
        </Text>
        {manifest&&<Caption>{(manifest.size/1000000).toFixed(1)} MB · Cập nhật không xóa dữ liệu.</Caption>}
      </View>
      {manifest&&!!message&&<Text accessibilityLiveRegion="polite" style={{color:c.muted,fontSize:font.label}}>{message}</Text>}
    </BottomSheet>}</>;
}
