import React,{useState,useEffect,useCallback,useRef} from "react";
import {View,Pressable,Text,StatusBar,Alert,ActivityIndicator,AccessibilityInfo,BackHandler} from "react-native";
import {SafeAreaProvider,SafeAreaView} from "react-native-safe-area-context";
import {ApiClient,type Session} from "./src/api";
import {Auth,LedgerScreen,WalletsScreen} from "./src/screens/Core";
import {BudgetScreen,ReportsScreen,SettingsScreen} from "./src/screens/Features";
import {AppLock} from "./src/AppLock";
import {useTheme} from "./src/theme";
import {Icon,type IconName} from "./src/brand";
import {Words,Sheet,ActionRow,Confirm} from "./src/LedgerUI";
import {Btn} from "./src/components";
import {TransactionEditor,type EditResult} from "./src/TransactionEditor";
import {sortTx,isoLocal,type Books,type DraftRoute,type Tx,type Category,type Wallet,type Tag} from "./src/ledger";

type Tab="ledger"|"wallets"|"plan"|"reports";
const tabs:readonly [Tab,IconName,string][]=[["ledger","menu","Sổ"],["wallets","wallet","Ví"],["reports","reports","Báo cáo"],["plan","goal","Kế hoạch"]];
type SessionProps={api:ApiClient;onLogout:()=>void;onReset:()=>void;settings:boolean;setSettings:(v:boolean)=>void};
function Notebook({api,onLogout,onReset,settings,setSettings}:SessionProps){
  const c=useTheme();
  const [tab,T]=useState<Tab>("ledger"),[seen,V]=useState<Set<Tab>>(()=>new Set(["ledger"]));
  const [edit,E]=useState<DraftRoute|null>(null),[demoSheet,DS]=useState(false),[confirm,CF]=useState<"reset"|"exit"|null>(null);
  const [revision,R]=useState(0),[loading,L]=useState(true),[error,X]=useState(""),[books,B]=useState<Books|null>(null),[notice,N]=useState<EditResult|null>(null);
  const [ledgerDate,dateContext]=useState<string|undefined>(),[walletContext,setWallet]=useState<string|undefined>();
  const refresh=useCallback(()=>R(v=>v+1),[]);
  useEffect(()=>{let live=true;L(true);X("");
    Promise.all([api.get<Wallet[]>("/wallets"),api.get<Category[]>("/categories"),api.get<Tag[]>("/tags"),api.get<Tx[]>("/transactions")]).then(([wallets,categories,tags,transactions])=>{if(live)B({wallets,categories,tags,transactions:sortTx(transactions)});}).catch(e=>{if(live)X((e as Error).message);}).finally(()=>{if(live)L(false);});
    return ()=>{live=false;};},[api,revision]);
  useEffect(()=>{if(!notice)return;AccessibilityInfo.announceForAccessibility?.(notice.message);const h=setTimeout(()=>N(null),7000);return()=>clearTimeout(h);},[notice]);
  const normal=!settings&&!edit;
  const unavailable=tab==="ledger"&&ledgerDate&&ledgerDate>isoLocal()?"Ngày trong tương lai":tab==="wallets"&&books?.wallets.some(w=>w.id===walletContext&&w.archived)?"Ví đã lưu trữ":"";
  // Child screens handle their in-tab back stacks first. Overlays never replace the active tab.
  const backState=useRef({normal,tab});backState.current={normal,tab};
  // Register once, before individual tab screens mount. Android dispatches in reverse order;
  // re-registering here on tab switches would steal Back from a preserved drill-down.
  useEffect(()=>{const h=BackHandler.addEventListener("hardwareBackPress",()=>{if(!backState.current.normal||backState.current.tab==="ledger")return false;T("ledger");return true;});return()=>h.remove();},[]);
  const setTab=(to:Tab)=>{N(null);V(old=>old.has(to)?old:new Set([...old,to]));T(to);};
  const open=(r:DraftRoute)=>{N(null);E(r);};
  const saved=(s:EditResult)=>{E(null);N(s);refresh();};
  const changed=(message:string)=>{N({message});refresh();};
  const logout=()=>{if(api.isDemo)CF("exit");else onLogout();};
  const visible=(k:Tab)=>tab===k&&normal;
  const panel=(k:Tab,children:React.ReactNode)=>seen.has(k)?<View key={k} accessibilityElementsHidden={!visible(k)} importantForAccessibility={visible(k)?"auto":"no-hide-descendants"} style={{flex:1,display:visible(k)?"flex":"none"}}>{children}</View>:null;
  const shared={api,onChanged:refresh,onLogout:logout,refreshKey:revision};
  return <View style={{flex:1}}>
    {!books?<View style={{flex:1,justifyContent:"center",alignItems:"center",gap:12,padding:20}}>{loading?<><ActivityIndicator color={c.ink}/><Words muted>Đang mở sổ…</Words></>:<><Words header size={21} weight="700">Chưa mở được sổ</Words><Words muted>{error||"Kiểm tra kết nối và thử lại."}</Words><Btn primary title="Thử lại" onPress={refresh}/><Btn title="Đăng xuất" onPress={logout}/></>}</View>:<>
    <View style={{flex:1}}>
      {panel("ledger",<LedgerScreen books={books} active={visible("ledger")} onRefresh={refresh} refreshing={loading} onEdit={open} onDateContext={dateContext} onSettings={()=>{N(null);setSettings(true);}} onDemo={api.isDemo?()=>DS(true):undefined}/>)}
      {panel("wallets",<WalletsScreen api={api} books={books} active={visible("wallets")} onRefresh={refresh} refreshing={loading} onEdit={open} onWalletContext={setWallet} onChanged={changed}/>)}
      {panel("reports",<ReportsScreen {...shared} active={visible("reports")} onEditTransaction={tx=>open({tx})}/>)}
      {panel("plan",<BudgetScreen {...shared} active={visible("plan")} onEditTransaction={tx=>open({tx})}/>)}
      {normal&&<View pointerEvents="box-none" style={{position:"absolute",right:16,bottom:12,alignItems:"flex-end"}}><Pressable accessibilityRole="button" accessibilityLabel={unavailable||"Ghi khoản"} accessibilityState={{disabled:!!unavailable}} disabled={!!unavailable} onPress={()=>open({date:tab==="ledger"?ledgerDate:undefined,walletId:tab==="wallets"?walletContext:undefined})} style={({pressed})=>({flexDirection:"row",alignItems:"center",justifyContent:"center",gap:6,minHeight:47,paddingHorizontal:16,borderRadius:24,backgroundColor:c.ink,opacity:unavailable?.62:pressed?.75:1})}><Icon name={unavailable?"info":"plus"} size={19} color={c.bg}/><Text style={{color:c.bg,fontSize:14,fontWeight:"700"}}>{unavailable||"Ghi khoản"}</Text></Pressable></View>}
      {settings&&<SettingsScreen {...shared} active={!edit} onClose={()=>setSettings(false)} onResetDemo={()=>CF("reset")}/>}
      {edit&&<TransactionEditor api={api} books={books} route={edit} onClose={()=>E(null)} onSaved={saved} onCatalogChange={refresh}/>}
    </View>
    {!!error&&!edit&&<View style={{paddingHorizontal:16,paddingVertical:4,flexDirection:"row",alignItems:"center",gap:10}}><Words danger size={13} style={{flex:1}}>Chưa cập nhật được sổ. Dữ liệu có thể đã cũ.</Words><Pressable accessibilityRole="button" onPress={refresh} style={{minHeight:44,justifyContent:"center"}}><Words weight="700" size={14}>Thử lại</Words></Pressable></View>}
    {notice&&normal&&<View accessibilityLiveRegion="polite" style={{flexDirection:"row",alignItems:"center",gap:8,paddingHorizontal:16,backgroundColor:c.surface,minHeight:44,borderTopWidth:.6,borderColor:c.border}}><Icon name="check" size={17}/><Words size={14} style={{flex:1}}>{notice.message}</Words>{notice.review&&<Pressable accessibilityRole="button" accessibilityLabel="Xem giao dịch vừa lưu" onPress={()=>open({tx:notice.review})} style={{minHeight:46,paddingHorizontal:6,justifyContent:"center"}}><Words weight="700" size={14}>Xem lại</Words></Pressable>}</View>}
    {normal&&<View style={{flexDirection:"row",borderTopWidth:.8,borderColor:c.border,paddingTop:4,paddingBottom:3,backgroundColor:c.bg}}>{tabs.map(([k,g,n])=><Pressable key={k} accessibilityRole="tab" accessibilityState={{selected:k===tab}} accessibilityLabel={n} accessibilityHint={"Đi đến phần "+n} onPress={()=>setTab(k)} style={({pressed})=>({flex:1,minHeight:50,alignItems:"center",justifyContent:"center",gap:2,opacity:pressed?.65:1})}><Icon name={g} size={21} color={k===tab?c.ink:c.muted}/><Words size={11} weight={k===tab?"700":"400"} muted={k!==tab}>{n}</Words></Pressable>)}</View>}
    </>}
    {demoSheet&&<Sheet title="Dữ liệu mẫu" onClose={()=>DS(false)}><Words muted>Demo chạy trên điện thoại, không kết nối máy chủ. Các thay đổi mất khi thoát hoặc khởi động lại. Không nhập thông tin tài chính thật.</Words><ActionRow label="Đặt lại dữ liệu mẫu" icon="restore" onPress={()=>{DS(false);CF("reset");}}/><ActionRow label="Thoát demo" icon="logout" onPress={()=>{DS(false);CF("exit");}}/></Sheet>}
    {confirm&&<Confirm title={confirm==="reset"?"Đặt lại dữ liệu mẫu?":"Thoát demo?"} detail="Các thay đổi trong bản dùng thử sẽ mất. Dữ liệu tài khoản thật không bị ảnh hưởng." confirm={confirm==="reset"?"Đặt lại":"Thoát demo"} cancel={()=>CF(null)} action={()=>{const resetting=confirm==="reset";CF(null);if(resetting)onReset();else onLogout();}}/>}
  </View>;
}
function SessionView({api,session,onReset}:{api:ApiClient;session:Session;onReset:()=>void}){
  const [settings,S]=useState(false);
  const logout=()=>{void api.logout().catch(()=>Alert.alert("Đăng xuất","Đã xóa phiên trên thiết bị."));};
  const body=<Notebook api={api} settings={settings} setSettings={S} onReset={onReset} onLogout={logout}/>;
  return api.isDemo?body:<AppLock id={session.user.id} settings={settings} logout={logout}>{body}</AppLock>;
}
export default function App(){
  const c=useTheme(),[api]=useState(()=>new ApiClient()),[session,S]=useState<Session|null>(null),[boot,B]=useState(true),[generation,G]=useState(0);
  useEffect(()=>{api.onAuth=S;const start=async()=>{try{await api.boot();}catch{Alert.alert("Không thể khôi phục phiên","Vui lòng đăng nhập lại.");}finally{B(false);}};void start();return()=>{api.onAuth=()=>{};};},[api]);
  return <SafeAreaProvider><SafeAreaView style={{flex:1,backgroundColor:c.bg}}><StatusBar barStyle={c.dark?"light-content":"dark-content"}/>{boot?<View style={{flex:1,alignItems:"center",justifyContent:"center"}}><ActivityIndicator color={c.ink}/></View>:session?<SessionView key={session.user.id+":"+generation} api={api} session={session} onReset={()=>{api.resetDemo();G(x=>x+1);}}/>:<Auth api={api}/>}</SafeAreaView></SafeAreaProvider>;
}
