import React,{useState,useEffect,useCallback,useRef} from "react";
import {View,Pressable,StatusBar,ActivityIndicator,AccessibilityInfo,BackHandler,Keyboard,Animated,Easing,Platform,useWindowDimensions} from "react-native";
import {SafeAreaProvider,SafeAreaView} from "react-native-safe-area-context";
import {ApiClient,type Session} from "./src/api";
import {Auth,LedgerScreen,WalletsScreen} from "./src/screens/Core";
import {BudgetScreen,ReportsScreen,SettingsScreen} from "./src/screens/Features";
import {AppLock} from "./src/AppLock";
import {useTheme} from "./src/theme";
import {Icon,BrandLoading,StateArt,type IconName} from "./src/brand";
import {Words,Sheet,ActionRow,Confirm,IconButton,useReducedMotion,useHorizontalSwipe,SwipeIsolationProvider} from "./src/LedgerUI";
import {Btn} from "./src/components";
import {AppText as Text,FontLoader,TypographyScope} from "./src/Typography";
import {TransactionDetail} from "./src/TransactionDetail";
import {TransactionEditor,type EditResult} from "./src/TransactionEditor";
import {sortTx,isoLocal,dayDisplay,type Books,type DraftRoute,type Tx,type Category,type Wallet} from "./src/ledger";

