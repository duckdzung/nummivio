import React,{useMemo,useState,useEffect,useRef} from "react";
import {View,Text,Pressable,Alert,BackHandler,SectionList,ScrollView,RefreshControl} from "react-native";
import type {ApiClient} from "../api";
import {Page,Title,Muted,Btn,Field} from "../components";
import {useTheme} from "../theme";
import {Wordmark,Icon,categoryIcon,walletIcon} from "../brand";
import {Words,Heading,IconButton,Rule,Segment,SearchBox,Sheet,ActionRow,Confirm} from "../LedgerUI";
import {MonthChooser,CalendarGrid} from "../Calendar";
import {WalletEditor} from "../WalletEditor";
import {dayName,shortDate,isoLocal,monthLabel,makeIndex,money,signed,sortTx,matches,groupDays,txAmount,walletPath,walletKinds,kindNames,type Index,type Wallet,type Tx,type Books,type DraftRoute} from "../ledger";
function ErrorLine({ s }: { s: string }) {
  const c = useTheme();
  return s ? (
    <Text accessibilityRole="alert" style={{ color: c.danger }}>
      {s}
    </Text>
  ) : null;
}
export function Auth({ api }: { api: ApiClient }) {
  const c = useTheme();
  const [reg, R] = useState(false),
    [email, E] = useState(""),
    [pass, P] = useState(""),
    [name, N] = useState(""),
    [busy, B] = useState(false),
    [err, X] = useState("");
  const [recovery, setRecovery] = useState<"off" | "email" | "code">("off");
  const [code, setCode] = useState("");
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
        Alert.alert(
          "Mật khẩu đã được đổi",
          "Bạn có thể đăng nhập bằng mật khẩu mới.",
        );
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
    <Page>
      <Wordmark/>
      <Title>{reg ? "Tạo tài khoản" : "Sổ thu chi của bạn"}</Title>
      {!reg && <><Btn title="Xem thử với dữ liệu mẫu" icon="receipt" disabled={busy} onPress={()=>api.startDemo()} />
        <Muted>Thử ngay, không cần đăng nhập. Dữ liệu mẫu sẽ mất khi thoát hoặc đóng ứng dụng.</Muted><Rule/><Words weight="600" size={18}>Đăng nhập</Words></>}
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
      {!reg && <Pressable accessibilityRole="button" accessibilityLabel="Quên mật khẩu?" onPress={()=>{setRecovery("email");X("");P("");}} style={{alignSelf:"flex-end",minHeight:44,justifyContent:"center",paddingHorizontal:2}}><Words size={14} weight="600">Quên mật khẩu?</Words></Pressable>}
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
    </Page>
  );
}
type Shared={books:Books;onEdit:(route:DraftRoute)=>void;onRefresh:()=>void;refreshing:boolean;active:boolean};
type LedgerProps=Shared & {onSettings:()=>void;onDemo?:()=>void;onDateContext:(day?:string)=>void};
function Total({n,size=33}:{n:number;size?:number}){const c=useTheme();return <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.6} style={{fontWeight:"700",fontSize:size,letterSpacing:-1.2,fontVariant:["tabular-nums"],color:c.ink}}>{money(n)}</Text>;}
function Empty({title,body}:{title:string;body?:string}){return <View style={{paddingVertical:22,gap:6,alignItems:"flex-start"}}><Words size={17} weight="600">{title}</Words>{!!body&&<Words muted size={14}>{body}</Words>}</View>;}
function EntryRow({entry:t,index:i,open,wallet}:{entry:Tx;index:Index;open:()=>void;wallet?:string}){
  const c=useTheme(),cat=t.categoryId?i.cats.get(t.categoryId):undefined;
  const title=t.note?.trim()||cat?.name||kindNames[t.type],path=i.path(t.categoryId),w=walletPath(t,i),detail=[path?.trim(),w].filter(Boolean).join(" · ");
  const display=txAmount(t,wallet);
  return <Pressable accessibilityRole="button" accessibilityLabel={[title,display,detail,shortDate(t.date,true)].join(", ")} accessibilityHint="Mở để xem hoặc sửa giao dịch" onPress={open} style={({pressed})=>({flexDirection:"row",alignItems:"center",gap:10,minHeight:60,opacity:pressed?.65:1})}>
    <View style={{width:26,alignItems:"center"}}><Icon name={categoryIcon(cat?.name||"",t.type,cat?.icon)} size={21}/></View>
    <View style={{flex:1,borderBottomWidth:.6,borderColor:c.border,minHeight:60,paddingVertical:8,justifyContent:"center",gap:2}}>
      <View style={{flexDirection:"row",alignItems:"baseline",gap:12}}><Words size={16} weight="600" numberOfLines={1} style={{flex:1,minWidth:0}}>{title}</Words>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.7} style={{maxWidth:"48%",fontWeight:"700",fontVariant:["tabular-nums"],fontSize:16,color:c.ink,textAlign:"right"}}>{display}</Text></View>
      <Words size={12.5} muted numberOfLines={2}>{detail}</Words>
    </View>
  </Pressable>;
}
type Group=ReturnType<typeof groupDays>[number];
function DayTitle({g}:{g:Group}){
 const name=dayName(g.title);return <View style={{flexDirection:"row",alignItems:"baseline",justifyContent:"space-between",gap:6,paddingTop:15,paddingBottom:3}}><Words size={13} muted weight="700" style={{flex:1}}>{name?name+" · ":""}{shortDate(g.title,g.title.slice(0,4)!==isoLocal().slice(0,4))}</Words><Words size={13} muted weight="600">{signed(g.net)}</Words></View>;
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
export function LedgerScreen({books,onEdit,onRefresh,refreshing,onSettings,onDemo,onDateContext}:LedgerProps){
 const c=useTheme(),today=isoLocal(),nowMonth=today.slice(0,7);
 const [month,M]=useState(nowMonth),[mode,V]=useState("list"),[day,D]=useState(today),[query,Q]=useState(""),[searching,S]=useState(false),[filters,F]=useState<Filters>(blankFilters),[sheet,P]=useState<"month"|"filters"|null>(null);
 const index=useMemo(()=>makeIndex(books),[books]);
 // Older clients and imports could post future dates. Preserve visibility and edits without
 // letting an accidental new future posting change today's available balance.
 const ledgerMax=useMemo(()=>books.transactions.reduce((last,t)=>t.date>last?t.date:last,today),[books.transactions,today]);
 const monthly=useMemo(()=>sortTx(books.transactions.filter(t=>t.date.startsWith(month+"-"))),[books.transactions,month]);
 const filtered=useMemo(()=>monthly.filter(t=>matches(t,index,{month,query,...filters})),[monthly,index,month,query,filters]);
 const summary=useMemo(()=>monthly.reduce((n,t)=>{if(t.type==="INCOME")n.income+=t.amount;else if(t.type==="EXPENSE")n.expense+=t.amount;return n;},{income:0,expense:0}),[monthly]);
 const {counts,daily}=useMemo(()=>{const counts=new Set<string>(),daily:Record<string,number>={};for(const t of filtered){counts.add(t.date);if(t.type==="EXPENSE")daily[t.date]=(daily[t.date]||0)+t.amount;}return {counts,daily};},[filtered]);
 const grouped=useMemo(()=>groupDays(mode==="calendar"?filtered.filter(t=>t.date===day):filtered,filters.wallet||undefined),[filtered,day,mode,filters.wallet]);
 const filteredCount=Number(!!filters.kind)+Number(!!filters.wallet)+Number(!!filters.category);
 const setMonth=(m:string)=>{M(m);const last=new Date(Number(m.slice(0,4)),Number(m.slice(5,7)),0,12).getDate();const candidate=m===nowMonth?today:m+"-"+String(Math.min(Number(day.slice(-2))||1,last)).padStart(2,"0");D(candidate>ledgerMax?ledgerMax:candidate);P(null);};
 useEffect(()=>{onDateContext(mode==="calendar"||month>nowMonth?day:undefined);},[day,mode,month,nowMonth,onDateContext]);
 const clear=()=>{F(blankFilters);Q("");};
 const sectionHeader=<View style={{gap:7}}>
  <Heading title="Sổ chi tiêu">{onDemo&&<Pressable accessibilityRole="button" accessibilityLabel="Dữ liệu demo và tùy chọn" onPress={onDemo} style={{minHeight:44,justifyContent:"center"}}><View style={{borderRadius:6,backgroundColor:c.highlight,paddingVertical:3,paddingHorizontal:7}}><Words size={11} weight="700">Demo</Words></View></Pressable>}<IconButton label={searching?"Đóng tìm kiếm":"Tìm giao dịch"} name={searching?"close":"search"} onPress={()=>{S(!searching);if(searching)Q("");}}/><IconButton label="Cá nhân và cài đặt" name="settings" onPress={onSettings}/></Heading>
  <View style={{gap:2,paddingTop:2,paddingBottom:0}}><Words muted size={13} weight="600">Số dư hiện tại</Words><Total n={books.wallets.reduce((sum,w)=>sum+w.balance,0)}/></View>
  <Pressable accessibilityRole="button" accessibilityLabel={"Chọn kỳ, "+monthLabel(month)} onPress={()=>P("month")} style={{flexDirection:"row",alignItems:"center",gap:8,minHeight:42,alignSelf:"flex-start"}}><Words size={14} weight="700">{monthLabel(month)}</Words><Icon name="chevron-down" size={15}/></Pressable>
  <View style={{flexDirection:"row",gap:8,paddingBottom:8}}><View style={{flex:1,gap:3}}><Words muted size={12}>Thu</Words><Text numberOfLines={1} adjustsFontSizeToFit style={{fontWeight:"700",color:c.dark?"#BCD8C3":"#326249",fontVariant:["tabular-nums"],fontSize:18}}>{money(summary.income)}</Text></View><View style={{flex:1,gap:3}}><Words muted size={12}>Chi</Words><Text numberOfLines={1} adjustsFontSizeToFit style={{fontWeight:"700",color:c.ink,fontVariant:["tabular-nums"],fontSize:18}}>{money(summary.expense)}</Text></View></View>
  <Rule/><View style={{paddingTop:6}}><Segment options={[[ "list","Danh sách" ],["calendar","Lịch"]]} value={mode} onChange={V}/></View>
  {(searching||filteredCount>0)&&<View style={{gap:4}}>
    {searching&&<SearchBox value={query} onChange={Q} placeholder="Tìm ghi chú, danh mục, ví…" autoFocus/>}
    <View style={{flexDirection:"row",alignItems:"center",gap:8,flexWrap:"wrap"}}><ActionRow label={filteredCount?"Bộ lọc ("+filteredCount+")":"Bộ lọc"} icon="filter" endIcon={null} onPress={()=>P("filters")}/>{(filteredCount>0||!!query)&&<ActionRow label="Xóa lọc" endIcon={null} onPress={clear}/>}</View>
    {(filteredCount>0||!!query)&&<Words size={13} muted>{filtered.length} giao dịch trong {monthLabel(month).toLowerCase()}</Words>}
  </View>}
  {mode==="calendar"&&<><CalendarGrid month={month} selected={day} max={ledgerMax} dailyAmounts={daily} activeDays={counts} onSelect={D} onMonthChange={setMonth}/><Rule/><Words muted size={12}>Số nhỏ trong lịch là tiền chi từng ngày.</Words>{day>today&&<Words muted size={13}>Đây là ngày trong tương lai. Bạn vẫn có thể xem hoặc sửa giao dịch đã ghi.</Words>}</>}
 </View>;
 return <><SectionList sections={grouped} keyExtractor={t=>t.id} stickySectionHeadersEnabled={false} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{paddingHorizontal:20,paddingTop:5,paddingBottom:88}}
   refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.ink}/>} ListHeaderComponent={sectionHeader} renderSectionHeader={({section})=><DayTitle g={section}/>}
   renderItem={({item})=><EntryRow entry={item} index={index} wallet={filters.wallet||undefined} open={()=>onEdit({tx:item})}/>}
   ListEmptyComponent={<Empty title={filteredCount||query?"Không có kết quả":mode==="calendar"?"Không có giao dịch ngày "+shortDate(day):"Tháng này chưa có giao dịch"} body={filteredCount||query?"Thử từ khóa khác hoặc xóa bộ lọc.":mode==="calendar"?"Chọn ngày khác hoặc ghi khoản cho ngày đang xem.":"Chạm Ghi khoản để thêm giao dịch."}/>}/>
   {sheet==="month"&&<Sheet title="Chọn kỳ xem sổ" onClose={()=>P(null)}><MonthChooser month={month} max={ledgerMax.slice(0,7)} onSelect={setMonth}/></Sheet>}
   {sheet==="filters"&&<FilterPanel filters={filters} data={books} index={index} apply={f=>{F(f);P(null);}} close={()=>P(null)}/>}
 </>;
}

