import {productionRelease,registrationMode,passwordRecoveryEnabled} from "../releaseConfig";
import {SelectField,type SelectOption} from "../Selection";
import {RouteSwitcher} from "../motion";
import {EntryRow,DayTitle,DayFooter,type Group} from "../TransactionRows";
import {DraggableEntry,LedgerDragScroll,useTransactionReorder} from "../TransactionReorder";
import type {MoveTransaction} from "../transactionOrder";
import {DraxProvider} from "react-native-drax";
import React,{useMemo,useState,useEffect,useRef} from "react";
import {View,SectionList,ScrollView,RefreshControl,useWindowDimensions,Keyboard} from "react-native";
import {Pressable} from "../Pressable";
import {BackHandler} from "../back";
import {AppText as Text} from "../Typography";
import type {ApiClient} from "../api";
import {errorMessage,passwordProblem,emailProblem,passwordHint} from "../errors";
import {Page,Muted,Btn,Field} from "../components";
import {Empty} from "../secondary";
import {useTheme,font,space,radius} from "../theme";
import {useDesktop,useGutter} from "../layout";
import {Wordmark,Illustration,StateArt,Icon,categoryIcon,walletIcon} from "../brand";
import {Words,Heading,IconButton,Rule,Segment,SearchBox,Sheet,BottomSheet,ActionRow,Confirm} from "../LedgerUI";
import {FlowPair} from "../ReportVisualization";
import {MonthChooser,CalendarGrid} from "../Calendar";
import {WalletEditor} from "../WalletEditor";
import {SavingsBook,annualRate} from "../SavingsBook";
import {SavingsEditor} from "../SavingsEditor";
import {spendable,dayName,shortDate,isoLocal,monthLabel,shiftMonth,makeIndex,money,signed,sortTx,matches,groupDays,txAmount,walletPath,walletKinds,kindNames,type Index,type Wallet,type Tx,type Books,type DraftRoute} from "../ledger";
function ErrorLine({ s }: { s: string }) {
  const c = useTheme();
  return s ? (
    <Text accessibilityRole="alert" style={{ color: c.danger }}>
      {s}
    </Text>
  ) : null;
}
export function Auth({ api,sessionMessage,sessionSuccess }: { api: ApiClient;sessionMessage?:string;sessionSuccess?:string }) {
  const c = useTheme(),{width,height,fontScale}=useWindowDimensions();
  const [keyboardOpen,KO]=useState(false);
  useEffect(()=>{const show=Keyboard.addListener("keyboardDidShow",()=>KO(true)),hide=Keyboard.addListener("keyboardDidHide",()=>KO(false));return()=>{show.remove();hide.remove();};},[]);
  const [reg, R] = useState(false),
    [email, E] = useState(""),
    [pass, P] = useState(""),
    [name, N] = useState(""),
    [invite,Invite] = useState(""),
    [busy, B] = useState(false),
    [err, X] = useState("");
  const [recovery, setRecovery] = useState<"off" | "email" | "code">("off");
  const [code, setCode] = useState(""),[success,OK]=useState("");
  // Set while a new account waits for the code sent to its email.
  const [verification,VI]=useState<string|null>(null),[resent,RS]=useState(false);
  const [emailError,EE]=useState(""),[passError,PE]=useState("");
  const changeEmail=(value:string)=>{E(value);EE("");},changePass=(value:string)=>{P(value);PE("");};
  const resetErrors=()=>{X("");EE("");PE("");};
  /** Checks only what the server would reject, before sending anything. */
  function fieldsValid(checkEmail:boolean,checkPassword:boolean){
    const e=checkEmail?emailProblem(email):"",p=checkPassword?passwordProblem(pass):"";
    EE(e);PE(p);return !e&&!p;
  }
  async function recover() {
    X("");
    if(!fieldsValid(recovery==="email",recovery==="code"))return;
    B(true);
    try {
      if (recovery === "email") {
        await api.post("/auth/forgot-password", { email: email.trim() });
        setRecovery("code");
        P("");
      } else {
        await api.post("/auth/reset-password", {
          token: code.trim(),
          newPassword: pass,
        });
        setCode("");
        P("");
        setRecovery("off");
        OK("Mật khẩu đã được đổi. Bạn có thể đăng nhập bằng mật khẩu mới.");
      }
    } catch (e) {
      X(errorMessage(e,recovery==="email"?"forgot":"reset"));
    } finally {
      B(false);
    }
  }
  if (recovery !== "off")
    return (
      <Page>
        <Wordmark/>
        <Words header size={font.title} weight="600">Đặt lại mật khẩu</Words>
        {recovery === "email" ? (
          <Field
            label="Địa chỉ email"
            autoComplete="email"
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            error={emailError}
            onChangeText={changeEmail}
          />
        ) : (
          <>
            <Muted>
              Nếu tài khoản tồn tại, mã xác nhận sẽ được gửi đến email của bạn.
            </Muted>
            <Field
              label="Mã trong email"
              autoCapitalize="none"
              value={code}
              onChangeText={setCode}
            />
            <Field
              label="Mật khẩu mới"
              autoComplete="new-password"
              secureTextEntry
              value={pass}
              help={passwordHint}
              error={passError}
              onChangeText={changePass}
            />
          </>
        )}
        <ErrorLine s={err} />
        <Btn
          primary
          disabled={
            busy ||
            (recovery === "email" ? !email.trim() : !pass || !code.trim())
          }
          title={recovery === "email" ? "Gửi mã xác nhận" : "Đổi mật khẩu"}
          onPress={recover}
        />
        {recovery==="code"&&<Btn title="Gửi mã mới" secondary disabled={busy} onPress={()=>{setRecovery("email");setCode("");P("");resetErrors();}}/>}
        <Btn
          title="Trở về đăng nhập" icon="back" secondary
          disabled={busy}
          onPress={() => {
            setRecovery("off");
            resetErrors();
            P("");
            setCode("");
          }}
        />
      </Page>
    );
  async function submit() {
    X("");
    if(reg&&!fieldsValid(true,true))return;
    B(true);
    try {
      const pending=await api.auth(reg ? "register" : "login", {
        email: email.trim(),
        password: pass,
        ...(reg ? { displayName: name.trim(), ...(registrationMode==="invite"?{inviteCode:invite.trim()}:{}) } : {}),
      });
      if(pending){RS(!!verification);VI(pending);setCode("");}
    } catch (e) {
      X(errorMessage(e,reg?"register":"login"));
    } finally {
      B(false);
    }
  }
  async function confirmEmail() {
    X("");RS(false);B(true);
    try {
      await api.auth("verify-email",{verificationId:verification,code:code.trim()});
    } catch (e) {
      X(errorMessage(e));
    } finally {
      B(false);
    }
  }
  if (verification)
    return (
      <Page>
        <Wordmark/>
        <Words header size={font.title} weight="600">Xác nhận email</Words>
        <Muted>Nhập mã 6 số trong email gửi đến {email.trim()}. Mã dùng được trong 15 phút. Nếu chưa thấy email, hãy xem mục thư rác.</Muted>
        <Field label="Mã xác nhận" value={code} onChangeText={value=>setCode(value.replace(/\D/g,"").slice(0,6))} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode"/>
        <ErrorLine s={err}/>
        {resent&&<Text accessibilityLiveRegion="polite" style={{color:c.ink}}>Đã gửi mã mới. Mã cũ không dùng được ở đây nữa.</Text>}
        <Btn primary title={busy?"Đang xử lý…":"Tạo tài khoản"} disabled={busy||code.length!==6} onPress={confirmEmail}/>
        <Btn title="Gửi mã mới" secondary disabled={busy} onPress={()=>{RS(false);void submit();}}/>
        <Btn title="Sửa thông tin đăng ký" icon="back" secondary disabled={busy} onPress={()=>{VI(null);RS(false);setCode("");resetErrors();}}/>
      </Page>
    );
  return (
    <Page compact={height<740||keyboardOpen}>
      <View style={{alignItems:"center",gap:height<740?10:16,paddingTop:!reg&&!keyboardOpen&&height>=680?12:0}}>
        <Wordmark size={30}/>
        {!reg&&!keyboardOpen&&height>=680&&width/fontScale>=300&&<View style={{alignItems:"center",justifyContent:"center",minHeight:height<740?112:136}}><Illustration name="onboarding" width={Math.min(height>=740?212:180,width-64)}/></View>}
        <Words header size={font.title} weight="500" style={{textAlign:"center"}}>{reg?"Tạo tài khoản":"Sổ thu chi của bạn"}</Words>
      </View>
      {!!sessionMessage&&<ErrorLine s={sessionMessage}/>}{!!(success||sessionSuccess)&&<Text accessibilityLiveRegion="polite" style={{color:c.ink}}>{success||sessionSuccess}</Text>}
      {reg && <Field label="Tên của bạn" value={name} onChangeText={N} />}
      <Field
        label="Email"
        value={email}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        error={emailError}
        onChangeText={changeEmail}
      />
      <Field
        label="Mật khẩu"
        value={pass}
        secureTextEntry
        autoComplete={reg ? "new-password" : "current-password"}
        help={reg?passwordHint:undefined}
        error={passError}
        onChangeText={changePass}
      />
      {reg&&registrationMode==="invite"&&<Field label="Mã mời" value={invite} onChangeText={Invite} autoCapitalize="none" autoCorrect={false}/>}
      {!reg && passwordRecoveryEnabled && <Pressable accessibilityRole="button" accessibilityLabel="Quên mật khẩu?" onPress={()=>{setRecovery("email");resetErrors();P("");}} style={{alignSelf:"flex-end",minHeight:48,justifyContent:"center",paddingHorizontal:2}}><Words size={font.label} weight="600">Quên mật khẩu?</Words></Pressable>}
      <ErrorLine s={err} />
      <Btn
        primary
        title={busy ? "Đang xử lý…" : reg ? "Tạo tài khoản" : "Đăng nhập"}
        disabled={busy || !email || !pass || (reg && (!name.trim()||registrationMode==="invite"&&!invite.trim()))}
        onPress={submit}
      />
      {(reg||registrationMode!=="closed")&&<Pressable accessibilityRole="button" accessibilityLabel={reg?"Đăng nhập":"Đăng ký"} onPress={()=>{R(!reg);resetErrors();Invite("");}} style={{alignSelf:"center",minHeight:48,justifyContent:"center"}}>
        <Text style={{color:c.muted,fontSize:font.label}}>{reg?"Đã có tài khoản? ":"Chưa có tài khoản? "}<Text style={{fontWeight:"700",color:c.ink}}>{reg?"Đăng nhập":"Đăng ký"}</Text></Text>
      </Pressable>}
    </Page>
  );
}
type Shared={books:Books;onEdit:(route:DraftRoute)=>void;onRefresh:()=>void;refreshing:boolean;active:boolean};
type LedgerProps=Shared & {onSettings?:()=>void;onMove:MoveTransaction;onDateContext:(day?:string|null)=>void;onCalendarModeChange?:(isCalendar:boolean)=>void;revealTx?:Tx;onRevealDone?:()=>void};
function Total({n,size=font.total,emphasis=false}:{n:number;size?:number;emphasis?:boolean}){const c=useTheme();return <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.6} style={{fontWeight:emphasis?"600":"500",fontSize:size,letterSpacing:-1.15,fontVariant:["tabular-nums"],color:c.ink}}>{money(n)}</Text>;}
type Filters={kind:string;wallet:string;category:string};
const blankFilters:Filters={kind:"",wallet:"",category:""};
function FilterPanel({filters,data,index,apply,close}:{filters:Filters;data:Books;index:Index;apply:(f:Filters)=>void;close:()=>void}){
 const [draft,D]=useState(filters);
 const catList=data.categories.filter(c=>!draft.kind||c.type===draft.kind).sort((a,b)=>index.path(a.id).localeCompare(index.path(b.id),"vi"));
 const groups:Record<keyof Filters,{label:string;all:string;options:SelectOption[]}>={
   kind:{label:"Loại giao dịch",all:"Mọi loại",options:Object.entries(kindNames).map(([id,title])=>({id,title}))},
   wallet:{label:"Ví",all:"Mọi ví",options:data.wallets.map(w=>({id:w.id,title:w.name+(w.archived?" · Đã lưu trữ":"")}))},
   category:{label:"Danh mục",all:"Mọi danh mục",options:catList.map(c=>({
     id:c.id,title:index.path(c.id),icon:categoryIcon(c.name,c.type,c.icon),
     meta:[!draft.kind?kindNames[c.type]:"",index.parents.has(c.id)?"Cả nhóm":"",c.archived?"Đã lưu trữ":""].filter(Boolean).join(" · ")
   }))}
 };
 function change({key,id}:{key:keyof Filters;id:string}){
   D(prev=>({...prev,[key]:id,...(key==="kind"&&id&&index.cats.get(prev.category)?.type!==id?{category:""}:{})}));
 }
 return <BottomSheet title="Lọc giao dịch" onClose={close} footer={<Btn primary title="Áp dụng" onPress={()=>apply(draft)}/>}>
 {(Object.keys(groups) as (keyof Filters)[]).filter(k=>k!=="category"||!["TRANSFER","ADJUSTMENT"].includes(draft.kind)).map(k=>{
   const g=groups[k];
   return <SelectField key={k} label={g.label} appearance="row" mode={k==="kind"?"menu":"sheet"}
     icon={k==="wallet"?"wallet":k==="category"?"category":"transfer"} searchable={k==="category"}
     triggerText={k==="category"&&draft.category?index.scopeLabel(draft.category):undefined}
     choices={[{id:"",title:g.all},...g.options]} value={draft[k]} onChange={id=>change({key:k,id})}/>;
 })}
 {Object.values(draft).some(Boolean)&&<ActionRow label="Đặt lại" icon="refresh" endIcon={null} onPress={()=>D(blankFilters)}/>}

 </BottomSheet>;
}
type SearchPeriod={kind:"all"}|{kind:"month"|"year";value:string};
function searchPeriodLabel(period:SearchPeriod){
  return period.kind==="all"?"Tất cả thời gian":period.kind==="year"?"Năm "+period.value:monthLabel(period.value);
}
function SearchPeriodSheet({period,month,years,max,apply,close}:{period:SearchPeriod;month:string;years:string[];max:string;apply:(p:SearchPeriod)=>void;close:()=>void}){
  const [kind,K]=useState<"month"|"year">(period.kind==="year"?"year":"month");
  return <BottomSheet title="Phạm vi tìm kiếm" onClose={close}>
    <ActionRow label="Tất cả thời gian" icon="calendar" selected={period.kind==="all"} endIcon={null} onPress={()=>apply({kind:"all"})}/>
    <Rule/>
    <Segment options={[["month","Theo tháng"],["year","Theo năm"]]} value={kind} onChange={v=>K(v as "month"|"year")}/>
    {kind==="month"?<MonthChooser month={period.kind==="month"?period.value:month} max={max} onSelect={value=>apply({kind:"month",value})}/>:years.map(y=><ActionRow key={y} label={"Năm "+y} selected={period.kind==="year"&&period.value===y} endIcon={null} onPress={()=>apply({kind:"year",value:y})}/>)}
  </BottomSheet>;
}
function FilterChips({filters,index,onRemove,onClear}:{filters:Filters;index:Index;onRemove:(key:keyof Filters)=>void;onClear:()=>void}){
  const c=useTheme();
  const active=([
    ["kind",filters.kind?kindNames[filters.kind]||filters.kind:""],
    ["wallet",filters.wallet?index.walletName(filters.wallet):""],
    ["category",filters.category?index.scopeLabel(filters.category):""],
  ] as [keyof Filters,string][]).filter(([,v])=>!!v);
  if(!active.length)return null;
  return <View accessibilityLabel="Bộ lọc đang dùng" style={{flexDirection:"row",flexWrap:"wrap",gap:space.xs,alignItems:"center",paddingBottom:2}}>
    {active.map(([key,label])=><Pressable key={key} accessibilityRole="button" accessibilityLabel={"Bỏ lọc: "+label} onPress={()=>onRemove(key)} style={{minHeight:48,maxWidth:"100%",justifyContent:"center"}}>
      <View style={{backgroundColor:c.highlight,borderRadius:radius.full,flexDirection:"row",alignItems:"center",gap:space.sm,paddingVertical:6,paddingHorizontal:10}}>
        <Words size={font.small} weight="500" style={{flexShrink:1}} numberOfLines={1}>{label}</Words><Icon name="close" size={15}/>
      </View>
    </Pressable>)}
    {active.length>1&&<Pressable accessibilityRole="button" accessibilityLabel="Xóa lọc" onPress={onClear} style={{minHeight:48,minWidth:48,paddingHorizontal:6,justifyContent:"center"}}><Words size={font.small} weight="600">Xóa lọc</Words></Pressable>}
  </View>;
}
export function LedgerScreen({books,onEdit,onMove,onRefresh,refreshing,onSettings,onDateContext,onCalendarModeChange,revealTx,onRevealDone,active}:LedgerProps){
 const c=useTheme(),gutter=useGutter(),desktop=useDesktop(),today=isoLocal(),nowMonth=today.slice(0,7),{width,fontScale}=useWindowDimensions();
 // The short month keeps every ledger control on one row on the smallest phones.
  const narrow=width/fontScale<380;
 const [month,M]=useState(nowMonth),[mode,V]=useState("list"),[day,D]=useState(today);
  const [query,Q]=useState(""),[searching,S]=useState(false),[period,SP]=useState<SearchPeriod>({kind:"month",value:nowMonth});
 const [filters,F]=useState<Filters>(blankFilters),[searchFilters,SF]=useState<Filters>(blankFilters);
 const [sheet,P]=useState<"month"|"filters"|"search-period"|null>(null);
 const index=useMemo(()=>makeIndex(books),[books]);
 const ledgerMax=useMemo(()=>books.transactions.reduce((last,t)=>t.date>last?t.date:last,"9999-12-31"),[books.transactions,today]);
 const years=useMemo(()=>Array.from(new Set([today.slice(0,4),...books.transactions.map(t=>t.date.slice(0,4))])).sort().reverse(),[books.transactions,today]);
 const effective=searching?searchFilters:filters;
 const scopedMonth=searching?(period.kind==="month"?period.value:undefined):month;
 const scopedYear=searching&&period.kind==="year"?period.value:undefined;
 const visibleCalendar=!searching&&mode==="calendar";
 const filtered=useMemo(()=>sortTx(books.transactions.filter(t=>matches(t,index,{month:scopedMonth,year:scopedYear,query:searching?query:undefined,...effective}))),[books.transactions,index,scopedMonth,scopedYear,searching,query,effective]);
 const summary=useMemo(()=>filtered.reduce((n,t)=>{if(t.type==="INCOME")n.income+=t.amount;else if(t.type==="EXPENSE")n.expense+=t.amount;return n;},{income:0,expense:0}),[filtered]);
  const {counts,daily}=useMemo(()=>{const counts=new Set<string>(),daily:Record<string,number>={};for(const t of filtered){counts.add(t.date);if(t.type==="EXPENSE")daily[t.date]=(daily[t.date]||0)+t.amount;}return {counts,daily};},[filtered]);
 const grouped=useMemo(()=>groupDays(visibleCalendar?filtered.filter(t=>t.date===day):filtered,effective.wallet||undefined),[filtered,day,visibleCalendar,effective.wallet]);
 const filteredCount=Object.values(effective).filter(Boolean).length;
 const resultCount=visibleCalendar?grouped.reduce((n,g)=>n+g.data.length,0):filtered.length;
 const setMonth=(m:string)=>{M(m);P(null);}; // Browsing a month never selects a transaction date.
 const switchView=()=>{if(mode==="calendar"){V("list");return;}if(month===nowMonth&&!day.startsWith(month+"-"))D(today);V("calendar");};
 const scrollOffset=useRef(0),restoreLedgerOffset=useRef<number|undefined>(undefined);
  const openSearch=()=>{restoreLedgerOffset.current=scrollOffset.current;SF(filters);SP({kind:"month",value:month});Q("");S(true);};
  const closeSearch=()=>{Keyboard.dismiss();F(searchFilters);S(false);Q("");P(null);};
 useEffect(()=>{if(!active||sheet||(!searching&&mode!=="calendar"))return;const back=BackHandler.addEventListener("hardwareBackPress",()=>{if(searching)closeSearch();else switchView();return true;});return()=>back.remove();},[active,searching,mode,sheet,day,month]);
 // Keep root horizontal navigation out of the calendar grid and the focused search subview.
 useEffect(()=>{onCalendarModeChange?.(visibleCalendar||searching);},[visibleCalendar,searching,onCalendarModeChange]);
 // Only a selected calendar day can backdate the global add action. Normal ledger and search default to today.
 useEffect(()=>{onDateContext(visibleCalendar?(day.startsWith(month+"-")?day:null):undefined);},[day,visibleCalendar,month,onDateContext]);
  const list=useRef<SectionList<Tx,Group>>(null);
  const canReorder=!searching&&!visibleCalendar&&!filteredCount;
  const reorderEnabled=canReorder&&!!active&&!sheet;
  const reorder=useTransactionReorder(reorderEnabled,month,grouped,onMove);
 const inView=useRef(new Set<string>()),[viewability]=useState(()=>({viewabilityConfig:{itemVisiblePercentThreshold:100},onViewableItemsChanged:({viewableItems}:{viewableItems:{key:string}[]})=>{inView.current=new Set(viewableItems.map(v=>v.key));}}));
 const revealHandled=useRef<string|undefined>(undefined);
 const [pendingReveal,PR]=useState<string|undefined>(),[clearedFilter,CL]=useState(false);
 useEffect(()=>{
   if(!revealTx||revealHandled.current===revealTx.id)return;
   revealHandled.current=revealTx.id;PR(revealTx.id);M(revealTx.date.slice(0,7));D(revealTx.date);
   if(searching){restoreLedgerOffset.current=undefined;S(false);Q("");V("list");}
   if(!matches(revealTx,index,{month:revealTx.date.slice(0,7),...filters})){F(blankFilters);CL(true);}
   onRevealDone?.();
 },[revealTx,index,filters,searching,onRevealDone]);
 useEffect(()=>{
   if(!pendingReveal)return;
   const section=grouped.findIndex(g=>g.data.some(t=>t.id===pendingReveal));
   if(section<0)return;
   const itemIndex=grouped[section].data.findIndex(t=>t.id===pendingReveal);
   // Leave the list still when the saved entry is already in view.
   const frame=setTimeout(()=>{if(!inView.current.has(pendingReveal))list.current?.scrollToLocation?.({sectionIndex:section,itemIndex,viewPosition:0.2,animated:false});PR(undefined);},180);
   return()=>clearTimeout(frame);
 },[pendingReveal,grouped]);
 // New scope/query starts at the top; closing search restores the ledger position.
 useEffect(()=>{
   if(pendingReveal)return;
   const y=!searching&&restoreLedgerOffset.current!==undefined?restoreLedgerOffset.current:0;
   if(!searching)restoreLedgerOffset.current=undefined;
   const frame=setTimeout(()=>list.current?.getScrollResponder()?.scrollTo?.({y,animated:false}),0);
   return()=>clearTimeout(frame);
 },[searching,scopedMonth,scopedYear,query,effective,visibleCalendar]);
 const filterButton=<IconButton label={filteredCount?"Bộ lọc ("+filteredCount+")":"Bộ lọc"} name="filter" active={filteredCount>0} onPress={()=>{Keyboard.dismiss();P("filters");}}/>;
 const setEffective=(f:Filters)=>{if(searching)SF(f);else F(f);};
 const chips=<FilterChips filters={effective} index={index} onRemove={key=>setEffective({...effective,[key]:""})} onClear={()=>setEffective(blankFilters)}/>;
 const toolbar=<View style={{paddingHorizontal:gutter,paddingTop:5,backgroundColor:c.bg}}>
   {searching?<View style={{flexDirection:"row",alignItems:"center",gap:space.xs,minHeight:56,marginLeft:-8,marginRight:-6}}>
     <IconButton label="Đóng tìm kiếm" name="back" onPress={closeSearch}/>
     <View style={{flex:1,minWidth:0}}><SearchBox value={query} onChange={Q} placeholder="Tìm giao dịch" autoFocus showIcon={false}/></View>{filterButton}
   </View>:<Heading title="Sổ chi tiêu" wordmark={!desktop}><IconButton label="Tìm giao dịch" name="search" onPress={openSearch}/>{onSettings&&<IconButton label="Cá nhân và cài đặt" name="profile" onPress={onSettings}/>}</Heading>}
   {searching&&<View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:space.sm,flexWrap:"wrap"}}>
     <Pressable accessibilityRole="button" accessibilityLabel={"Phạm vi tìm kiếm, "+searchPeriodLabel(period)} onPress={()=>{Keyboard.dismiss();P("search-period");}} style={{flexDirection:"row",alignItems:"center",gap:space.sm,minHeight:48,flexShrink:1}}>
       <Icon name="calendar" size={18}/><Words size={font.label} weight="600" style={{flexShrink:1}}>{searchPeriodLabel(period)}</Words><Icon name="chevron-down" size={14}/>
     </Pressable>
   </View>}
   {!searching&&<View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:space.xs,flexWrap:"wrap"}}>
     <View style={{flexDirection:"row",alignItems:"center",gap:space.xxs,flexShrink:1}}>
      {<IconButton label="Tháng trước" name="back" onPress={()=>M(shiftMonth(month,-1))}/>}
      <Pressable accessibilityRole="button" accessibilityLabel={"Chọn kỳ, "+monthLabel(month)} onPress={()=>P("month")} style={{flexDirection:"row",alignItems:"center",minHeight:48,gap:narrow?space.xs:space.sm,flexShrink:1}}><Words size={narrow?font.label:font.body} weight="600" style={{flexShrink:1}}>{narrow?month.slice(5)+"/"+month.slice(0,4):monthLabel(month)}</Words><Icon name="chevron-down" size={14}/></Pressable>
      {<IconButton label="Tháng sau" disabled={shiftMonth(month,1)>ledgerMax.slice(0,7)} name="next" onPress={()=>M(shiftMonth(month,1))}/>}
      <IconButton label={visibleCalendar?"Xem danh sách":"Xem lịch"} name={visibleCalendar?"menu":"calendar"} active={visibleCalendar} onPress={switchView}/>
     </View>
     {filterButton}

   </View>}
   {chips}
   {searching&&<View style={{paddingBottom:8}}><Words size={font.small} muted>{resultCount} giao dịch</Words></View>}
   {searching&&<Rule/>}
 </View>;
 const hasActiveWallet=books.wallets.some(spendable);
 const sectionHeader=searching?null:<View style={{gap:space.sm,paddingTop:1}}>
   {!visibleCalendar&&hasActiveWallet&&<View style={{alignItems:"center",paddingTop:6,paddingBottom:12,gap:space.xs}}>
      <Words muted size={font.small}>Số dư hiện tại · Tất cả ví</Words>
     <Total n={books.wallets.reduce((sum,w)=>sum+w.balance,0)} emphasis/>
   </View>}
   {!visibleCalendar&&hasActiveWallet&&<FlowPair income={summary.income} expense={summary.expense}/>}
   <Rule/>
   {filteredCount>0&&<Words size={font.small} muted>{resultCount} giao dịch</Words>}
   {clearedFilter&&<View style={{flexDirection:"row",alignItems:"center",gap:space.xs}}><Words size={font.small} muted style={{flex:1}}>Đã bỏ bộ lọc để hiện khoản vừa lưu.</Words><IconButton name="close" label="Ẩn thông báo" onPress={()=>CL(false)}/></View>}
   {visibleCalendar&&<><Words muted size={font.small}>Chi theo ngày</Words><CalendarGrid month={month} selected={day} max={ledgerMax} dailyAmounts={daily} activeDays={counts} onSelect={D} onMonthChange={M} showHeader={false}/></>}
 </View>;
 const noWallet=!hasActiveWallet;
 const clearFilters=filteredCount>0&&<View style={{alignItems:"center"}}><Btn secondary title="Bỏ bộ lọc" onPress={()=>setEffective(blankFilters)}/></View>;
 const empty=!searching&&noWallet&&!filteredCount?<View style={{alignItems:"center"}}><StateArt name="wallet-empty" compact title="Tạo ví để bắt đầu ghi khoản" description="Mỗi khoản thu chi thuộc về một ví, ví dụ Tiền mặt."/><Btn primary title="Tạo ví" onPress={()=>onEdit({})}/></View>:searching?<><StateArt name="search-empty" compact title="Không có kết quả" description={period.kind!=="all"?"Thử đổi kỳ hoặc từ khóa.":"Thử từ khóa khác."}/>{clearFilters}</>:visibleCalendar?<Empty title={!day.startsWith(month+"-")?"Chọn một ngày trong lịch":filteredCount?"Không có kết quả":"Không có giao dịch ngày "+shortDate(day)} body={!day.startsWith(month+"-")?"Chạm ngày để xem giao dịch hoặc ghi khoản.":filteredCount?"Thử bỏ bộ lọc.":"Chọn ngày khác hoặc ghi khoản cho ngày đang xem."}/>:filteredCount?<><StateArt name="search-empty" compact title="Không có kết quả"/>{clearFilters}</>:<StateArt name="transaction-empty" compact title="Tháng này chưa có giao dịch" description={desktop?"Chọn Ghi khoản để bắt đầu.":"Chạm + để ghi khoản."}/>;
  return <DraxProvider>
    {toolbar}
    <SectionList ref={list} {...viewability} sections={reorder.groups} keyExtractor={t=>t.id} onScroll={e=>{scrollOffset.current=e.nativeEvent.contentOffset.y;}} scrollEventThrottle={16}
      stickySectionHeadersEnabled={false} onScrollToIndexFailed={({index,averageItemLength})=>{list.current?.getScrollResponder()?.scrollTo?.({y:index*averageItemLength,animated:false});}}
      keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{paddingHorizontal:gutter,paddingTop:searching?4:0,paddingBottom:18}}
      renderScrollComponent={LedgerDragScroll} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.ink}/>}
      ListHeaderComponent={sectionHeader} renderSectionHeader={({section})=><DayTitle g={section}/>} renderSectionFooter={()=> <DayFooter/>}
      renderItem={({item,section,index:rowIndex})=>{
        const open=()=>{if(reorder.canOpen())onEdit({tx:item});};
        if(!canReorder||section.data.length<2)return <EntryRow entry={item} index={index} wallet={effective.wallet||undefined} open={open}/>;
        return <DraggableEntry item={item} index={index} rowIndex={rowIndex} open={open} enabled={reorderEnabled} reorder={reorder}/>;
      }} ListEmptyComponent={empty}/>
   {sheet==="month"&&<BottomSheet title="Chọn kỳ xem sổ" onClose={()=>P(null)}><MonthChooser month={month} max={ledgerMax.slice(0,7)} onSelect={setMonth}/></BottomSheet>}
   {sheet==="search-period"&&<SearchPeriodSheet period={period} month={month} years={years} max={ledgerMax.slice(0,7)} apply={v=>{SP(v);P(null);}} close={()=>P(null)}/>}
   {sheet==="filters"&&<FilterPanel filters={effective} data={books} index={index} apply={f=>{setEffective(f);P(null);}} close={()=>P(null)}/>}
  </DraxProvider>;
}

