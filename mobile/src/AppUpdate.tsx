import {font,space} from "./theme";
import {errorMessage} from "./errors";
import React,{useEffect,useState,useRef} from "react";
import {NativeModules,Platform,View} from "react-native";
import type {ApiClient} from "./api";
import {productionRelease} from "./releaseConfig";
import {Line,Caption} from "./secondary";
import {BottomSheet,Words} from "./LedgerUI";
import {Btn} from "./components";

type Build={versionName:string;versionCode:number};
import {validUpdate,type Manifest} from "./updateManifest";
const native=Platform.OS==="android"?NativeModules.NummivioAppUpdate:undefined;
export function AppUpdateSetting({api}:{api:ApiClient}){
  const [build,B]=useState<Build|null>(null),[manifest,M]=useState<Extract<Manifest,{available:true}>|null>(null);
  const [open,O]=useState(false),[busy,S]=useState(false),[message,Q]=useState("");
  const pending=useRef(false);
  useEffect(()=>{if(native)native.getVersion().then(B).catch(()=>{});},[]);
  if(!productionRelease||!native)return null;
  async function check(){
    if(pending.current)return;
    pending.current=true;S(true);M(null);
    if(!open)Q("");
    O(true);
    try{
      const installed:Build=await native.getVersion();B(installed);
      const data=await api.get<Manifest>("/app-updates/android");
      if(data?.available===false){Q("Chưa có bản cập nhật được phát hành.");return;}
      if(!validUpdate(data))throw Error("Thông tin bản cập nhật không hợp lệ.");
      if(data.versionCode<=installed.versionCode){Q("Bạn đang dùng phiên bản mới nhất.");return;}
      Q("");M(data);
    }catch{Q("Chưa kiểm tra được cập nhật. Vui lòng thử lại sau.");}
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
  return <><Line title="Cập nhật ứng dụng" meta={build?.versionName} icon="download" go={()=>void check()}/>
    {open&&<BottomSheet title="Cập nhật ứng dụng" onClose={()=>{if(!busy)O(false)}}>
      <Words muted size={font.label}>Phiên bản hiện tại {build?.versionName||"—"}</Words>
      {manifest&&<View style={{gap:space.sm}}><Words weight="600" size={font.title}>Nummivio {manifest.versionName}</Words><Caption>{(manifest.size/1000000).toFixed(1)} MB · Cập nhật không xóa dữ liệu.</Caption><Btn primary title={busy?"Đang xử lý…":"Tải và cài đặt"} disabled={busy} onPress={()=>void install()}/></View>}
      {message?<Words muted>{message}</Words>:busy&&!manifest&&<Words muted>Đang kiểm tra…</Words>}
      {!manifest&&<Btn secondary title={busy&&message?"Đang kiểm tra…":"Kiểm tra lại"} disabled={busy} onPress={()=>void check()}/>}
    </BottomSheet>}</>;
}
