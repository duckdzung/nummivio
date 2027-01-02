import React,{useState,useEffect,useCallback,useRef} from "react";
import {View,StatusBar,ActivityIndicator,AccessibilityInfo,Keyboard,Platform,StyleSheet,useWindowDimensions} from "react-native";
import {GestureHandlerRootView} from "react-native-gesture-handler";
import {Pressable} from "./src/Pressable";
import {BackHandler} from "./src/back";
import {SafeAreaProvider,SafeAreaView} from "react-native-safe-area-context";
import {ApiClient,type Session} from "./src/api";
import {errorMessage} from "./src/errors";
import {DraftVault,type EntryDraft} from "./src/draft";
import {ErrorBoundary} from "./src/ErrorBoundary";
import {WalletEditor} from "./src/WalletEditor";
import {Auth,LedgerScreen,WalletsScreen} from "./src/screens/Core";
import {BudgetScreen,ReportsScreen,SettingsScreen} from "./src/screens/Features";
import {AppLock} from "./src/AppLock";
import {ThemeProvider,useTheme,contentFrame,font,space,radius} from "./src/theme";
import {Icon,BrandLoading,StateArt,type IconName} from "./src/brand";
import {Words,useHorizontalSwipe,SwipeIsolationProvider} from "./src/LedgerUI";
import {Btn} from "./src/components";
import {MotionProvider,MotionPresence,MotionGlyph,MotionMark,TabPager,useIsPresent} from "./src/motion";
import {AppText as Text,FontLoader,TypographyScope} from "./src/Typography";
import {TransactionDetail} from "./src/TransactionDetail";
import {TransactionEditor,type EditResult} from "./src/TransactionEditor";
import type {MoveTransaction,TransactionPosition} from "./src/transactionOrder";
import {randomUUID} from "./src/uuid";
import {DesktopNav} from "./src/DesktopNav";
import {GutterProvider,gutterFor,panelWidth,useDesktop,useSplit} from "./src/layout";
import {spendable,sortTx,makeIndex,canRestore,withEntry,withoutEntry,isoLocal,dayDisplay,type Books,type DraftRoute,type Tx,type Category,type Wallet} from "./src/ledger";