export function WalletsScreen({api,books,onEdit,onRefresh,refreshing,active,onWalletContext,onChanged}:{api:ApiClient;onWalletContext:(id?:string)=>void;onChanged:(msg:string)=>void}&Shared){
 const c=useTheme(),gutter=useGutter(),{width,fontScale}=useWindowDimensions(),stacked=fontScale>=1.3||width/fontScale<300,[wid,W]=useState<string|null>(null),[edit,E]=useState<Wallet|"new"|null>(null),[menu,M]=useState(false),[archive,A]=useState(false),[archivedVisible,AV]=useState(false),[busy,B]=useState(false),[error,X]=useState(""),lock=useRef(false);
 const index=useMemo(()=>makeIndex(books),[books]),w=wid?index.wallets.get(wid):undefined;
 const [deposit,setDeposit]=useState<"open"|"settle"|"renew"|null>(null);
 const savings=w?.type==="SAVINGS",matured=w?.maturityDate&&w.maturityDate<=isoLocal();
 const grouped=useMemo(()=>w?groupDays(sortTx(books.transactions.filter(t=>t.walletId===w.id||t.toWalletId===w.id)),w.id):[],[w,books.transactions]);
 useEffect(()=>{onWalletContext(w?.id);},[w,onWalletContext]);
 useEffect(()=>{if(!active||!wid||edit||menu||archive||deposit)return;const h=BackHandler.addEventListener("hardwareBackPress",()=>{W(null);return true;});return()=>h.remove();},[active,wid,edit,menu,archive,deposit]);
 async function setArchived(){if(!w||lock.current)return;lock.current=true;B(true);A(false);X("");try{await api.patch("/wallets/"+w.id,{archived:!w.archived});onChanged(w.archived?"Đã khôi phục ví.":"Đã lưu trữ ví.");}catch(e){X(errorMessage(e));}finally{lock.current=false;B(false);}}
 const editor=deposit&&(deposit==="open"||w)?<SavingsEditor api={api} wallets={books.wallets} mode={deposit} book={w} onClose={()=>setDeposit(null)} onSaved={(saved,message)=>{setDeposit(null);W(saved.id);onChanged(message);}}/>
   :edit&&<WalletEditor api={api} wallet={edit==="new"?undefined:edit} onClose={()=>E(null)} onSaved={saved=>{E(null);W(saved.id);onChanged(edit==="new"?"Đã tạo ví.":"Đã cập nhật ví.");}}/>;
 const renderRoute=()=>{
 if(w)return <><SectionList style={{flex:1}} sections={grouped} keyExtractor={t=>t.id} stickySectionHeadersEnabled={false} contentContainerStyle={{paddingHorizontal:gutter,paddingTop:5,paddingBottom:18}}
  refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh}/>}
  ListHeaderComponent={<View style={{gap:space.sm}}><View style={{flexDirection:"row",alignItems:"center"}}><IconButton name="back" label="Trở về danh sách ví" onPress={()=>W(null)}/><View style={{flex:1}}><Words size={font.title} weight="600" header>{w.name}</Words></View>{!savings&&<IconButton name="settings" label="Tùy chọn ví" onPress={()=>M(true)} disabled={busy}/>}</View>
    {w.type==="SAVINGS"?<SavingsBook wallet={w}/>:<>
      <View style={{flexDirection:"row",alignItems:"center",gap:space.sm}}><Icon name={walletIcon(w.type,w.icon)} size={19}/><Words size={font.small} muted>{"Số dư"}{w.archived?" · Đã lưu trữ":""}</Words></View><Total n={w.balance}/><Rule/>
    </>}{!!error&&<Words danger>{error}</Words>}</View>}
  renderSectionHeader={({section})=><DayTitle g={section}/>} renderSectionFooter={()=> <DayFooter/>} renderItem={({item})=><EntryRow entry={item} index={index} wallet={w.id} open={()=>onEdit({tx:item})}/>}
  ListEmptyComponent={savings?<Words muted size={font.small}>Sổ có sẵn · Không trừ từ ví</Words>:<StateArt name="transaction-empty" compact title="Chưa có giao dịch trong ví này"/>}/>
  {!w.archived&&<View style={{paddingHorizontal:gutter,paddingVertical:10,gap:space.sm}}>
    {savings?<>
      {matured&&<Btn secondary title="Tái tục" onPress={()=>setDeposit("renew")}/>}
      <Btn primary title={matured?"Tất toán":"Tất toán trước hạn"} onPress={()=>setDeposit("settle")}/>
    </>:<Btn primary icon="plus" title="Ghi khoản" onPress={()=>onEdit({walletId:w.id})}/>}
  </View>}
  {editor}
  {menu&&!savings&&<BottomSheet title={w.name} onClose={()=>M(false)}><ActionRow label="Sửa ví" icon="edit" onPress={()=>{M(false);E(w);}}/>{!w.archived&&<ActionRow label="Chuyển sang ví khác" icon="transfer" onPress={()=>{M(false);onEdit({walletId:w.id,kind:"TRANSFER"});}}/>}{!w.archived&&<ActionRow label="Điều chỉnh số dư" icon="adjustment" onPress={()=>{M(false);onEdit({walletId:w.id,kind:"ADJUSTMENT"});}}/>}<ActionRow label={w.archived?"Khôi phục ví":"Lưu trữ ví"} icon={w.archived?"restore":"archive"} onPress={()=>{M(false);A(true);}}/></BottomSheet>}
  {archive&&<Confirm title={w.archived?"Khôi phục ví?":"Lưu trữ ví?"} detail="Lịch sử giao dịch và số dư được giữ nguyên." cancel={()=>A(false)} confirm={w.archived?"Khôi phục":"Lưu trữ"} action={()=>void setArchived()}/>}
 </>;
 const list=books.wallets.filter(w=>!w.archived||archivedVisible),hasArchived=books.wallets.some(w=>w.archived),total=books.wallets.reduce((n,v)=>n+v.balance,0);
 return <><ScrollView contentContainerStyle={{paddingHorizontal:gutter,paddingTop:5,paddingBottom:18,gap:space.md}} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh}/>}>
  <Heading title="Ví"><IconButton name="plus" label="Tạo ví mới" onPress={()=>E("new")}/></Heading>
  <View style={{gap:space.sm,paddingTop:5,paddingBottom:12}}><Words size={font.small} muted>Tổng tài sản</Words><Total n={total}/>{hasArchived&&<Words muted size={font.small}>Bao gồm ví đã lưu trữ.</Words>}</View><Rule/>
  <ActionRow label="Thêm sổ tiết kiệm" icon="savings" endIcon="plus" onPress={()=>setDeposit("open")}/><Rule/>
  {list.map(x=>{
   const kind=walletKinds[x.type]||"",saving=x.type==="SAVINGS"&&!x.archived;
   const sub=x.closedDate?"Kết thúc "+shortDate(x.closedDate,true):x.archived?"Đã lưu trữ":x.maturityDate?"Đáo hạn "+shortDate(x.maturityDate,true):x.name.toLowerCase().includes(kind.toLowerCase())?"":kind;
   const rate=saving&&x.rateBps!=null?annualRate(x.rateBps):"";
   const amounts=<View style={{alignItems:stacked?"flex-start":"flex-end",gap:space.xs,maxWidth:stacked?"100%":"48%"}}>
     <Words weight="500">{money(x.balance)}</Words>
     {!!rate&&<Words size={font.small} weight="600" style={{color:c.action}}>{rate}</Words>}
   </View>;
   return <React.Fragment key={x.id}>
     <Pressable accessibilityRole="button" accessibilityLabel={[x.name,money(x.balance),sub,rate].filter(Boolean).join(", ")} onPress={()=>{X("");W(x.id);}} style={{flexDirection:"row",alignItems:"center",gap:space.md,minHeight:60}}>
       <Icon name={walletIcon(x.type,x.icon)} size={23}/>
       <View style={{flex:1,gap:space.xs}}>
         <Words weight="500">{x.name}</Words>
         {!!sub&&<Words size={font.small} muted>{sub}</Words>}
         {stacked&&amounts}
       </View>
       {!stacked&&amounts}
       <Icon name="next" size={16}/>
     </Pressable><Rule/>
   </React.Fragment>;})}
  {!list.length&&(books.wallets.length?<Empty title="Không có ví đang hoạt động" body="Tạo ví để ghi thu, chi và theo dõi số dư."/>:<StateArt name="wallet-empty" title="Chưa có ví" description="Tạo ví để ghi thu, chi và theo dõi số dư."/>)}
  {!list.length&&<Btn primary title="Tạo ví" onPress={()=>E("new")}/>}
  {hasArchived&&<ActionRow label={archivedVisible?"Ẩn ví đã lưu trữ":"Hiện ví đã lưu trữ"} icon="archive" endIcon={null} onPress={()=>AV(!archivedVisible)}/>}
 </ScrollView>{editor}</>;
};
 return <RouteSwitcher routeKey={w?.id||"wallets"} depth={w?1:0} background={c.bg}>{renderRoute()}</RouteSwitcher>;
}