type Tab="ledger"|"wallets"|"plan"|"reports";
const tabs:readonly [Tab,IconName,string][]=[["ledger","ledger","Sổ"],["wallets","wallet","Ví"],["reports","reports","Báo cáo"],["plan","plan","Kế hoạch"]];
type SessionProps={api:ApiClient;onLogout:()=>void;onReset:()=>void;onSignedOutFeedback:(message:string)=>void;settings:boolean;setSettings:(v:boolean)=>void};
function Notebook({api,onLogout,onReset,onSignedOutFeedback,settings,setSettings}:SessionProps){
  const c=useTheme(),reduce=useReducedMotion(),{fontScale}=useWindowDimensions();
  const [tab,T]=useState<Tab>("ledger"),[seen,V]=useState<Set<Tab>>(()=>new Set(["ledger"]));
  const [edit,E]=useState<DraftRoute|null>(null),[detail,DT]=useState<Tx|null>(null),[reveal,VR]=useState<Tx|undefined>(),[demoSheet,DS]=useState(false),[confirm,CF]=useState<"reset"|"exit"|null>(null);
  const [revision,R]=useState(0),[loading,L]=useState(true),[error,X]=useState(""),[books,B]=useState<Books|null>(null),[notice,N]=useState<EditResult|null>(null);
  const [ledgerDate,dateContext]=useState<string|undefined|null>(),[walletContext,setWallet]=useState<string|undefined>(),[reportsDeep,RD]=useState(false),[planDeep,PD]=useState(false),[calendarMode,CM]=useState(false);
  const deep=tab==="reports"?reportsDeep:tab==="plan"?planDeep:tab==="wallets"?!!walletContext:false;
  const hideAdd=tab==="reports"&&reportsDeep||tab==="plan"&&planDeep;
  const refresh=useCallback(()=>R(v=>v+1),[]);
  useEffect(()=>{let live=true;L(true);X("");
    Promise.all([api.get<Wallet[]>("/wallets"),api.get<Category[]>("/categories"),api.get<Tx[]>("/transactions")]).then(([wallets,categories,transactions])=>{if(live)B({wallets,categories,transactions:sortTx(transactions)});}).catch(e=>{if(live)X((e as Error).message);}).finally(()=>{if(live)L(false);});
    return ()=>{live=false;};},[api,revision]);
  const toastOpacity=useRef(new Animated.Value(1)).current;
  useEffect(()=>{if(!notice)return;
    toastOpacity.stopAnimation();toastOpacity.setValue(reduce?1:0);if(!reduce)Animated.timing(toastOpacity,{toValue:1,duration:140,useNativeDriver:Platform.OS!=="web"}).start();
    let alive=true;let timer:ReturnType<typeof setTimeout>|undefined;
    if(Platform.OS!=="android")AccessibilityInfo.announceForAccessibility?.(notice.message);
    const duration=notice.review?5500:3300;
    const schedule=(ms:number)=>{if(alive)timer=setTimeout(()=>N(null),ms);};
    if(Platform.OS==="android"&&AccessibilityInfo.getRecommendedTimeoutMillis)AccessibilityInfo.getRecommendedTimeoutMillis(duration).then(schedule).catch(()=>schedule(duration));else schedule(duration);
    return()=>{alive=false;if(timer)clearTimeout(timer);};
  },[notice,reduce,toastOpacity]);
  const normal=!settings&&!edit&&!detail;
  const unavailable=tab==="ledger"&&ledgerDate===null?"Chọn ngày trong lịch":tab==="ledger"&&ledgerDate&&ledgerDate>isoLocal()?"Ngày trong tương lai":tab==="wallets"&&books?.wallets.some(w=>w.id===walletContext&&w.archived)?"Ví đã lưu trữ":"";
  const backState=useRef({normal,tab});backState.current={normal,tab};
  useEffect(()=>{const h=BackHandler.addEventListener("hardwareBackPress",()=>{if(!backState.current.normal||backState.current.tab==="ledger")return false;setTab("ledger");return true;});return()=>h.remove();},[]);
  const motion=useRef(new Animated.Value(0)).current;
  const tabRef=useRef<Tab>("ledger");
  const setTab=(to:Tab)=>{if(to===tabRef.current)return;Keyboard.dismiss();N(null);const direction=tabs.findIndex(t=>t[0]===to)>tabs.findIndex(t=>t[0]===tabRef.current)?1:-1;tabRef.current=to;V(old=>old.has(to)?old:new Set([...old,to]));T(to);
    motion.stopAnimation();motion.setValue(reduce?0:direction*24);if(!reduce)Animated.timing(motion,{toValue:0,duration:180,easing:Easing.out(Easing.cubic),useNativeDriver:Platform.OS!=="web"}).start();
  };
  const swipeBlock=useRef(false),swipe=useHorizontalSwipe({enabled:normal&&!deep&&!(tab==="ledger"&&calendarMode),root:true,blocked:swipeBlock,onStep:step=>{const i=tabs.findIndex(t=>t[0]===tabRef.current)+step;if(i>=0&&i<tabs.length)setTab(tabs[i][0]);}});
  const open=(r:DraftRoute)=>{Keyboard.dismiss();N(null);if(r.tx)DT(r.tx);else E(r);};
  const saved=(s:EditResult)=>{if(tab==="ledger"&&edit&&!edit.tx&&s.review)VR(s.review);if(detail)DT(s.review||null);E(null);N(s);refresh();};
  const clearReveal=useCallback(()=>VR(undefined),[]);
  const calendarChanged=useCallback((value:boolean)=>{CM(value);N(null);},[]);
  const feedback=useCallback((message:string)=>{if(message.trim())N({message});},[]);
  const changed=useCallback((message?:string)=>{refresh();if(message)feedback(message);},[refresh,feedback]);
  const logout=()=>{if(api.isDemo)CF("exit");else onLogout();};
  const visible=(k:Tab)=>tab===k&&normal;
  const panel=(k:Tab,children:React.ReactNode)=>seen.has(k)?<View key={k} accessibilityElementsHidden={!visible(k)} importantForAccessibility={visible(k)?"auto":"no-hide-descendants"} style={{flex:1,display:visible(k)?"flex":"none"}}>{children}</View>:null;
  const shared={api,onChanged:changed,onFeedback:feedback,onLogout:logout,refreshKey:revision};
  return <View style={{flex:1}}>
    {!books?<View style={{flex:1,justifyContent:"center",alignItems:"center",gap:12,padding:20}}>{loading?<BrandLoading/>:<><StateArt name={Platform.OS==="web"&&typeof navigator!=="undefined"&&navigator.onLine===false?"offline":"error"} title="Chưa mở được sổ" description={error||"Kiểm tra kết nối và thử lại."}/><Btn primary title="Thử lại" onPress={refresh}/><Btn title="Đăng xuất" onPress={logout}/></>}</View>:<>
    <View style={{flex:1,overflow:"hidden"}} {...(normal?swipe:{})}><SwipeIsolationProvider value={()=>{swipeBlock.current=true;}}><Animated.View style={{flex:1,display:normal?"flex":"none",transform:[{translateX:motion}]}}>
      {panel("ledger",<LedgerScreen books={books} active={visible("ledger")} onRefresh={refresh} refreshing={loading} onEdit={open} onDateContext={dateContext} onCalendarModeChange={calendarChanged} revealTx={reveal} onRevealDone={clearReveal} onSettings={()=>{Keyboard.dismiss();N(null);setSettings(true);}} onDemo={api.isDemo?()=>DS(true):undefined}/>)}
      {panel("wallets",<WalletsScreen api={api} books={books} active={visible("wallets")} onRefresh={refresh} refreshing={loading} onEdit={open} onWalletContext={setWallet} onChanged={changed}/>)}
      {panel("reports",<ReportsScreen {...shared} onDepthChange={RD} active={visible("reports")} onEditTransaction={tx=>open({tx})}/>)}
      {panel("plan",<BudgetScreen {...shared} onDepthChange={PD} active={visible("plan")} onEditTransaction={tx=>open({tx})}/>)}
      </Animated.View></SwipeIsolationProvider>
      {settings&&<SettingsScreen {...shared} onSignedOutFeedback={onSignedOutFeedback} active={!edit} onClose={()=>setSettings(false)} onResetDemo={()=>CF("reset")}/>}
      {detail&&!edit&&<TransactionDetail api={api} books={books} tx={detail} onBack={()=>{N(null);DT(null);}} onEdit={()=>{N(null);E({tx:detail});}} onDeleted={()=>{DT(null);changed("Đã xóa giao dịch.");}}/>}
      {edit&&<TransactionEditor api={api} books={books} route={edit} onClose={()=>E(null)} onSaved={saved} onCatalogChange={refresh}/>}
      {notice&&!edit&&<View pointerEvents="box-none" style={{position:"absolute",left:12,right:12,bottom:(detail||settings||tab==="plan"||tab==="reports")?Math.max(94,Math.ceil(56*fontScale+24)):10,alignItems:"center",zIndex:20}}>
        <Animated.View accessibilityLiveRegion={Platform.OS==="android"?"polite":"none"} style={{width:"100%",maxWidth:460,backgroundColor:c.ink,borderRadius:12,paddingLeft:13,paddingRight:4,minHeight:48,flexDirection:"row",alignItems:"center",gap:7,opacity:toastOpacity,elevation:4}}>
          <Icon name="check" size={18} color={c.bg}/><Text style={{flex:1,color:c.bg,fontSize:13,fontWeight:"500",paddingVertical:9}}>{notice.message}</Text>
          {notice.review&&!detail&&<Pressable accessibilityRole="button" accessibilityLabel="Xem giao dịch vừa lưu" onPress={()=>open({tx:notice.review})} style={{minHeight:48,justifyContent:"center",paddingHorizontal:5}}><Text style={{fontSize:13,color:c.bg,fontWeight:"600"}}>Xem lại</Text></Pressable>}
          <Pressable accessibilityRole="button" accessibilityLabel="Ẩn thông báo" onPress={()=>N(null)} style={{width:48,height:48,justifyContent:"center",alignItems:"center"}}><Icon name="close" size={19} color={c.bg}/></Pressable>
        </Animated.View>
      </View>}
    </View>
    {!!error&&!edit&&<View style={{paddingHorizontal:16,paddingVertical:4,flexDirection:"row",alignItems:"center",gap:10}}><Words danger size={13} style={{flex:1}}>Chưa cập nhật được sổ. Dữ liệu có thể đã cũ.</Words><Pressable accessibilityRole="button" onPress={refresh} style={{minHeight:44,justifyContent:"center"}}><Words weight="700" size={14}>Thử lại</Words></Pressable></View>}
    {normal&&<View style={{flexDirection:"row",borderTopWidth:.5,borderColor:c.border,paddingHorizontal:5,paddingTop:5,paddingBottom:4,backgroundColor:c.bg,alignItems:"center"}}>
      {tabs.map(([k,g,n],i)=><React.Fragment key={k}>
        {i===2&&(hideAdd?<View style={{flex:1}}/>:<Pressable accessibilityRole="button" accessibilityLabel={unavailable||"Ghi khoản"} accessibilityHint={tab==="ledger"&&ledgerDate?"Ghi khoản ngày "+dayDisplay(ledgerDate,true):"Ghi khoản hôm nay"} accessibilityState={{disabled:!!unavailable}} disabled={!!unavailable} onPress={()=>open({date:tab==="ledger"?ledgerDate||undefined:undefined,walletId:tab==="wallets"?walletContext:undefined})} style={({pressed})=>({flex:1,minHeight:54,alignItems:"center",justifyContent:"center",gap:2,opacity:unavailable?.48:pressed?.7:1})}><View style={{width:42,height:42,borderRadius:21,backgroundColor:c.ink,alignItems:"center",justifyContent:"center"}}><Icon name="plus" size={25} color={c.bg}/></View>{!unavailable&&tab==="ledger"&&ledgerDate&&ledgerDate!==isoLocal()&&<Text style={{fontSize:11,color:c.muted}}>{ledgerDate.slice(8,10)+"/"+ledgerDate.slice(5,7)}</Text>}</Pressable>)}
        <Pressable accessibilityRole="tab" accessibilityState={{selected:k===tab}} aria-selected={k===tab} accessibilityLabel={n} accessibilityHint={"Đi đến phần "+n} onPress={()=>setTab(k)} style={({pressed})=>({flex:1,minHeight:54,alignItems:"center",justifyContent:"center",gap:3,opacity:pressed?.65:1})}><View style={{width:44,height:40,borderRadius:12,alignItems:"center",justifyContent:"center",backgroundColor:k===tab?c.surface:"transparent"}}><Icon name={g} size={25} color={k===tab?c.ink:c.muted}/></View><View style={{height:3,width:12,borderRadius:2,backgroundColor:k===tab?c.ink:"transparent"}}/></Pressable>
      </React.Fragment>)}
    </View>}
    </>}
    {demoSheet&&<Sheet title="Dữ liệu mẫu" onClose={()=>DS(false)}><Words muted>Demo chạy trên điện thoại, không kết nối máy chủ. Các thay đổi mất khi thoát hoặc khởi động lại. Không nhập thông tin tài chính thật.</Words><ActionRow label="Đặt lại dữ liệu mẫu" icon="restore" onPress={()=>{DS(false);CF("reset");}}/><ActionRow label="Thoát demo" icon="logout" onPress={()=>{DS(false);CF("exit");}}/></Sheet>}
    {confirm&&<Confirm title={confirm==="reset"?"Đặt lại dữ liệu mẫu?":"Thoát demo?"} detail="Các thay đổi trong bản dùng thử sẽ mất. Dữ liệu tài khoản thật không bị ảnh hưởng." confirm={confirm==="reset"?"Đặt lại":"Thoát demo"} cancel={()=>CF(null)} action={()=>{const resetting=confirm==="reset";CF(null);if(resetting)onReset();else onLogout();}}/>}
  </View>;
}
function SessionView({api,session,onReset,onSessionError,onSignedOutFeedback}:{api:ApiClient;session:Session;onReset:()=>void;onSessionError:(s:string)=>void;onSignedOutFeedback:(s:string)=>void}){
  const [settings,S]=useState(false);
  const logout=()=>{void api.logout().catch(()=>onSessionError("Đã xóa phiên trên thiết bị. Không thể xác nhận đăng xuất từ máy chủ."));};
  const body=<Notebook api={api} settings={settings} setSettings={S} onReset={onReset} onLogout={logout} onSignedOutFeedback={onSignedOutFeedback}/>;
  return api.isDemo?body:<AppLock id={session.user.id} settings={settings} logout={logout}>{body}</AppLock>;
}
export default function App(){
  const c=useTheme(),[api]=useState(()=>new ApiClient()),[session,S]=useState<Session|null>(null),[boot,B]=useState(true),[generation,G]=useState(0),[sessionError,SE]=useState(""),[sessionSuccess,SS]=useState("");
  useEffect(()=>{api.onAuth=value=>{S(value);if(value){SE("");SS("");}};const start=async()=>{try{await api.boot();}catch{SE("Không thể khôi phục phiên. Vui lòng đăng nhập lại.");}finally{B(false);}};void start();return()=>{api.onAuth=()=>{};};},[api]);
  return <FontLoader><TypographyScope><SafeAreaProvider><SafeAreaView style={{flex:1,backgroundColor:c.bg}}><StatusBar barStyle={c.dark?"light-content":"dark-content"}/>{boot?<View style={{flex:1,alignItems:"center",justifyContent:"center"}}><BrandLoading/></View>:session?<SessionView key={session.user.id+":"+generation} api={api} session={session} onSessionError={s=>{SS("");SE(s);}} onSignedOutFeedback={s=>{SE("");SS(s);}} onReset={()=>{api.resetDemo();G(x=>x+1);}}/>:<Auth api={api} sessionMessage={sessionError} sessionSuccess={sessionSuccess}/>}</SafeAreaView></SafeAreaProvider></TypographyScope></FontLoader>;
}
