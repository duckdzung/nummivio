import React,{useMemo,useState,useEffect,useRef} from "react";
import {View,Pressable,BackHandler,SectionList,ScrollView,RefreshControl,useWindowDimensions,Keyboard} from "react-native";
import {AppText as Text} from "../Typography";
import type {ApiClient} from "../api";
import {Page,Title,Muted,Btn,Field} from "../components";
import {useTheme} from "../theme";
import {Wordmark,Illustration,StateArt,Icon,categoryIcon,walletIcon} from "../brand";
import {Words,Heading,IconButton,Rule,Segment,SearchBox,Sheet,ActionRow,Confirm} from "../LedgerUI";
import {FlowPair} from "../ReportVisualization";
import {MonthChooser,CalendarGrid} from "../Calendar";
import {WalletEditor} from "../WalletEditor";
import {dayName,shortDate,isoLocal,monthLabel,shiftMonth,makeIndex,money,signed,sortTx,matches,groupDays,txAmount,walletPath,walletKinds,kindNames,type Index,type Wallet,type Tx,type Books,type DraftRoute} from "../ledger";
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
    [busy, B] = useState(false),
    [err, X] = useState("");
  const [recovery, setRecovery] = useState<"off" | "email" | "code">("off");
  const [code, setCode] = useState(""),[success,OK]=useState("");
  async function recover() {
    X("");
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
      X((e as Error).message);
    } finally {
      B(false);
    }
  }
  if (recovery !== "off")
    return (
      <Page>
        <Wordmark/>
        <Title>Đặt lại mật khẩu</Title>
        {recovery === "email" ? (
          <Field
            label="Địa chỉ email"
            autoComplete="email"
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={E}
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
              onChangeText={P}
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
        <Btn
          title="Trở về đăng nhập" icon="back" secondary
          disabled={busy}
          onPress={() => {
            setRecovery("off");
            X("");
            P("");
            setCode("");
          }}
        />
      </Page>
    );
  async function submit() {
    B(true);
    X("");
    try {
      await api.auth(reg ? "register" : "login", {
        email: email.trim(),
        password: pass,
        ...(reg ? { displayName: name.trim() } : {}),
      });
    } catch (e) {
      X(String((e as Error).message));
    } finally {
      B(false);
    }
  }
  return (
    <Page compact={height<740||keyboardOpen}>
      <View style={{alignItems:"center",gap:height<740?10:16,paddingTop:!reg&&!keyboardOpen&&height>=680?12:0}}>
        <Wordmark size={30}/>
        {!reg&&!keyboardOpen&&height>=680&&width/fontScale>=300&&<View style={{alignItems:"center",justifyContent:"center",minHeight:height<740?112:136}}><Illustration name="onboarding" width={Math.min(height>=740?212:180,width-64)}/></View>}
        <Words header size={23} weight="500" style={{textAlign:"center"}}>{reg?"Tạo tài khoản":"Sổ thu chi của bạn"}</Words>
      </View>
      {!!sessionMessage&&<ErrorLine s={sessionMessage}/>} {!!(success||sessionSuccess)&&<Text accessibilityLiveRegion="polite" style={{color:c.ink}}>{success||sessionSuccess}</Text>}
      {reg && <Field label="Tên của bạn" value={name} onChangeText={N} />}
      <Field
        label="Email"
        value={email}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        onChangeText={E}
       
      />
      <Field
        label="Mật khẩu"
        value={pass}
        secureTextEntry
        autoComplete={reg ? "new-password" : "current-password"}
        onChangeText={P}
      />
      {!reg && <Pressable accessibilityRole="button" accessibilityLabel="Quên mật khẩu?" onPress={()=>{setRecovery("email");X("");P("");}} style={{alignSelf:"flex-end",minHeight:48,justifyContent:"center",paddingHorizontal:2}}><Words size={14} weight="600">Quên mật khẩu?</Words></Pressable>}
      <ErrorLine s={err} />
      <Btn
        primary
        title={busy ? "Đang xử lý…" : reg ? "Tạo tài khoản" : "Đăng nhập"}
        disabled={busy || !email || !pass || (reg && !name.trim())}
        onPress={submit}
      />
      <Pressable accessibilityRole="button" accessibilityLabel={reg?"Đăng nhập":"Đăng ký"} onPress={()=>{R(!reg);X("");}} style={{alignSelf:"center",minHeight:48,justifyContent:"center"}}>
        <Text style={{color:c.muted,fontSize:14}}>{reg?"Đã có tài khoản? ":"Chưa có tài khoản? "}<Text style={{fontWeight:"700",color:c.ink}}>{reg?"Đăng nhập":"Đăng ký"}</Text></Text>
      </Pressable>
      {!reg&&<View style={{alignItems:"center",gap:2}}><Pressable accessibilityRole="button" onPress={()=>api.startDemo()} disabled={busy} style={{minHeight:48,flexDirection:"row",alignItems:"center",gap:8,justifyContent:"center"}}><Words weight="600" size={15}>Xem thử với dữ liệu mẫu</Words><Icon name="next" size={17}/></Pressable><Words muted size={12} style={{textAlign:"center"}}>Không cần đăng nhập. Dữ liệu mẫu không được lưu.</Words></View>}
    </Page>
  );
}
type Shared={books:Books;onEdit:(route:DraftRoute)=>void;onRefresh:()=>void;refreshing:boolean;active:boolean};
type LedgerProps=Shared & {onSettings:()=>void;onDemo?:()=>void;onDateContext:(day?:string|null)=>void;onCalendarModeChange?:(isCalendar:boolean)=>void;revealTx?:Tx;onRevealDone?:()=>void};
function Total({n,size=36,emphasis=false}:{n:number;size?:number;emphasis?:boolean}){const c=useTheme();return <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.6} style={{fontWeight:emphasis?"600":"500",fontSize:size,letterSpacing:-1.15,fontVariant:["tabular-nums"],color:c.ink}}>{money(n)}</Text>;}
function Empty({title,body}:{title:string;body?:string}){return <View style={{paddingVertical:22,gap:6,alignItems:"flex-start"}}><Words size={17} weight="600">{title}</Words>{!!body&&<Words muted size={14}>{body}</Words>}</View>;}
function EntryRow({entry:t,index:i,open,wallet}:{entry:Tx;index:Index;open:()=>void;wallet?:string}){
  const c=useTheme(),{width,fontScale}=useWindowDimensions(),cat=t.categoryId?i.cats.get(t.categoryId):undefined;
  const note=t.note?.trim(),title=note||cat?.name||kindNames[t.type],path=i.path(t.categoryId),w=walletPath(t,i);
  const category=note?(cat?.name||kindNames[t.type]):undefined;
  const walletLabel=w;
  const display=txAmount(t,wallet), stack=fontScale>=1.3||width/fontScale<310||display.length>19;
  return <Pressable accessibilityRole="button" accessibilityLabel={[title,display,path,w,shortDate(t.date,true)].filter(Boolean).join(", ")} accessibilityHint="Mở chi tiết giao dịch" onPress={open} style={({pressed})=>({flexDirection:"row",alignItems:"flex-start",gap:10,minHeight:60,opacity:pressed?.65:1})}>
    <View style={{width:26,alignItems:"center",paddingTop:13}}><Icon name={categoryIcon(cat?.name||"",t.type,cat?.icon)} size={22}/></View>
    <View style={{flex:1,minHeight:60,paddingVertical:8,justifyContent:"center",flexDirection:stack?"column":"row",alignItems:stack?"stretch":"flex-start",gap:stack?4:10}}>
      <View style={{flex:stack?undefined:1,minWidth:0,gap:4}}>
        <Words size={16} weight="500" numberOfLines={stack?4:3}>{title}</Words>
        {!!category&&<Words size={12.5} muted numberOfLines={2}>{category}</Words>}
      </View>
      <View style={{maxWidth:stack?"100%":"48%",alignSelf:stack?"flex-end":"flex-start",alignItems:"flex-end",gap:4}}>
        <Text style={{fontWeight:"500",fontVariant:["tabular-nums"],fontSize:16,color:c.ink,textAlign:"right"}}>{display}</Text>
        {!!walletLabel&&<Words size={12.5} muted numberOfLines={2} style={{textAlign:"right"}}>{walletLabel}</Words>}
      </View>
    </View>
  </Pressable>;
}
type Group=ReturnType<typeof groupDays>[number];
function DayTitle({g}:{g:Group}){
 const name=dayName(g.title),transfersOnly=g.data.every(t=>t.type==="TRANSFER");return <View style={{flexDirection:"row",alignItems:"baseline",justifyContent:"space-between",gap:6,paddingTop:13,paddingBottom:4}}><Words size={13} muted weight="500" style={{flex:1}}>{name?name+" · ":""}{shortDate(g.title,g.title.slice(0,4)!==isoLocal().slice(0,4))}</Words>{g.data.length>1&&<Words size={13} muted weight="500">{g.net===0&&transfersOnly?"Chỉ chuyển ví":signed(g.net)}</Words>}</View>;
}
type Filters={kind:string;wallet:string;category:string};
const blankFilters:Filters={kind:"",wallet:"",category:""};
function FilterPanel({filters,data,index,apply,close}:{filters:Filters;data:Books;index:Index;apply:(f:Filters)=>void;close:()=>void}){
 const [draft,D]=useState(filters),[open,O]=useState<keyof Filters|null>(null);
 const catList=data.categories.filter(c=>!draft.kind||c.type===draft.kind).slice().sort((a,b)=>index.path(a.id).localeCompare(index.path(b.id),"vi"));
 const groups:Record<keyof Filters,{label:string;all:string;options:[string,string][]}>={
   kind:{label:"Loại giao dịch",all:"Mọi loại",options:Object.entries(kindNames)},wallet:{label:"Ví",all:"Mọi ví",options:data.wallets.map(w=>[w.id,w.name+(w.archived?" · Đã lưu trữ":"")])},category:{label:"Danh mục",all:"Mọi danh mục",options:catList.map(c=>[c.id,index.path(c.id)+(index.parents.has(c.id)?" · Cả nhóm":"")])}
 };
 return <Sheet title="Lọc giao dịch" onClose={close} footer={<Btn primary title="Áp dụng" onPress={()=>apply(draft)}/>}>
   {(Object.keys(groups) as (keyof Filters)[]).filter(k=>k!=="category"||!["TRANSFER","ADJUSTMENT"].includes(draft.kind)).map(k=>{const g=groups[k];return <View key={k}><ActionRow label={g.label} caption={g.options.find(x=>x[0]===draft[k])?.[1]||g.all} endIcon={open===k?"chevron-up":"chevron-down"} onPress={()=>O(open===k?null:k)}/>{open===k&&([["",g.all],...g.options]).map(([id,name])=><ActionRow key={id||"all"} label={name} indent selected={draft[k]===id} endIcon={draft[k]===id?"check":null} onPress={()=>{D(prev=>({...prev,[k]:id,...(k==="kind"?{category:""}:{})}));O(null);}}/>)}<Rule/></View>;})}
   <ActionRow label="Xóa bộ lọc" icon="refresh" endIcon={null} onPress={()=>D(blankFilters)}/>
 </Sheet>;
}
type SearchPeriod={kind:"all"}|{kind:"month"|"year";value:string};
function searchPeriodLabel(period:SearchPeriod){
  return period.kind==="all"?"Tất cả thời gian":period.kind==="year"?"Năm "+period.value:monthLabel(period.value);
}
function SearchPeriodSheet({period,month,years,max,apply,close}:{period:SearchPeriod;month:string;years:string[];max:string;apply:(p:SearchPeriod)=>void;close:()=>void}){
  const [kind,K]=useState<"month"|"year">(period.kind==="year"?"year":"month");
  return <Sheet title="Phạm vi tìm kiếm" onClose={close}>
    <ActionRow label="Tất cả thời gian" icon="calendar" selected={period.kind==="all"} endIcon={period.kind==="all"?"check":null} onPress={()=>apply({kind:"all"})}/>
    <Rule/>
    <Segment options={[["month","Theo tháng"],["year","Theo năm"]]} value={kind} onChange={v=>K(v as "month"|"year")}/>
    {kind==="month"?<MonthChooser month={period.kind==="month"?period.value:month} max={max} onSelect={value=>apply({kind:"month",value})}/>:years.map(y=><ActionRow key={y} label={"Năm "+y} selected={period.kind==="year"&&period.value===y} endIcon={period.kind==="year"&&period.value===y?"check":null} onPress={()=>apply({kind:"year",value:y})}/>)}
  </Sheet>;
}
function FilterChips({filters,index,onRemove,onClear}:{filters:Filters;index:Index;onRemove:(key:keyof Filters)=>void;onClear:()=>void}){
  const c=useTheme();
  const active=([
    ["kind",filters.kind?kindNames[filters.kind]||filters.kind:""],
    ["wallet",filters.wallet?index.walletName(filters.wallet):""],
    ["category",filters.category?index.path(filters.category):""],
  ] as [keyof Filters,string][]).filter(([,v])=>!!v);
  if(!active.length)return null;
  return <View accessibilityLabel="Bộ lọc đang dùng" style={{flexDirection:"row",flexWrap:"wrap",gap:5,alignItems:"center",paddingBottom:2}}>
    {active.map(([key,label])=><Pressable key={key} accessibilityRole="button" accessibilityLabel={"Bỏ lọc: "+label} onPress={()=>onRemove(key)} style={{minHeight:48,maxWidth:"100%",justifyContent:"center"}}>
      <View style={{backgroundColor:c.highlight,borderRadius:20,flexDirection:"row",alignItems:"center",gap:6,paddingVertical:6,paddingHorizontal:10}}>
        <Words size={13} weight="500" style={{flexShrink:1}} numberOfLines={1}>{label}</Words><Icon name="close" size={15}/>
      </View>
    </Pressable>)}
    {active.length>1&&<Pressable accessibilityRole="button" accessibilityLabel="Xóa lọc" onPress={onClear} style={{minHeight:48,minWidth:48,paddingHorizontal:6,justifyContent:"center"}}><Words size={13} weight="600">Xóa lọc</Words></Pressable>}
  </View>;
}
export function LedgerScreen({books,onEdit,onRefresh,refreshing,onSettings,onDemo,onDateContext,onCalendarModeChange,revealTx,onRevealDone,active}:LedgerProps){
 const c=useTheme(),today=isoLocal(),nowMonth=today.slice(0,7),{width,fontScale}=useWindowDimensions();
 const [month,M]=useState(nowMonth),[mode,V]=useState("list"),[day,D]=useState(today);
 const [query,Q]=useState(""),[searching,S]=useState(false),[period,SP]=useState<SearchPeriod>({kind:"all"});
 const [filters,F]=useState<Filters>(blankFilters),[searchFilters,SF]=useState<Filters>(blankFilters);
 const [sheet,P]=useState<"month"|"filters"|"search-period"|null>(null);
 const index=useMemo(()=>makeIndex(books),[books]);
 const ledgerMax=useMemo(()=>books.transactions.reduce((last,t)=>t.date>last?t.date:last,today),[books.transactions,today]);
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
 const openSearch=()=>{restoreLedgerOffset.current=scrollOffset.current;SF({...filters});SP({kind:"all"});Q("");S(true);};
 const closeSearch=()=>{Keyboard.dismiss();S(false);Q("");P(null);};
 useEffect(()=>{if(!active||sheet||(!searching&&mode!=="calendar"))return;const back=BackHandler.addEventListener("hardwareBackPress",()=>{if(searching)closeSearch();else switchView();return true;});return()=>back.remove();},[active,searching,mode,sheet,day,month]);
 // Keep root horizontal navigation out of the calendar grid and the focused search subview.
 useEffect(()=>{onCalendarModeChange?.(visibleCalendar||searching);},[visibleCalendar,searching,onCalendarModeChange]);
 // Only a selected calendar day can backdate the global add action. Normal ledger and search default to today.
 useEffect(()=>{onDateContext(visibleCalendar?(day.startsWith(month+"-")?day:null):undefined);},[day,visibleCalendar,month,onDateContext]);
 const list=useRef<SectionList<Tx,Group>>(null);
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
   const frame=setTimeout(()=>{list.current?.scrollToLocation?.({sectionIndex:section,itemIndex,viewPosition:0.2,animated:false});PR(undefined);},180);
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
 const demo=onDemo&&<Pressable accessibilityRole="button" accessibilityLabel="Dữ liệu demo và tùy chọn" onPress={onDemo} style={{minHeight:48,minWidth:48,alignItems:"center",justifyContent:"center"}}><View style={{borderRadius:20,backgroundColor:c.highlight,paddingVertical:4,paddingHorizontal:8}}><Words size={11} weight="600">Demo</Words></View></Pressable>;
 const toolbar=<View style={{paddingHorizontal:20,paddingTop:5,backgroundColor:c.bg}}>
   {searching?<View style={{flexDirection:"row",alignItems:"center",gap:4,minHeight:56,marginLeft:-8,marginRight:-6}}>
     <IconButton label="Đóng tìm kiếm" name="back" onPress={closeSearch}/>
     <View style={{flex:1,minWidth:0}}><SearchBox value={query} onChange={Q} placeholder="Tìm ghi chú, danh mục, ví…" autoFocus showIcon={false}/></View>{filterButton}
   </View>:<Heading title="Sổ chi tiêu" wordmark><IconButton label="Tìm giao dịch" name="search" onPress={openSearch}/>{filterButton}<IconButton label="Cá nhân và cài đặt" name="profile" onPress={onSettings}/></Heading>}
   {searching&&<View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:6,flexWrap:"wrap"}}>
     <Pressable accessibilityRole="button" accessibilityLabel={"Phạm vi tìm kiếm, "+searchPeriodLabel(period)} onPress={()=>{Keyboard.dismiss();P("search-period");}} style={{flexDirection:"row",alignItems:"center",gap:6,minHeight:48,flexShrink:1}}>
       <Icon name="calendar" size={18}/><Words size={14} weight="600" style={{flexShrink:1}}>{searchPeriodLabel(period)}</Words><Icon name="chevron-down" size={14}/>
     </Pressable>
     {demo}
   </View>}
   {chips}
   {searching&&<View style={{paddingBottom:8}}><Words size={13} muted>{resultCount} giao dịch</Words></View>}
   {searching&&<Rule/>}
 </View>;
 const sectionHeader=searching?null:<View style={{gap:7,paddingTop:1}}>
   {!visibleCalendar&&<View style={{alignItems:"center",paddingTop:6,paddingBottom:12,gap:4}}>
     <View style={{flexDirection:"row",alignItems:"center",gap:6}}><Words muted size={13}>Số dư tất cả ví</Words>{demo}</View>
     <Total n={books.wallets.reduce((sum,w)=>sum+w.balance,0)} size={40} emphasis/>
   </View>}
   <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:4,flexWrap:"wrap"}}>
     <View style={{flexDirection:"row",alignItems:"center",gap:2,flexShrink:1}}>
      {visibleCalendar&&<IconButton label="Tháng trước" name="back" onPress={()=>M(shiftMonth(month,-1))}/>}
      <Pressable accessibilityRole="button" accessibilityLabel={"Chọn kỳ, "+monthLabel(month)} onPress={()=>P("month")} style={{flexDirection:"row",alignItems:"center",minHeight:48,gap:6,flexShrink:1}}><Words size={15} weight="600" style={{flexShrink:1}}>{month.slice(0,4)===nowMonth.slice(0,4)?"Tháng "+Number(month.slice(5,7)):monthLabel(month)}</Words><Icon name="chevron-down" size={14}/></Pressable>
      {visibleCalendar&&<IconButton label="Tháng sau" disabled={shiftMonth(month,1)>ledgerMax.slice(0,7)} name="next" onPress={()=>M(shiftMonth(month,1))}/>}
      <IconButton label={visibleCalendar?"Xem danh sách":"Xem lịch"} name={visibleCalendar?"menu":"calendar"} active={visibleCalendar} onPress={switchView}/>
     </View>
     {visibleCalendar&&demo}
     {filteredCount>0&&!visibleCalendar&&<Words size={12} muted>Thu chi đã lọc</Words>}
   </View>
   {!visibleCalendar&&<FlowPair income={summary.income} expense={summary.expense}/>}
   <Rule/>
   {filteredCount>0&&<Words size={13} muted>{resultCount} giao dịch</Words>}
   {clearedFilter&&<View style={{flexDirection:"row",alignItems:"center",gap:5}}><Words size={13} muted style={{flex:1}}>Đã bỏ bộ lọc để hiện khoản vừa lưu.</Words><IconButton name="close" label="Ẩn thông báo" onPress={()=>CL(false)}/></View>}
   {visibleCalendar&&<><Words muted size={12}>Chi theo ngày</Words><CalendarGrid month={month} selected={day} max={ledgerMax} dailyAmounts={daily} activeDays={counts} onSelect={D} onMonthChange={M} showHeader={false}/><Rule/>{day>today&&day.startsWith(month+"-")&&<Words muted size={13}>Đây là ngày trong tương lai. Bạn vẫn có thể xem hoặc sửa giao dịch đã ghi.</Words>}</>}
 </View>;
 const empty=searching?<StateArt name="search-empty" compact title="Không có kết quả" description={period.kind!=="all"?"Thử đổi kỳ hoặc từ khóa.":"Thử từ khóa khác hoặc bỏ bộ lọc."}/>:visibleCalendar?<Empty title={!day.startsWith(month+"-")?"Chọn một ngày trong lịch":filteredCount?"Không có kết quả":"Không có giao dịch ngày "+shortDate(day)} body={!day.startsWith(month+"-")?"Chạm ngày để xem giao dịch hoặc ghi khoản.":filteredCount?"Thử bỏ bộ lọc.":"Chọn ngày khác hoặc ghi khoản cho ngày đang xem."}/>:filteredCount?<StateArt name="search-empty" compact title="Không có kết quả" description="Thử bỏ bộ lọc."/>:<StateArt name="transaction-empty" compact title="Tháng này chưa có giao dịch" description="Chạm + để ghi khoản."/>;
 return <View style={{flex:1}}>
   {toolbar}
   <SectionList ref={list} sections={grouped} keyExtractor={t=>t.id} onScroll={e=>{scrollOffset.current=e.nativeEvent.contentOffset.y;}} scrollEventThrottle={32} stickySectionHeadersEnabled={false} onScrollToIndexFailed={({index,averageItemLength})=>{list.current?.getScrollResponder()?.scrollTo?.({y:index*averageItemLength,animated:false});}} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{paddingHorizontal:20,paddingTop:searching?4:0,paddingBottom:18}}
   refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.ink}/>} ListHeaderComponent={sectionHeader} renderSectionHeader={({section})=><DayTitle g={section}/>}
   renderItem={({item})=><EntryRow entry={item} index={index} wallet={effective.wallet||undefined} open={()=>onEdit({tx:item})}/>} ListEmptyComponent={empty}/>
   {sheet==="month"&&<Sheet title="Chọn kỳ xem sổ" onClose={()=>P(null)}><MonthChooser month={month} max={ledgerMax.slice(0,7)} onSelect={setMonth}/></Sheet>}
   {sheet==="search-period"&&<SearchPeriodSheet period={period} month={month} years={years} max={ledgerMax.slice(0,7)} apply={v=>{SP(v);P(null);}} close={()=>P(null)}/>}
   {sheet==="filters"&&<FilterPanel filters={effective} data={books} index={index} apply={f=>{setEffective(f);P(null);}} close={()=>P(null)}/>}
 </View>;
}