type Tab="ledger"|"wallets"|"plan"|"reports";
const tabs:readonly [Tab,IconName,string][]=[["ledger","ledger","Sổ"],["wallets","wallet","Ví"],["reports","reports","Báo cáo"],["plan","plan","Kế hoạch"]];
type Toast=EditResult&{failed?:boolean;undo?:{tx:Tx;key:string};undoPosition?:{id:string;position:TransactionPosition}};
type SessionProps={api:ApiClient;owner:string;drafts:DraftVault;onLogout:()=>void;onSignedOutFeedback:(message:string)=>void;settings:boolean;setSettings:(v:boolean)=>void};
function Notebook({api,owner,drafts,onLogout,onSignedOutFeedback,settings,setSettings}:SessionProps){
  const c=useTheme(),{fontScale}=useWindowDimensions(),desktop=useDesktop(),split=useSplit(),[pageWidth,PW]=useState(0);
  const [tab,T]=useState<Tab>("ledger"),[seen,V]=useState<Set<Tab>>(()=>new Set(["ledger","wallets","reports","plan"]));
  // An entry interrupted by a session expiry reopens where it was left.
  const [resumed,RS]=useState(()=>drafts.peek(owner)),present=useIsPresent();
  const [edit,E]=useState<DraftRoute|null>(resumed?.route||null),[starter,ST]=useState<DraftRoute|null>(null),[detail,DT]=useState<Tx|null>(null),[reveal,VR]=useState<Tx|undefined>();
  const [revision,R]=useState(0),[loading,L]=useState(true),[error,X]=useState(""),[books,B]=useState<Books|null>(null),[notice,N]=useState<Toast|null>(null),[restoring,RT]=useState(false);
  const [ledgerDate,dateContext]=useState<string|undefined|null>(),[walletContext,setWallet]=useState<string|undefined>(),[reportsDeep,RD]=useState(false),[planDeep,PD]=useState(false),[reportsFailed,RF]=useState(false),[planFailed,PF]=useState(false),[calendarMode,CM]=useState(false);
  const deep=tab==="reports"?reportsDeep:tab==="plan"?planDeep:tab==="wallets"?!!walletContext:false;
  const refresh=useCallback(()=>R(v=>v+1),[]);
  // Counts entry changes made here. A full load that overlaps one may predate it, so it is repeated instead of shown.
  const edits=useRef(0),[entryChanges,EC]=useState(0);
  useEffect(()=>{let live=true;const started=edits.current;L(true);X("");
    Promise.all([api.get<Wallet[]>("/wallets"),api.get<Category[]>("/categories"),api.get<Tx[]>("/transactions")]).then(([wallets,categories,transactions])=>{if(!live)return;if(edits.current!==started){refresh();return;}B({wallets,categories,transactions:sortTx(transactions)});}).catch(e=>{if(live)X(errorMessage(e));}).finally(()=>{if(live)L(false);});
    return ()=>{live=false;};},[api,revision]);
  /** Shows a saved or deleted entry at once. Only wallet balances still come from the server. */
  const applyEntry=useCallback((change:(transactions:Tx[])=>Tx[])=>{
    const mine=++edits.current;B(b=>b&&{...b,transactions:change(b.transactions)});EC(v=>v+1);
    api.get<Wallet[]>("/wallets").then(wallets=>{if(edits.current===mine)B(b=>b&&{...b,wallets});}).catch(e=>{if(edits.current===mine)X(errorMessage(e));});
  },[api]);
  useEffect(()=>{if(!notice)return;
    let alive=true;let timer:ReturnType<typeof setTimeout>|undefined;
    if(Platform.OS!=="android")AccessibilityInfo.announceForAccessibility?.(notice.message);
    const duration=notice.undo||notice.undoPosition?8000:notice.review?5500:3300;
    const schedule=(ms:number)=>{if(alive)timer=setTimeout(()=>N(null),ms);};
    if(Platform.OS==="android"&&AccessibilityInfo.getRecommendedTimeoutMillis)AccessibilityInfo.getRecommendedTimeoutMillis(duration).then(schedule).catch(()=>schedule(duration));else schedule(duration);
    return()=>{alive=false;if(timer)clearTimeout(timer);};
  },[notice]);
  // On desktop an open entry sits beside the page, which stays usable.
  const normal=!settings&&!edit&&(desktop||!detail);
  const unavailable=tab==="ledger"&&ledgerDate===null?"Chọn ngày trong lịch":"";
  const backState=useRef({normal,tab});backState.current={normal,tab};
  useEffect(()=>{if(!present)return;const h=BackHandler.addEventListener("hardwareBackPress",()=>{if(!backState.current.normal||backState.current.tab==="ledger")return false;setTab("ledger");return true;},{browserOnly:true});return()=>h.remove();},[present]);
  const tabRef=useRef<Tab>("ledger");
  const setTab=(to:Tab)=>{if(to===tabRef.current)return;Keyboard.dismiss();N(null);tabRef.current=to;V(old=>old.has(to)?old:new Set([...old,to]));T(to);
  };
  const swipeBlock=useRef(false),swipe=useHorizontalSwipe({enabled:false,root:true,blocked:swipeBlock,onStep:step=>{const i=tabs.findIndex(t=>t[0]===tabRef.current)+step;if(i>=0&&i<tabs.length)setTab(tabs[i][0]);}});
  const open=(r:DraftRoute)=>{Keyboard.dismiss();N(null);if(r.tx)DT(r.tx);else if(!books?.wallets.some(spendable))ST(r);else E(r);};
  const keepDraft=useCallback((route:DraftRoute,entry:EntryDraft|null)=>{if(entry)drafts.keep(owner,route,entry);else drafts.clear();},[owner,drafts]);
  const editing=useCallback((entry:EntryDraft|null)=>{unsaved.current=!!entry;if(edit)keepDraft(edit,entry);},[edit,keepDraft]);
  // A browser tab can be left without notice, and a page left open can fall behind another device.
  const unsaved=useRef(false);
  useEffect(()=>{if(Platform.OS!=="web")return;
    let hiddenAt=0;
    const visibility=()=>{if(document.hidden)hiddenAt=Date.now();else if(hiddenAt&&Date.now()-hiddenAt>30000)refresh();};
    const leaving=(e:BeforeUnloadEvent)=>{if(unsaved.current)e.preventDefault();};
    document.addEventListener("visibilitychange",visibility);window.addEventListener("beforeunload",leaving);
    return()=>{document.removeEventListener("visibilitychange",visibility);window.removeEventListener("beforeunload",leaving);};
  },[refresh]);
  const leaveEditor=()=>{unsaved.current=false;drafts.clear();RS(null);E(null);};
  const saved=(s:EditResult)=>{if(tab==="ledger"&&edit&&!edit.tx&&s.review)VR(s.review);if(detail)DT(s.review||null);leaveEditor();N(s);const tx=s.review;if(tx)applyEntry(ts=>withEntry(ts,tx));else refresh();};
  const clearReveal=useCallback(()=>VR(undefined),[]);
  const calendarChanged=useCallback((value:boolean)=>{CM(value);N(null);},[]);
  const feedback=useCallback((message:string)=>{if(message.trim())N({message});},[]);
  const changed=useCallback((message?:string)=>{refresh();if(message)feedback(message);},[refresh,feedback]);
  const moving=useRef(false);
  const moveTransaction:MoveTransaction=async(id,position,{undoing,afterLanding}={})=>{
    if(moving.current||!books)return false;
    const source=books.transactions.find(tx=>tx.id===id);
    if(!source)return false;
    const day=books.transactions.filter(tx=>tx.date===source.date);
    const at=day.findIndex(tx=>tx.id===id);
    const previous=day[at-1],next=day[at+1];
    const original:TransactionPosition|undefined=previous?{anchorId:previous.id,placement:"AFTER"}:next?{anchorId:next.id,placement:"BEFORE"}:undefined;
    moving.current=true;
    try{
      const entries=await api.patch<Tx[]>("/transactions/"+id+"/position",position);
      if(afterLanding)await afterLanding;
      const positions=new Map(entries.map(entry=>[entry.id,entry]));
      ++edits.current;
      B(b=>b&&{...b,transactions:sortTx(b.transactions.map(tx=>{
        const saved=positions.get(tx.id);
        return saved?.date===tx.date&&saved.sortOrder!==tx.sortOrder?{...tx,sortOrder:saved.sortOrder}:tx;
      }))});
      EC(v=>v+1);
      N({message:undoing?"Đã hoàn tác đổi vị trí.":"Đã đổi vị trí giao dịch.",undoPosition:!undoing&&original?{id,position:original}:undefined});
      return true;
    }catch(e){
      if(afterLanding)await afterLanding;
      N({message:"Chưa đổi được thứ tự. "+errorMessage(e),undoPosition:undoing?{id,position}:undefined,failed:true});
      return false;
    }finally{moving.current=false;}
  };
  /** Reposts the deleted entry under its original key, so a repeated tap or retry cannot duplicate it. */
  const deleted=()=>{const tx=detail,undo=tx&&books&&canRestore(tx,makeIndex(books))?{tx,key:tx.clientRequestId||randomUUID()}:undefined;DT(d=>d?.id===tx?.id?null:d);if(tx)applyEntry(ts=>withoutEntry(ts,tx.id));N({message:"Đã xóa giao dịch.",undo});};
  const restore=async(undo:NonNullable<Toast["undo"]>)=>{
    if(restoring)return;RT(true);const t=undo.tx;
    try{const tx=await api.post<Tx>("/transactions",{type:t.type,amount:t.amount,walletId:t.walletId,toWalletId:t.toWalletId||null,categoryId:t.categoryId||null,date:t.date,note:t.note||"",tagIds:t.tagIds||[],clientRequestId:undo.key});N({message:"Đã khôi phục giao dịch.",review:tx});applyEntry(ts=>withEntry(ts,tx));}
    catch(e){N({message:"Chưa khôi phục được. "+errorMessage(e),undo,failed:true});}finally{RT(false);}
  };
  // A page that already shows its own load error also offers the retry.
  const pageError=normal&&(tab==="reports"&&reportsFailed||tab==="plan"&&planFailed);
  const visible=(k:Tab)=>tab===k&&normal&&present;
  const panel=(k:Tab,children:React.ReactNode)=>({key:k,body:seen.has(k)?children:null});
  // Reports and Plan load their own data, so a hidden one waits until it is opened.
  const changesSeen=useRef({reports:0,plan:0}),refreshKey=revision+entryChanges;
  if(tab==="reports"||tab==="plan")changesSeen.current[tab]=refreshKey;
  const shared={api,onChanged:changed,onFeedback:feedback,onLogout,refreshKey};
  const goTo=(k:Tab)=>{setSettings(false);DT(null);setTab(k);};
  const addDate=tab==="ledger"&&!settings?ledgerDate||undefined:undefined;
  const side=[desktop?{position:"absolute" as const,top:0,bottom:0,right:0,width:panelWidth,borderLeftWidth:StyleSheet.hairlineWidth,borderColor:c.border}:StyleSheet.absoluteFillObject,{backgroundColor:c.bg}];
  return <View style={{flex:1}}>
    {!books?<View style={{flex:1,justifyContent:"center",alignItems:"center",gap:space.md,padding:20}}>{loading?<BrandLoading/>:<><StateArt name={Platform.OS==="web"&&typeof navigator!=="undefined"&&navigator.onLine===false?"offline":"error"} title="Chưa mở được sổ" description={error||"Kiểm tra kết nối và thử lại."}/><Btn primary title="Thử lại" onPress={refresh}/><Btn title="Đăng xuất" onPress={onLogout}/></>}</View>:<>
    <View style={{flex:1,flexDirection:"row"}}>
    {desktop&&<DesktopNav items={tabs.map(([key,icon,label])=>({key,icon,label}))} selected={tab} onSelect={k=>goTo(k as Tab)} addLabel={addDate&&addDate!==isoLocal()?"Ghi khoản "+addDate.slice(8,10)+"/"+addDate.slice(5,7):"Ghi khoản"} addDisabled={!settings&&!!unavailable} onAdd={()=>open({date:addDate})} settings={settings} onSettings={()=>{Keyboard.dismiss();N(null);DT(null);setSettings(true);}} onRefresh={refresh} refreshing={loading} disabled={!!edit}/>}
    <View style={{flex:1,minWidth:0}}>
    <View style={{flex:1,overflow:"hidden"}}><GutterProvider value={desktop?gutterFor(pageWidth):20}><View onLayout={e=>PW(e.nativeEvent.layout.width)} style={{flex:1,marginRight:split&&(detail||edit)?panelWidth:0}}><SwipeIsolationProvider value={()=>{swipeBlock.current=true;}}><TabPager visible={normal} selected={tab} background={c.bg} pages={[
       panel("ledger",<LedgerScreen books={books} active={visible("ledger")} onRefresh={refresh} refreshing={loading} onEdit={open} onMove={moveTransaction} onDateContext={dateContext} onCalendarModeChange={calendarChanged} revealTx={reveal} onRevealDone={clearReveal} onSettings={desktop?undefined:()=>{Keyboard.dismiss();N(null);setSettings(true);}}/>),
      panel("wallets",<WalletsScreen api={api} books={books} active={visible("wallets")} onRefresh={refresh} refreshing={loading} onEdit={open} onWalletContext={setWallet} onChanged={changed}/>),
      panel("reports",<ReportsScreen {...shared} refreshKey={changesSeen.current.reports} onDepthChange={RD} onRefresh={refresh} onLoadError={RF} active={visible("reports")} onEditTransaction={tx=>open({tx})}/>),
      panel("plan",<BudgetScreen {...shared} refreshKey={changesSeen.current.plan} onDepthChange={PD} onRefresh={refresh} onLoadError={PF} active={visible("plan")} onEditTransaction={tx=>open({tx})}/>)]}/>
      </SwipeIsolationProvider>
      <MotionPresence kind="screen" interactive={!edit&&!detail} style={[StyleSheet.absoluteFillObject,{backgroundColor:c.bg,zIndex:3}]}>{settings&&<SettingsScreen {...shared} onSignedOutFeedback={onSignedOutFeedback} active={!edit&&present} onClose={()=>setSettings(false)}/>}</MotionPresence>
      </View></GutterProvider>
      {desktop&&edit&&<View style={[StyleSheet.absoluteFillObject,{backgroundColor:"rgba(0,0,0,.12)",zIndex:3}]}/>}
      <MotionPresence kind="screen" interactive={!edit} style={[side,{zIndex:4}]}>{detail&&<TransactionDetail key={detail.id} api={api} books={books} tx={detail} onBack={()=>{N(n=>n?.undoPosition?n:null);DT(null);}} onEdit={()=>{N(null);E({tx:detail});}} onDeleted={deleted} onMove={moveTransaction}/>}</MotionPresence>
      <MotionPresence kind={desktop?"screen":"editor"} style={[side,{zIndex:5}]}>{edit&&<TransactionEditor api={api} books={books} route={edit} resume={resumed?.entry} onDraft={editing} onClose={leaveEditor} onSaved={saved} onCatalogChange={refresh}/>}</MotionPresence>
      <View pointerEvents="box-none" style={{position:"absolute",left:12,right:12,bottom:(detail||settings||deep||tab==="plan"||tab==="reports")?Math.max(94,Math.ceil(56*fontScale+24)):10,alignItems:"center",zIndex:20}}>
        <MotionPresence kind="toast" style={{width:"100%",maxWidth:460}}>{notice&&!edit&&<View accessibilityLiveRegion={Platform.OS==="android"?"polite":"none"} style={{width:"100%",maxWidth:460,backgroundColor:c.ink,borderRadius:radius.control,paddingLeft:13,paddingRight:4,minHeight:48,flexDirection:"row",alignItems:"center",gap:space.sm,elevation:4}}>
          <Icon name={notice.failed?"info":"check"} size={18} color={c.bg}/><Text style={{flex:1,color:c.bg,fontSize:font.small,fontWeight:"500",paddingVertical:9}}>{notice.message}</Text>
          {notice.review&&!detail&&<Pressable accessibilityRole="button" accessibilityLabel="Xem giao dịch vừa lưu" onPress={()=>open({tx:notice.review})} style={{minHeight:48,justifyContent:"center",paddingHorizontal:5}}><Text style={{fontSize:font.small,color:c.bg,fontWeight:"600"}}>Xem lại</Text></Pressable>}
           {notice.undo&&<Pressable accessibilityRole="button" accessibilityLabel="Hoàn tác xóa giao dịch" accessibilityState={{disabled:restoring,busy:restoring}} disabled={restoring} onPress={()=>void restore(notice.undo!)} style={{minHeight:48,minWidth:48,justifyContent:"center",paddingHorizontal:5}}><Text style={{fontSize:font.small,color:c.bg,fontWeight:"600"}}>{restoring?"Đang hoàn tác…":notice.failed?"Thử lại":"Hoàn tác"}</Text></Pressable>}
           {notice.undoPosition&&<Pressable accessibilityRole="button" accessibilityLabel="Hoàn tác đổi vị trí" onPress={()=>void moveTransaction(notice.undoPosition!.id,notice.undoPosition!.position,{undoing:true})} style={{minHeight:48,justifyContent:"center",paddingHorizontal:5}}><Text style={{fontSize:font.small,color:c.bg,fontWeight:"600"}}>{notice.failed?"Thử lại":"Hoàn tác"}</Text></Pressable>}
          <Pressable accessibilityRole="button" accessibilityLabel="Ẩn thông báo" onPress={()=>N(null)} style={{width:48,height:48,justifyContent:"center",alignItems:"center"}}><Icon name="close" size={19} color={c.bg}/></Pressable>
        </View>}</MotionPresence>
      </View>
    </View>
    {!!error&&!edit&&!pageError&&<View style={{paddingHorizontal:16,paddingVertical:4,flexDirection:"row",alignItems:"center",gap:space.md}}><Words danger size={font.small} style={{flex:1}}>Chưa cập nhật được sổ. Dữ liệu có thể đã cũ.</Words><Pressable accessibilityRole="button" onPress={refresh} style={{minHeight:48,minWidth:48,alignItems:"center",justifyContent:"center"}}><Words weight="700" size={font.label}>Thử lại</Words></Pressable></View>}
    {!desktop&&normal&&!deep&&<View style={{flexDirection:"row",borderTopWidth:.5,borderColor:c.border,paddingHorizontal:5,paddingTop:5,paddingBottom:4,backgroundColor:c.bg,alignItems:"center"}}>
      {tabs.map(([k,g,n],i)=><React.Fragment key={k}>
        {i===2&&<Pressable accessibilityRole="button" accessibilityLabel={unavailable||"Ghi khoản"} accessibilityHint={tab==="ledger"&&ledgerDate?"Ghi khoản ngày "+dayDisplay(ledgerDate,true):"Ghi khoản hôm nay"} accessibilityState={{disabled:!!unavailable}} disabled={!!unavailable} onPress={()=>open({date:tab==="ledger"?ledgerDate||undefined:undefined})} style={({pressed})=>({flex:1,minHeight:54,alignItems:"center",justifyContent:"center",gap:space.xxs,opacity:unavailable?.48:pressed?.7:1})}><View style={{width:42,height:42,borderRadius:radius.full,backgroundColor:c.action,alignItems:"center",justifyContent:"center"}}><Icon name="plus" size={25} color={c.bg}/></View>{!unavailable&&tab==="ledger"&&ledgerDate&&ledgerDate!==isoLocal()&&<Text style={{fontSize:font.caption,color:c.muted}}>{ledgerDate.slice(8,10)+"/"+ledgerDate.slice(5,7)}</Text>}</Pressable>}
        <Pressable accessibilityRole="tab" accessibilityState={{selected:k===tab}} aria-selected={k===tab} accessibilityLabel={n} accessibilityHint={"Đi đến phần "+n} onPress={()=>setTab(k)} style={({pressed})=>({flex:1,minHeight:54,alignItems:"center",justifyContent:"center",gap:space.xs,opacity:pressed?.65:1})}><View style={{width:44,height:40,borderRadius:radius.control,alignItems:"center",justifyContent:"center",backgroundColor:k===tab?c.highlight:"transparent",borderWidth:k===tab?1:0,borderColor:c.ink}}><MotionGlyph active={k===tab}><Icon name={g} size={25} color={k===tab?c.ink:c.muted}/></MotionGlyph></View><MotionMark active={k===tab} color={c.ink}/></Pressable>
      </React.Fragment>)}
    </View>}
    </View></View>
    </>}
    {starter&&<WalletEditor api={api} intro="Cần có ví trước khi ghi khoản. Sau khi lưu ví, bạn sẽ ghi khoản tiếp." onClose={()=>ST(null)} onSaved={w=>{B(b=>b&&{...b,wallets:[...b.wallets,w]});ST(null);E({...starter,walletId:w.id});refresh();}}/>}
  </View>;
}
function SessionView({api,session,drafts,onSessionError,onSignedOutFeedback}:{api:ApiClient;session:Session;drafts:DraftVault;onSessionError:(s:string)=>void;onSignedOutFeedback:(s:string)=>void}){
  const [settings,S]=useState(false);
  const logout=()=>{void api.logout().catch(()=>onSessionError("Đã xóa phiên trên thiết bị. Không thể xác nhận đăng xuất từ máy chủ."));};
  const body=<Notebook api={api} owner={session.user.id} drafts={drafts} settings={settings} setSettings={S} onLogout={logout} onSignedOutFeedback={onSignedOutFeedback}/>;
  // A browser has no device lock to ask.
  return Platform.OS==="web"?body:<AppLock id={session.user.id} settings={settings} logout={logout}>{body}</AppLock>;
}
export default function App(){
  return <ThemeProvider><AppContent/></ThemeProvider>;
}
function AppContent(){
  const c=useTheme(),desktop=useDesktop(),[api]=useState(()=>new ApiClient()),[drafts]=useState(()=>new DraftVault()),[session,S]=useState<Session|null>(null),[boot,B]=useState(true),[sessionError,SE]=useState(""),[sessionSuccess,SS]=useState("");
  useEffect(()=>{api.onAuth=(value,reason)=>{
      S(value);
      if(value){SE("");SS("");drafts.claim(value.user.id);}
      else if(reason==="expired"){SS("");SE("Phiên đăng nhập đã hết hạn. Đăng nhập lại để tiếp tục."+(drafts.pending?" Khoản đang ghi vẫn được giữ.":""));}
      else drafts.clear();
    };
    const start=async()=>{try{await api.boot();}catch{SE("Không thể khôi phục phiên. Vui lòng đăng nhập lại.");}finally{B(false);}};void start();return()=>{api.onAuth=()=>{};};},[api,drafts]);
  return <GestureHandlerRootView style={{flex:1}}><FontLoader><TypographyScope><SafeAreaProvider><MotionProvider><SafeAreaView style={{flex:1,backgroundColor:c.bg}}><StatusBar barStyle={c.dark?"light-content":"dark-content"}/><View style={[contentFrame,desktop&&{maxWidth:session?"100%" as const:440}]}>{boot?<View style={{flex:1,alignItems:"center",justifyContent:"center"}}><BrandLoading/></View>:session?<ErrorBoundary key={session.user.id} onLogout={()=>void api.logout().catch(()=>{})}><SessionView drafts={drafts} api={api} session={session} onSessionError={s=>{SS("");SE(s);}} onSignedOutFeedback={s=>{SE("");SS(s);}}/></ErrorBoundary>:<Auth api={api} sessionMessage={sessionError} sessionSuccess={sessionSuccess}/>}</View></SafeAreaView></MotionProvider></SafeAreaProvider></TypographyScope></FontLoader></GestureHandlerRootView>;
}