export function WalletsScreen({api,books,onEdit,onRefresh,refreshing,active,onWalletContext,onChanged}:{api:ApiClient;onWalletContext:(id?:string)=>void;onChanged:(msg:string)=>void}&Shared){
 const c=useTheme(),[wid,W]=useState<string|null>(null),[edit,E]=useState<Wallet|"new"|null>(null),[menu,M]=useState(false),[archive,A]=useState(false),[archivedVisible,AV]=useState(false),[busy,B]=useState(false),[error,X]=useState(""),lock=useRef(false);
 const index=useMemo(()=>makeIndex(books),[books]),w=wid?index.wallets.get(wid):undefined;
 const grouped=useMemo(()=>w?groupDays(sortTx(books.transactions.filter(t=>t.walletId===w.id||t.toWalletId===w.id)),w.id):[],[w,books.transactions]);
 useEffect(()=>{onWalletContext(w?.id);},[w,onWalletContext]);
 useEffect(()=>{if(!active||!wid||edit||menu||archive)return;const h=BackHandler.addEventListener("hardwareBackPress",()=>{W(null);return true;});return()=>h.remove();},[active,wid,edit,menu,archive]);
 async function setArchived(){if(!w||lock.current)return;lock.current=true;B(true);A(false);X("");try{await api.patch("/wallets/"+w.id,{archived:!w.archived});onChanged(w.archived?"Đã khôi phục ví.":"Đã lưu trữ ví.");}catch(e){X((e as Error).message);}finally{lock.current=false;B(false);}}
 const editor=edit&&<WalletEditor api={api} wallet={edit==="new"?undefined:edit} onClose={()=>E(null)} onSaved={saved=>{E(null);W(saved.id);onChanged(edit==="new"?"Đã tạo ví.":"Đã cập nhật ví.");}}/>;
 if(w)return <><SectionList sections={grouped} keyExtractor={t=>t.id} stickySectionHeadersEnabled={false} contentContainerStyle={{paddingHorizontal:20,paddingTop:5,paddingBottom:88}}
  refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh}/>}
  ListHeaderComponent={<View style={{gap:9}}><View style={{flexDirection:"row",alignItems:"center"}}><IconButton name="back" label="Trở về danh sách ví" onPress={()=>W(null)}/><View style={{flex:1}}><Words size={24} weight="700" header>{w.name}</Words></View><IconButton name="settings" label="Tùy chọn ví" onPress={()=>M(true)} disabled={busy}/></View>
    <Words size={13} muted>{walletKinds[w.type]}{w.archived?" · Đã lưu trữ":""}</Words><Total n={w.balance}/><Rule/><Words size={16} weight="700">Giao dịch trong ví</Words>{!!error&&<Words danger>{error}</Words>}</View>}
  renderSectionHeader={({section})=><DayTitle g={section}/>} renderItem={({item})=><EntryRow entry={item} index={index} wallet={w.id} open={()=>onEdit({tx:item})}/>} ListEmptyComponent={<Empty title="Chưa có giao dịch trong ví này"/>}/>
  {editor}
  {menu&&<Sheet title={w.name} onClose={()=>M(false)}><ActionRow label="Sửa ví" icon="edit" onPress={()=>{M(false);E(w);}}/>{!w.archived&&<ActionRow label="Chuyển sang ví khác" icon="transfer" onPress={()=>{M(false);onEdit({walletId:w.id,kind:"TRANSFER"});}}/>}{!w.archived&&<ActionRow label="Điều chỉnh số dư" icon="adjustment" onPress={()=>{M(false);onEdit({walletId:w.id,kind:"ADJUSTMENT"});}}/>}<ActionRow label={w.archived?"Khôi phục ví":"Lưu trữ ví"} icon={w.archived?"restore":"archive"} onPress={()=>{M(false);A(true);}}/></Sheet>}
  {archive&&<Confirm title={w.archived?"Khôi phục ví?":"Lưu trữ ví?"} detail="Lịch sử giao dịch và số dư được giữ nguyên." cancel={()=>A(false)} confirm={w.archived?"Khôi phục":"Lưu trữ"} action={()=>void setArchived()}/>}
 </>;
 const list=books.wallets.filter(w=>!w.archived||archivedVisible),hasArchived=books.wallets.some(w=>w.archived);
 return <><ScrollView contentContainerStyle={{paddingHorizontal:20,paddingTop:5,paddingBottom:88,gap:10}} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh}/>}>
  <Heading title="Ví của tôi"><IconButton name="plus" label="Tạo ví mới" onPress={()=>E("new")}/></Heading>
  <View style={{gap:3}}><Words size={13} muted weight="600">Số dư tất cả ví</Words><Total n={books.wallets.reduce((n,v)=>n+v.balance,0)}/>{hasArchived&&<Words muted size={12}>Bao gồm ví đã lưu trữ.</Words>}</View><Rule/>
  {list.map(x=><React.Fragment key={x.id}><Pressable accessibilityRole="button" accessibilityLabel={x.name+", "+money(x.balance)} onPress={()=>{X("");W(x.id);}} style={{flexDirection:"row",alignItems:"center",gap:12,minHeight:55}}><Icon name={walletIcon(x.type)} size={23}/><View style={{flex:1,gap:2}}><Words weight="600">{x.name}</Words><Words size={13} muted>{x.archived?"Đã lưu trữ":walletKinds[x.type]}</Words></View><Words weight="700" style={{maxWidth:"42%",textAlign:"right"}}>{money(x.balance)}</Words><Icon name="next" size={16}/></Pressable><Rule/></React.Fragment>)}
  {!list.length&&<Empty title={books.wallets.length?"Không có ví đang hoạt động":"Chưa có ví"} body="Tạo ví để ghi thu, chi và theo dõi số dư."/>}
  {!list.length&&<Btn primary title="Tạo ví" onPress={()=>E("new")}/>}
  {hasArchived&&<ActionRow label={archivedVisible?"Ẩn ví đã lưu trữ":"Hiện ví đã lưu trữ"} icon="archive" endIcon={null} onPress={()=>AV(!archivedVisible)}/>}
 </ScrollView>{editor}</>;
}