export function WalletsScreen({api,books,onEdit,onRefresh,refreshing,active,onWalletContext,onChanged}:{api:ApiClient;onWalletContext:(id?:string)=>void;onChanged:(msg:string)=>void}&Shared){
 const c=useTheme(),{width,fontScale}=useWindowDimensions(),[wid,W]=useState<string|null>(null),[edit,E]=useState<Wallet|"new"|null>(null),[menu,M]=useState(false),[archive,A]=useState(false),[archivedVisible,AV]=useState(false),[busy,B]=useState(false),[error,X]=useState(""),lock=useRef(false);
 const index=useMemo(()=>makeIndex(books),[books]),w=wid?index.wallets.get(wid):undefined;
 const grouped=useMemo(()=>w?groupDays(sortTx(books.transactions.filter(t=>t.walletId===w.id||t.toWalletId===w.id)),w.id):[],[w,books.transactions]);
 useEffect(()=>{onWalletContext(w?.id);},[w,onWalletContext]);
 useEffect(()=>{if(!active||!wid||edit||menu||archive)return;const h=BackHandler.addEventListener("hardwareBackPress",()=>{W(null);return true;});return()=>h.remove();},[active,wid,edit,menu,archive]);
 async function setArchived(){if(!w||lock.current)return;lock.current=true;B(true);A(false);X("");try{await api.patch("/wallets/"+w.id,{archived:!w.archived});onChanged(w.archived?"Đã khôi phục ví.":"Đã lưu trữ ví.");}catch(e){X((e as Error).message);}finally{lock.current=false;B(false);}}
 const editor=edit&&<WalletEditor api={api} wallet={edit==="new"?undefined:edit} onClose={()=>E(null)} onSaved={saved=>{E(null);W(saved.id);onChanged(edit==="new"?"Đã tạo ví.":"Đã cập nhật ví.");}}/>;
 if(w)return <><SectionList sections={grouped} keyExtractor={t=>t.id} stickySectionHeadersEnabled={false} contentContainerStyle={{paddingHorizontal:20,paddingTop:5,paddingBottom:18}}
  refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh}/>}
  ListHeaderComponent={<View style={{gap:9}}><View style={{flexDirection:"row",alignItems:"center"}}><IconButton name="back" label="Trở về danh sách ví" onPress={()=>W(null)}/><View style={{flex:1}}><Words size={24} weight="600" header>{w.name}</Words></View><IconButton name="settings" label="Tùy chọn ví" onPress={()=>M(true)} disabled={busy}/></View>
    <View style={{flexDirection:"row",alignItems:"center",gap:6}}><Icon name={walletIcon(w.type,w.icon)} size={19}/><Words size={13} muted>{walletKinds[w.type]}{w.archived?" · Đã lưu trữ":""}</Words></View><Total n={w.balance}/><Rule/><Words size={16} weight="700">Giao dịch trong ví</Words>{!!error&&<Words danger>{error}</Words>}</View>}
  renderSectionHeader={({section})=><DayTitle g={section}/>} renderItem={({item})=><EntryRow entry={item} index={index} wallet={w.id} open={()=>onEdit({tx:item})}/>} ListEmptyComponent={<StateArt name="transaction-empty" compact title="Chưa có giao dịch trong ví này"/>}/>
  {editor}
  {menu&&<Sheet title={w.name} onClose={()=>M(false)}><ActionRow label="Sửa ví" icon="edit" onPress={()=>{M(false);E(w);}}/>{!w.archived&&<ActionRow label="Chuyển sang ví khác" icon="transfer" onPress={()=>{M(false);onEdit({walletId:w.id,kind:"TRANSFER"});}}/>}{!w.archived&&<ActionRow label="Điều chỉnh số dư" icon="adjustment" onPress={()=>{M(false);onEdit({walletId:w.id,kind:"ADJUSTMENT"});}}/>}<ActionRow label={w.archived?"Khôi phục ví":"Lưu trữ ví"} icon={w.archived?"restore":"archive"} onPress={()=>{M(false);A(true);}}/></Sheet>}
  {archive&&<Confirm title={w.archived?"Khôi phục ví?":"Lưu trữ ví?"} detail="Lịch sử giao dịch và số dư được giữ nguyên." cancel={()=>A(false)} confirm={w.archived?"Khôi phục":"Lưu trữ"} action={()=>void setArchived()}/>}
 </>;
 const list=books.wallets.filter(w=>!w.archived||archivedVisible),hasArchived=books.wallets.some(w=>w.archived),total=books.wallets.reduce((n,v)=>n+v.balance,0);
 return <><ScrollView contentContainerStyle={{paddingHorizontal:20,paddingTop:5,paddingBottom:18,gap:10}} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh}/>}>
  <Heading title="Ví của tôi" editorial><IconButton name="plus" label="Tạo ví mới" onPress={()=>E("new")}/></Heading>
  <View style={{gap:8,paddingTop:5,paddingBottom:12}}><Words size={13} muted>Số dư tất cả ví</Words><Total n={total}/>{hasArchived&&<Words muted size={12}>Bao gồm ví đã lưu trữ.</Words>}</View><Rule/>
  {list.map(x=><React.Fragment key={x.id}><Pressable accessibilityRole="button" accessibilityLabel={x.name+", "+money(x.balance)} onPress={()=>{X("");W(x.id);}} style={{flexDirection:"row",alignItems:"center",gap:12,minHeight:60}}><Icon name={walletIcon(x.type,x.icon)} size={23}/><View style={{flex:1,gap:2}}><Words weight="500">{x.name}</Words>{(x.archived||!x.name.toLowerCase().includes((walletKinds[x.type]||"").toLowerCase()))&&<Words size={12.5} muted>{x.archived?"Đã lưu trữ":walletKinds[x.type]}</Words>}</View><Words weight="500" style={{maxWidth:"42%",textAlign:"right"}}>{money(x.balance)}</Words><Icon name="next" size={16}/></Pressable><Rule/></React.Fragment>)}
  {!list.length&&(books.wallets.length?<Empty title="Không có ví đang hoạt động" body="Tạo ví để ghi thu, chi và theo dõi số dư."/>:<StateArt name="wallet-empty" title="Chưa có ví" description="Tạo ví để ghi thu, chi và theo dõi số dư."/>)}
  {!list.length&&<Btn primary title="Tạo ví" onPress={()=>E("new")}/>}
  {hasArchived&&<ActionRow label={archivedVisible?"Ẩn ví đã lưu trữ":"Hiện ví đã lưu trữ"} icon="archive" endIcon={null} onPress={()=>AV(!archivedVisible)}/>}
 </ScrollView>{editor}</>;
}
