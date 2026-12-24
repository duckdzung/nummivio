import React, { useState, useEffect, useCallback, useRef } from "react";
import { View, Pressable, Text, StatusBar, Alert } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { ApiClient, Session } from "./src/api";
import { Auth, Core } from "./src/screens/Core";
import { BudgetScreen, ReportsScreen, SettingsScreen } from "./src/screens/Features";
import { AppLock } from "./src/AppLock";
import { useTheme } from "./src/theme";
import { BrandLoading, Icon, IconName } from "./src/brand";
type Tab = "home" | "wallets" | "form" | "budget" | "reports" | "settings";
const tabs: [Tab, IconName, string][] = [
  ["home","home","Tổng quan"],["wallets","wallet","Ví"],["form","plus","Thêm"],["budget","budget","Ngân sách"],["reports","reports","Báo cáo"],
];
export default function App() {
  const c = useTheme();
  const [api] = useState(() => new ApiClient()),
    [s,S] = useState<Session|null>(null),[boot,B] = useState(true),
    [tab,T]=useState<Tab>("home"),[seq,F]=useState(0);
  const navigateGuard=useRef<((go:()=>void)=>void)|null>(null);
  const registerGuard=useCallback((guard:((go:()=>void)=>void)|null)=>{navigateGuard.current=guard;},[]);
  function selectTab(k:Tab){
    if(k===tab)return;
    const go=()=>{T(k);F(x=>x+1);};
    if(navigateGuard.current)navigateGuard.current(go);else go();
  }
  useEffect(()=>{
    api.onAuth=x=>{S(x);if(!x)T("home");};
    api.boot().catch(()=>Alert.alert("Không thể khôi phục phiên","Vui lòng đăng nhập lại.")).finally(()=>B(false));
    return ()=>{api.onAuth=()=>{};};
  },[api]);
  const p={api,onLogout:()=>{
    if(api.isDemo){confirmExit(false);return;}
    void api.logout().catch(()=>Alert.alert("Đăng xuất","Đã xóa phiên trên thiết bị."));
  }};
  const demo=api.isDemo;
  function confirmExit(reset:boolean) {
    Alert.alert(reset?"Đặt lại dữ liệu mẫu?":"Thoát trải nghiệm?",
      "Các thay đổi trong DEMO sẽ không được lưu. Dữ liệu tài khoản thật không bị ảnh hưởng.",
      [{text:"Hủy",style:"cancel"},
       {text:reset?"Đặt lại":"Thoát",onPress:()=>{if(reset){api.resetDemo();T("home");F(i=>i+1);}else{void api.logout().catch(()=>Alert.alert("DEMO","Không thể thực hiện. Vui lòng thử lại."));}}}]);
  }
  const body=s&&<>
    {demo&&<View style={{backgroundColor:c.highlight,paddingHorizontal:14,paddingVertical:7,borderBottomWidth:1,borderColor:c.border}}>
      <View style={{flexDirection:"row",alignItems:"center",flexWrap:"wrap",gap:8}}>
        <Text style={{fontSize:11,fontWeight:"800",letterSpacing:.9,color:c.ink}}>DEMO · DỮ LIỆU MẪU</Text>
        <View style={{flex:1}}/>
        <Pressable accessibilityRole="button" accessibilityLabel="Đặt lại dữ liệu mẫu" onPress={()=>confirmExit(true)} style={{minHeight:44,paddingHorizontal:8,justifyContent:"center"}}><Icon name="restore" size={21}/></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Thoát demo" onPress={()=>confirmExit(false)} style={{minHeight:44,paddingHorizontal:8,justifyContent:"center"}}><Text style={{fontWeight:"700",color:c.ink}}>Thoát</Text></Pressable>
      </View>
      <Text style={{fontSize:11,color:c.ink}}>Không cần máy chủ · Không nhập thông tin thật · Tự mất khi thoát/khởi động lại</Text>
    </View>}
    <View style={{flex:1}}>
      {tab==="budget"?<BudgetScreen key={"budget"+seq} {...p}/>:tab==="reports"?<ReportsScreen key={"reports"+seq} {...p}/>:tab==="settings"?<SettingsScreen key={"settings"+seq} {...p}/>:<Core key={tab+seq} api={api} start={tab} onExitForm={()=>T("home")} goSettings={()=>selectTab("settings")} registerGuard={registerGuard}/>}
    </View>
    <View style={{flexDirection:"row",borderTopWidth:1,borderColor:c.border,paddingVertical:6,paddingHorizontal:3,backgroundColor:c.bg}}>
      {tabs.map(([k,g,n])=><Pressable key={k}
        onPress={()=>selectTab(k)} accessibilityRole={k==="form"?"button":"tab"}
        accessibilityLabel={n} accessibilityState={{selected:k===tab&&k!=="form"}}
        style={({pressed})=>({flex:1,minHeight:52,alignItems:"center",justifyContent:"center",opacity:pressed?.72:1,gap:3})}>
        <View style={{width:k==="form"?44:40,height:34,borderRadius:13,backgroundColor:k==="form"?c.ink:tab===k?c.highlight:"transparent",alignItems:"center",justifyContent:"center"}}>
          <Icon name={g} size={23} color={k==="form"?c.bg:c.ink}/>
        </View>
        <Text adjustsFontSizeToFit numberOfLines={1} style={{fontSize:10.5,fontWeight:tab===k?"700":"500",color:c.ink}}>{n}</Text>
      </Pressable>)}
    </View>
  </>;
  return <SafeAreaProvider><SafeAreaView style={{flex:1,backgroundColor:c.bg}}>
    <StatusBar barStyle={c.dark?"light-content":"dark-content"}/>
    {boot?<View style={{flex:1,justifyContent:"center"}}><BrandLoading/></View>:!s?<Auth api={api}/>:demo?body:<AppLock key={s.user.id} id={s.user.id} settings={tab==="settings"} logout={p.onLogout}>{body}</AppLock>}
  </SafeAreaView></SafeAreaProvider>;
}
