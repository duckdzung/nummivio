import {font,space} from "./theme";
import {errorMessage} from "./errors";
import React,{useEffect,useState,useRef} from "react";
import {NativeModules,Platform,View,useWindowDimensions} from "react-native";
import type {ApiClient} from "./api";
import {productionRelease} from "./releaseConfig";
import {Line,Caption} from "./secondary";
import {BottomSheet,Words} from "./LedgerUI";
import {Btn} from "./components";
import {classifyUpdate,checkSettleDelay,type AvailableUpdate,type UpdateResult} from "./updateManifest";

type Build={versionName:string;versionCode:number};
type State={phase:"idle"|"checking"}|{phase:"result";result:UpdateResult}|{phase:"installing";manifest:AvailableUpdate;message:string}|{phase:"installResult";manifest:AvailableUpdate;message:string};
const native=Platform.OS==="android"?NativeModules.NummivioAppUpdate:undefined;
export function AppUpdateSetting({api}:{api:ApiClient}){
  const [build,B]=useState<Build|null>(null),[state,S]=useState<State>({phase:"idle"}),[open,O]=useState(false);
  const {fontScale}=useWindowDimensions();
  const pending=useRef<"check"|"install"|null>(null),live=useRef(true);
  useEffect(()=>{live.current=true;return()=>{live.current=false}},[]);
  useEffect(()=>{if(native)native.getVersion().then((installed:Build)=>{if(live.current&&!pending.current)B(installed)}).catch(()=>{});},[]);
  if(!productionRelease||!native)return null;
  async function check(){
    O(true);
    if(pending.current)return;
    pending.current="check";S({phase:"checking"});const started=Date.now();
    let result:UpdateResult;
    try{
      const installed:Build=await native.getVersion();if(live.current)B(installed);
      result=classifyUpdate(await api.get<unknown>("/app-updates/android"),installed.versionCode);
    }catch{result={kind:"error",message:"Chưa kiểm tra được cập nhật. Kiểm tra kết nối rồi thử lại."};}
    // A fast response should not replace the opening state mid-animation.
    const wait=checkSettleDelay(Date.now()-started);if(wait)await new Promise<void>(resolve=>setTimeout(resolve,wait));
    pending.current=null;if(live.current)S({phase:"result",result});
  }
  const manifest=state.phase==="result"&&state.result.kind==="available"?state.result.manifest:state.phase==="installing"||state.phase==="installResult"?state.manifest:null;
  async function install(){
    if(!manifest||pending.current)return;
    pending.current="install";S({phase:"installing",manifest,message:"Đang tải và kiểm tra chữ ký…"});
    let message:string;
    try{
      const token=api.session?.accessToken;if(!token)throw Error("Vui lòng đăng nhập lại.");
      await native.install(manifest.versionCode,manifest.size,manifest.sha256,token);
      message="Xác nhận cập nhật trong trình cài đặt Android.";
    }catch(e){message=errorMessage(e);}
    finally{pending.current=null;}
    if(live.current)S({phase:"installResult",manifest,message});
  }
  const checking=state.phase==="checking",installing=state.phase==="installing",busy=checking||installing;
  const message=state.phase==="checking"?"Đang kiểm tra phiên bản…":state.phase==="result"&&state.result.kind!=="available"?state.result.message:state.phase==="installing"||state.phase==="installResult"?state.message:"";
  return <><Line title="Cập nhật ứng dụng" meta={build?.versionName} icon="download" go={()=>void check()}/>
    {open&&<BottomSheet title="Cập nhật ứng dụng" onClose={()=>{if(pending.current!=="install")O(false)}} footer={<Btn primary={!!manifest} secondary={!manifest} title={manifest?"Tải và cài đặt":"Kiểm tra lại"} disabled={busy} onPress={()=>void (manifest?install():check())}/>}>
      <Words muted size={font.label}>Phiên bản hiện tại {build?.versionName||"—"}</Words>
      {/* Reserve the same space and action position while checking, on success, and on error. */}
      <View accessibilityLiveRegion="polite" style={{minHeight:Math.ceil(112*Math.max(1,fontScale)),gap:space.sm,justifyContent:"center"}}>
        {manifest&&<><Words weight="600" size={font.title}>Nummivio {manifest.versionName}</Words><Caption>{(manifest.size/1000000).toFixed(1)} MB · Cập nhật không xóa dữ liệu.</Caption></>}
        {!!message&&<Words muted>{message}</Words>}
      </View>
    </BottomSheet>}</>;
}
