import {font,radius,space,useTheme} from "./theme";
import React,{useState} from "react";
import {NativeModules,Platform,View} from "react-native";
import type {ApiClient} from "./api";
import {productionRelease} from "./releaseConfig";
import {Caption,Notice,Screen,useAction,useBack,useData} from "./secondary";
import {Icon} from "./brand";
import {Btn} from "./components";
import {AppText as Text} from "./Typography";
import {validUpdate,type Manifest} from "./updateManifest";

type Build={versionName:string;versionCode:number};
const native=Platform.OS==="android"?NativeModules.NummivioAppUpdate:undefined;
export const supportsAppUpdate=productionRelease&&!!native;

export function AppUpdateScreen({api,back,active}:{api:ApiClient;back:()=>void;active:boolean}){
  const c=useTheme();
  const [installerOpened,setInstallerOpened]=useState(false);
  const install=useAction();
  const {data,error,loading,reload}=useData(async()=>{
    const installed:Build=await native.getVersion();
    const result=await api.get<Manifest>("/app-updates/android");
    if(result?.available===false)return {installed,update:null};
    if(!validUpdate(result))throw Error("Thông tin bản cập nhật không hợp lệ.");
    return {installed,update:result.versionCode>installed.versionCode?result:null};
  },[api]);
  const update=data?.update;
  useBack(active&&install.busy,()=>{});
  function startInstall(){
    if(!update)return;
    setInstallerOpened(false);
    void install.run(async()=>{
      const token=api.session?.accessToken;
      if(!token)throw Error("Vui lòng đăng nhập lại.");
      await native.install(update.versionCode,update.size,update.sha256,token);
    },()=>setInstallerOpened(true));
  }
  const size=update&&new Intl.NumberFormat("vi-VN",{minimumFractionDigits:1,maximumFractionDigits:1}).format(update.size/1000000);
  const status=loading?"Đang kiểm tra…":error?"Không kiểm tra được bản cập nhật":update?"Có bản cập nhật":"Bạn đang dùng bản mới nhất";
  const action=loading?undefined:update
    ?<Btn primary title={install.busy?"Đang tải…":`Tải và cài đặt · ${size} MB`} disabled={install.busy} onPress={startInstall}/>
    :error?<Btn secondary title="Thử lại" onPress={reload}/>:undefined;
  return <Screen title="Cập nhật ứng dụng" back={()=>{if(!install.busy)back();}} footer={action}>
    <View style={{paddingTop:space.lg,flexDirection:"row",alignItems:"flex-start",gap:space.md}}>
      <View style={{width:44,height:44,borderRadius:radius.control,alignItems:"center",justifyContent:"center",backgroundColor:data?c.highlight:c.bg}}>
        <Icon name={data&&!update?"check":"download"} size={22}/>
      </View>
      <View style={{flex:1,gap:space.xs}}>
        <Text accessibilityLiveRegion="polite" style={{color:c.ink,fontSize:font.body,fontWeight:"600"}}>{status}</Text>
        {data&&!loading&&<Text style={{color:c.ink,fontSize:font.total,fontWeight:"700",fontVariant:["tabular-nums"]}}>
          {update?.versionName??data.installed.versionName}
        </Text>}
        {data&&update&&!loading&&<Caption>Đang dùng {data.installed.versionName}</Caption>}
      </View>
    </View>
    <Notice error={install.error}/>
    {installerOpened&&<Text accessibilityLiveRegion="polite" style={{color:c.muted,fontSize:font.label}}>Xác nhận cập nhật trong trình cài đặt Android.</Text>}
  </Screen>;
}
