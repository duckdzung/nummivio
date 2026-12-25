import React,{useEffect,useMemo,useRef,useState} from "react";
import {BackHandler,Keyboard,KeyboardAvoidingView,Platform,Pressable,ScrollView,TextInput,useWindowDimensions,View} from "react-native";
import {AppText as Text,AppInput} from "./Typography";
import * as Crypto from "expo-crypto";
import type {ApiClient} from "./api";
import {Icon,categoryIcon,walletIcon} from "./brand";
import {Btn} from "./components";
import {useTheme} from "./theme";
import {Words,Heading,IconButton,Segment,Rule,Sheet,Confirm,ActionRow,Popup,restoreFocus} from "./LedgerUI";
import {MoneyPad,moneyKey} from "./MoneyInput";
import {CalendarField} from "./Calendar";
import {CategorySheet} from "./CategorySheet";
import {WalletEditor} from "./WalletEditor";
import {money,makeIndex,isoLocal,validDate,kindNames,shortDate,recentLeaves,walletKinds,type Wallet,type Category,type Tx,type Books,type DraftRoute} from "./ledger";

type Panel="category"|"source"|"target"|"walletNew"|"discard"|"options"|"delete"|null;
export type EditResult={message:string;review?:Tx};
export function TransactionEditor({api,books,route,onClose,onSaved,onCatalogChange}:{api:ApiClient;books:Books;route:DraftRoute;onClose:()=>void;onSaved:(r:EditResult)=>void;onCatalogChange:()=>void}){
  const c=useTheme(), dimensions=useWindowDimensions();
  const [availableHeight,AH]=useState(dimensions.height);
  const compact=availableHeight<780||dimensions.fontScale>1.15;
  const stacked=dimensions.width/dimensions.fontScale<300||dimensions.fontScale>=1.3;
  const old=route.tx;
  const [extraWallets,EW]=useState<Wallet[]>([]),[extraCats,EC]=useState<Category[]>([]);
  const merge=<T extends {id:string},>(a:T[],b:T[])=>Array.from(new Map(a.concat(b).map(x=>[x.id,x])).values());
  const data=useMemo(()=>({...books,wallets:merge(books.wallets,extraWallets),categories:merge(books.categories,extraCats)}),[books,extraWallets,extraCats]);
  const index=useMemo(()=>makeIndex(data),[data]), active=data.wallets.filter(w=>!w.archived);
  const [initial]=useState(()=>({kind:old?.type||route.kind||"EXPENSE",digits:old?String(Math.abs(old.amount)):"",neg:!!old&&old.amount<0,source:old?.walletId||route.walletId||active[0]?.id||"",target:old?.toWalletId||"",category:old?.categoryId||"",date:old?.date||route.date||isoLocal(),note:old?.note||"",tagIds:old?.tagIds||[]}));
  const [kind,K]=useState(initial.kind),[digits,D]=useState(initial.digits),[neg,N]=useState(initial.neg),[source,W]=useState(initial.source),[target,T]=useState(initial.target),[category,C]=useState(initial.category),[date,A]=useState(initial.date),[note,F]=useState(initial.note);
  const [panel,P]=useState<Panel>(null),[newWalletFor,NW]=useState<"source"|"target">("source");
  const [busy,B]=useState(false),lock=useRef(false),[error,E]=useState(""),[editingNote,EN]=useState(false),[keypad,KP]=useState(false);
  const [requestId]=useState(()=>Crypto.randomUUID()),selectAll=useRef(!!old),[clockDate]=useState(()=>isoLocal());
  const noteInput=useRef<TextInput>(null), bodyScroll=useRef<ScrollView>(null),more=useRef<View>(null);
  const autoLayout=useRef(false),pendingOpen=useRef(false),ime=useRef(false),[imeVisible,IM]=useState(false),[focused,FN]=useState(false);
  const waitTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const historyLock=!!old&&(!!index.wallets.get(old.walletId)?.archived||!!old.toWalletId&&!!index.wallets.get(old.toWalletId)?.archived);
  const expanded=!historyLock&&!imeVisible&&!editingNote&&!panel&&keypad;
  function stopPending(){pendingOpen.current=false;if(waitTimer.current)clearTimeout(waitTimer.current);}
  function dismissInputs(){autoLayout.current=false;stopPending();KP(false);noteInput.current?.blur();Keyboard.dismiss();EN(false);FN(false);}
  function openWhenHidden(attempt=0){
    if(!pendingOpen.current||lock.current)return;
    if(ime.current||Keyboard.isVisible?.()){if(attempt<12)waitTimer.current=setTimeout(()=>openWhenHidden(attempt+1),80);else pendingOpen.current=false;return;}
    pendingOpen.current=false;KP(true);bodyScroll.current?.scrollTo({y:0,animated:false});
  }
  function togglePad(){
    if(historyLock||lock.current)return;
    const reopen=!expanded;dismissInputs();if(reopen){pendingOpen.current=true;openWhenHidden();}
  }
  useEffect(()=>{
    const showing=()=>{ime.current=true;IM(true);KP(false);autoLayout.current=false;};
    const hidden=()=>{ime.current=false;IM(false);EN(false);FN(false);if(pendingOpen.current)openWhenHidden();};
    const subscriptions=[Keyboard.addListener("keyboardDidShow",showing),Keyboard.addListener("keyboardDidHide",hidden)];
    if(Platform.OS==="ios")subscriptions.push(Keyboard.addListener("keyboardWillShow",showing));
    return()=>{subscriptions.forEach(s=>s.remove());stopPending();};
  },[]);
  const normal=kind==="EXPENSE"||kind==="INCOME",chosen=category?index.cats.get(category):undefined;
  const recent=useMemo(()=>recentLeaves(data.transactions,kind,index,4),[data.transactions,kind,index]);
  const suggested=useMemo(()=>{
    if(!normal)return [];
    const relevant=chosen?.parentId?data.categories.filter(x=>x.parentId===chosen.parentId&&index.leaf(x)).sort((a,b)=>Number(b.id===chosen.id)-Number(a.id===chosen.id)||a.name.localeCompare(b.name,"vi")):recent;
    return relevant.slice(0,4);
  },[normal,chosen,recent,data.categories,index]);
  const amount=Number(digits||0)*(kind==="ADJUSTMENT"&&neg?-1:1);
  const missing=!Number.isSafeInteger(amount)||amount===0||Math.abs(amount)>9e15?"Nhập số tiền hợp lệ.":!source||(!historyLock&&!active.some(w=>w.id===source))?"Chọn ví để tiếp tục.":normal&&(!chosen||chosen.type!==kind||(!index.leaf(chosen)&&!(old?.categoryId===chosen.id&&old?.type===kind)))?"Chọn danh mục để lưu.":kind==="TRANSFER"&&(!target||target===source||!historyLock&&!active.some(w=>w.id===target))?"Chọn ví nhận khác ví chuyển.":!validDate(date)||date>clockDate&&date!==old?.date?"Chọn ngày không sau hôm nay.":"";
  const ready=!missing;
  const dirty=kind!==initial.kind||digits!==initial.digits||neg!==initial.neg||source!==initial.source||target!==initial.target||date!==initial.date||note!==initial.note||category!==initial.category;
  const close=()=>{if(lock.current)return;dismissInputs();if(panel){P(null);return;}if(dirty)P("discard");else onClose();};
  const back=()=>{if(lock.current)return;if(panel){P(panel==="delete"?"options":null);return;}if(imeVisible||focused||expanded||pendingOpen.current||Keyboard.isVisible?.()){dismissInputs();return;}close();};
  useEffect(()=>{const h=BackHandler.addEventListener("hardwareBackPress",()=>{back();return true;});return()=>h.remove();});
  function doneNote(){dismissInputs();}
  function show(panel:Panel){dismissInputs();P(panel);E("");}
  function closeOptions(){P(null);restoreFocus(more.current);}

  function setKind(next:string){if(historyLock||next===kind)return;K(next);C(old?.type===next?old.categoryId||"":"");E("");}
  function key(k:string){
    if(lock.current||historyLock)return;E("");
    if(k==="del"){D(prev=>prev.slice(0,-1));selectAll.current=false;return;}
    const replace=selectAll.current;selectAll.current=false;
    D(prev=>moneyKey(prev,k,replace));
  }
  async function save(){
    if(lock.current)return;lock.current=true;B(true);E("");doneNote();
    try{
      if(!/^\d+$/.test(digits)||!Number.isSafeInteger(amount)||!amount||Math.abs(amount)>9e15)throw Error("Nhập số tiền lớn hơn 0.");
      if(historyLock&&(kind!==old?.type||source!==old?.walletId||amount!==old?.amount||(target||null)!==(old?.toWalletId||null)))throw Error("Khoản thuộc ví lưu trữ chỉ có thể sửa nội dung.");
      if(!source||(!active.some(w=>w.id===source)&&!historyLock))throw Error("Chọn một ví đang hoạt động.");
      if(normal&&(!chosen||chosen.type!==kind||!index.leaf(chosen)&&!(old?.categoryId===chosen.id&&old?.type===kind)))throw Error("Chọn danh mục cho khoản này.");
      if(kind==="TRANSFER"&&(!target||source===target||(!active.some(w=>w.id===target)&&!historyLock)))throw Error("Chọn ví nhận khác ví chuyển.");
      if(!validDate(date)||date>clockDate&&date!==old?.date)throw Error("Chọn ngày giao dịch không sau hôm nay.");
      const body={type:kind,amount,walletId:source,toWalletId:kind==="TRANSFER"?target:null,categoryId:normal?category:null,date,note:note.trim(),tagIds:initial.tagIds};
      const tx=old?await api.patch<Tx>("/transactions/"+old.id,body):await api.post<Tx>("/transactions",{...body,clientRequestId:requestId});
      const replayMismatch=!!tx&&[tx.amount!==amount,tx.type!==kind,tx.date!==date,tx.walletId!==source,(tx.categoryId||null)!==body.categoryId,(tx.toWalletId||null)!==body.toWalletId,(tx.note||"")!==body.note].some(Boolean);
      onSaved({message:replayMismatch?"Đã tìm thấy khoản được lưu trước đó. Kiểm tra lại nội dung.":(old?"Đã cập nhật giao dịch":"Đã lưu "+kindNames[kind].toLocaleLowerCase("vi"))+(date!==clockDate?" ngày "+shortDate(date,date.slice(0,4)!==clockDate.slice(0,4)):"")+".",review:tx});
    }catch(e){E((e as Error).message);}finally{lock.current=false;B(false);}
  }
  async function remove(){
    if(!old||lock.current)return;P(null);lock.current=true;B(true);E("");
    try{await api.del("/transactions/"+old.id);onSaved({message:"Đã xóa giao dịch."});}catch(e){E((e as Error).message);}finally{lock.current=false;B(false);}
  }
  const themeAmt={fontVariant:["tabular-nums" as const],fontSize:compact?35:43,fontWeight:"600" as const,color:c.ink,letterSpacing:-1.6};
  const openWallet=(side:"source"|"target")=>show(side);
  function fieldWallet(side:"source"|"target",label:string){
    const w=index.wallets.get(side==="source"?source:target);
    const caption=w?.name||"Chọn ví";
    return <Pressable accessibilityRole="button" accessibilityLabel={label+", "+caption+(w?.archived?", Đã lưu trữ":"")} accessibilityState={{disabled:historyLock}} disabled={historyLock} onPress={()=>openWallet(side)} style={{minHeight:54,gap:3,justifyContent:"center",paddingRight:4}}><Words size={12.5} muted>{label}</Words><View style={{flexDirection:"row",alignItems:"center",gap:6}}><Icon name={walletIcon(w?.type||"OTHER",w?.icon)} size={18}/><Words size={15} weight="500" style={{flex:1,minWidth:0}}>{caption}{w?.archived?" · Lưu trữ":""}</Words><Icon name={historyLock?"lock":"next"} size={14}/></View></Pressable>;
  }
  const quickCats=suggested.length?<ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} style={{flexGrow:0}} contentContainerStyle={{alignItems:"center",gap:6}}>
      {suggested.map(x=><Pressable key={x.id} accessibilityRole="button" accessibilityLabel={"Chọn nhanh "+index.path(x.id)} accessibilityState={{selected:category===x.id}} onPress={()=>{doneNote();C(x.id);E("");}} style={{minHeight:48,justifyContent:"center"}}>
        <View style={{paddingVertical:5,paddingHorizontal:9,borderRadius:7,flexDirection:"row",alignItems:"center",gap:3,backgroundColor:x.id===category?c.highlight:c.surface}}>{x.id===category&&<Icon name="check" size={13}/>}<Words size={13} weight={x.id===category?"700":"500"}>{x.name}</Words></View>
      </Pressable>)}
    </ScrollView>:null;
  return <KeyboardAvoidingView style={{flex:1,backgroundColor:c.bg}} onLayout={e=>{const h=e.nativeEvent.layout.height;AH(h);if(autoLayout.current){autoLayout.current=false;if(h<790)KP(false);}}} behavior={Platform.OS==="ios"?"padding":undefined}>
    <View style={{paddingLeft:20,paddingRight:8,paddingTop:3}}><Heading title={old?"Sửa giao dịch":kind==="ADJUSTMENT"?"Điều chỉnh số dư":"Ghi khoản"}>{old&&<Pressable ref={more} accessibilityRole="button" accessibilityLabel="Tùy chọn giao dịch" accessibilityState={{expanded:panel==="options"||panel==="delete",disabled:busy}} disabled={busy} onPress={()=>show("options")} style={{height:48,width:48,justifyContent:"center",alignItems:"center"}}><Icon name="more" size={25}/></Pressable>}<IconButton label="Đóng ghi khoản" name="close" onPress={close} disabled={busy}/></Heading></View>
    <ScrollView pointerEvents={busy?"none":"auto"} ref={bodyScroll} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" style={{flex:1}} contentContainerStyle={{paddingHorizontal:18,paddingBottom:10,gap:compact?4:6}}>
      {historyLock?<View style={{gap:5,paddingVertical:4}}><Words size={15} weight="700">{kindNames[kind]} · Giao dịch cũ</Words><Words muted size={13}>Ví đã lưu trữ. Bạn có thể sửa ghi chú, ngày và danh mục; số tiền, loại và ví được giữ nguyên.</Words></View>:kind!=="ADJUSTMENT"?<Segment accent options={[[ "EXPENSE","Chi" ],["INCOME","Thu"],["TRANSFER","Chuyển ví"]]} value={kind} onChange={setKind}/>:<Segment accent options={[[ "up","Tăng số dư" ],["down","Giảm số dư"]]} value={neg?"down":"up"} onChange={v=>N(v==="down")}/>}
      <Pressable accessibilityRole="button" accessibilityLabel={"Số tiền, "+money(amount)+(historyLock?", Không thể sửa":expanded?". Thu bàn phím số":". Mở bàn phím số")} accessibilityState={{disabled:historyLock,expanded}} disabled={historyLock} onPress={togglePad} style={{minHeight:compact?60:68,justifyContent:"center",paddingTop:2,gap:3}}>
        <View style={{flexDirection:"row",justifyContent:"space-between",alignItems:"center",gap:8}}><Words muted size={12.5}>{historyLock?"Số tiền · Lịch sử":old&&expanded&&selectAll.current?"Số tiền · Gõ để thay":"Số tiền"}</Words>{!historyLock&&<Icon name={expanded?"chevron-down":"calculator"} size={22}/>}</View>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.55} style={themeAmt}>{money(amount)}</Text>
      </Pressable><Rule/>
      <View style={{gap:2,paddingTop:2}}><Words muted size={12.5}>Ghi chú</Words><AppInput accessibilityLabel="Ghi chú (tùy chọn)" ref={noteInput} value={note} onChangeText={F} editable={!busy} onFocus={()=>{stopPending();autoLayout.current=false;EN(true);FN(true);KP(false);}} onBlur={()=>{EN(false);FN(false);}} maxLength={2000} placeholder="Ví dụ: Cà phê sáng" placeholderTextColor={c.muted} multiline returnKeyType="done" blurOnSubmit onSubmitEditing={doneNote} style={{minHeight:48,maxHeight:132,color:c.ink,fontSize:16,paddingHorizontal:0,paddingVertical:7,textAlignVertical:"top"}}/></View><Rule/>
      {normal&&<><Pressable accessibilityRole="button" accessibilityLabel={"Danh mục, "+(index.path(category)||"Chọn danh mục")} onPress={()=>show("category")} style={{minHeight:54,justifyContent:"center",gap:3}}><Words muted size={12.5}>{chosen&&!index.leaf(chosen)?"Danh mục · Lịch sử":"Danh mục"}</Words><View style={{flexDirection:"row",alignItems:"center",gap:8}}><Icon name={chosen?categoryIcon(chosen.name,kind,chosen.icon):"category"} size={20}/><Words size={16} weight="500" style={{flex:1}} numberOfLines={3}>{index.path(category)||"Chọn danh mục"}</Words><Icon name="next" size={17}/></View></Pressable>{!expanded&&quickCats}<Rule/></>}
      {kind==="TRANSFER"&&<><View style={{flexDirection:stacked?"column":"row",gap:stacked?3:10}}><View style={{flex:stacked?undefined:1}}>{fieldWallet("source","Từ ví")}</View><View style={{flex:stacked?undefined:1}}>{fieldWallet("target","Đến ví")}</View></View><Rule/></>}
      <View style={{flexDirection:stacked||kind==="TRANSFER"?"column":"row",gap:stacked?3:10,alignItems:"stretch"}}>{kind!=="TRANSFER"&&<View style={{flex:stacked?undefined:1}}>{fieldWallet("source","Ví")}</View>}<View style={{flex:stacked||kind==="TRANSFER"?undefined:1}}><CalendarField label="Ngày" value={date} onOpen={()=>{doneNote();KP(false);}} onChange={A} max={clockDate} stepDays={dimensions.width/dimensions.fontScale>=560}/></View></View><Rule/>
      {old?.date&&date===old.date&&date>clockDate&&<Words muted size={12}>Ngày đã lưu ở tương lai. Bạn có thể giữ nguyên hoặc chọn từ hôm nay trở về trước.</Words>}
      {kind==="TRANSFER"&&<Words muted size={12}>Chuyển ví không tính vào thu hoặc chi.</Words>}
      
    </ScrollView>
    <View style={{paddingHorizontal:20,paddingVertical:6,gap:4}}>
      {!!error&&<Text accessibilityRole="alert" style={{color:c.danger,fontSize:14}}>{error}</Text>}
      {!error&&!busy&&!!missing&&<Words muted size={13} style={{textAlign:"center"}}>{missing}</Words>}
      <Btn primary title={busy?"Đang lưu…":old?"Lưu thay đổi":kind==="TRANSFER"?"Lưu chuyển ví":kind==="ADJUSTMENT"?"Lưu điều chỉnh":"Lưu "+kindNames[kind].toLowerCase()} onPress={()=>void save()} disabled={busy||!ready}/>
    </View>
    {expanded&&<MoneyPad digits={digits} onKey={key} onPreset={n=>{D(String(n));selectAll.current=false;E("");}} onClear={()=>{D("");selectAll.current=false;E("");}} onDone={dismissInputs} disabled={busy}/>}
    {panel==="category"&&<CategorySheet api={api} books={data} kind={kind} chosen={category} onSelect={C} onCreated={x=>{EC(a=>[...a,x]);onCatalogChange();}} onClose={()=>P(null)}/>}
    {(panel==="source"||panel==="target"||panel==="walletNew")&&<Sheet title={(panel==="walletNew"?newWalletFor:panel)==="target"?"Chọn ví nhận":"Chọn ví"} onClose={()=>P(null)}>{active.filter(w=>(panel==="walletNew"?newWalletFor:panel)!=="target"||w.id!==source).map(w=><React.Fragment key={w.id}><ActionRow label={w.name} caption={walletKinds[w.type]+" · "+money(w.balance)} icon={walletIcon(w.type,w.icon)} endIcon={((panel==="walletNew"?newWalletFor:panel)==="target"?target:source)===w.id?"check":null} onPress={()=>{if(panel==="target")T(w.id);else{W(w.id);if(target===w.id)T("");}P(null);}}/><Rule/></React.Fragment>)}<ActionRow label="Tạo ví mới" icon="plus" endIcon={null} onPress={()=>{if(panel!=="walletNew"){NW(panel);P("walletNew");}}}/>{panel==="walletNew"&&<WalletEditor api={api} onClose={()=>P(newWalletFor)} onSaved={w=>{EW(a=>[...a,w]);onCatalogChange();if(newWalletFor==="target")T(w.id);else W(w.id);P(null);}}/>}</Sheet>}
    {panel==="discard"&&<Confirm title="Bỏ thay đổi chưa lưu?" detail="Giao dịch chưa được lưu. Bạn có thể quay lại để ghi tiếp." confirm="Bỏ thay đổi" danger cancel={()=>P(null)} action={onClose}/>}
    {(panel==="options"||panel==="delete")&&<Popup title={panel==="delete"?"Xóa giao dịch?":"Tùy chọn giao dịch"} onClose={panel==="delete"?()=>P("options"):closeOptions}>
      {panel==="options"?<><ActionRow label="Xóa giao dịch" icon="trash" endIcon={null} danger onPress={()=>P("delete")}/><Btn title="Đóng" secondary onPress={closeOptions}/></>:<><Words muted>Khoản này sẽ bị xóa khỏi sổ; số dư và báo cáo sẽ được cập nhật.</Words><View style={{flexDirection:"row",gap:8,flexWrap:"wrap",justifyContent:"flex-end"}}><Btn title="Hủy" secondary onPress={closeOptions}/><Btn title="Xóa giao dịch" danger onPress={()=>void remove()}/></View></>}
    </Popup>}
  </KeyboardAvoidingView>;
}
