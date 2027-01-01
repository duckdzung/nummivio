import {SelectionSheet} from "./Selection";
import {MotionPresence,useIsPresent} from "./motion";
import React,{useEffect,useMemo,useRef,useState} from "react";
import {Keyboard,KeyboardAvoidingView,Platform,ScrollView,TextInput,ActivityIndicator,useWindowDimensions,View} from "react-native";
import {Pressable} from "./Pressable";
import {BackHandler} from "./back";
import {AppText as Text,AppInput} from "./Typography";
import {randomUUID} from "./uuid";
import {useWebKeys} from "./webKeys";
import type {ApiClient} from "./api";
import {errorMessage} from "./errors";
import type {EntryDraft} from "./draft";
import {Icon,categoryIcon,walletIcon} from "./brand";
import {useTheme,contentWidth,font,space,radius} from "./theme";
import {Words,Heading,IconButton,Segment,Rule,Sheet,Confirm,ActionRow} from "./LedgerUI";
import {MoneyPad,useMoneyCalculator} from "./MoneyInput";
import {CalendarField} from "./Calendar";
import {CategorySheet} from "./CategorySheet";
import {WalletEditor} from "./WalletEditor";
import {money,makeIndex,balanceAfterAdjustment,isoLocal,validDate,kindNames,shortDate,recentLeaves,walletKinds,type Wallet,type Category,type Tx,type Books,type DraftRoute} from "./ledger";

type Panel="category"|"childNew"|"source"|"target"|"walletNew"|"discard"|null;
export type EditResult={message:string;review?:Tx};
type Need="calc"|"amount"|"source"|"category"|"target"|"date"|"history"|"";
export function TransactionEditor({api,books,route,resume,onDraft,onClose,onSaved,onCatalogChange}:{api:ApiClient;books:Books;route:DraftRoute;resume?:EntryDraft;onDraft?:(draft:EntryDraft|null)=>void;onClose:()=>void;onSaved:(r:EditResult)=>void;onCatalogChange:()=>void}){
  const c=useTheme(), dimensions=useWindowDimensions(),present=useIsPresent();
  const [availableHeight,AH]=useState(dimensions.height),[availableWidth,AW]=useState(dimensions.width);
  const compact=availableHeight<780||dimensions.fontScale>1.15;
  const stacked=dimensions.width/dimensions.fontScale<300||dimensions.fontScale>=1.3;
  const old=route.tx;
  const [extraWallets,EW]=useState<Wallet[]>([]),[extraCats,EC]=useState<Category[]>([]);
  const merge=<T extends {id:string},>(a:T[],b:T[])=>Array.from(new Map(a.concat(b).map(x=>[x.id,x])).values());
  const data=useMemo(()=>({...books,wallets:merge(books.wallets,extraWallets),categories:merge(books.categories,extraCats)}),[books,extraWallets,extraCats]);
  const index=useMemo(()=>makeIndex(data),[data]), active=data.wallets.filter(w=>!w.archived);
  const [initial]=useState(()=>({kind:old?.type||route.kind||"EXPENSE",digits:old?String(Math.abs(old.amount)):"",neg:!!old&&old.amount<0,source:old?.walletId||route.walletId||data.transactions.find(t=>t.type===(route.kind||"EXPENSE")&&active.some(w=>w.id===t.walletId))?.walletId||active[0]?.id||"",target:old?.toWalletId||"",category:old?.categoryId||"",date:old?.date||route.date||isoLocal(),note:old?.note||"",tagIds:old?.tagIds||[]}));
  const [kind,K]=useState((resume||initial).kind),[digits,D]=useState((resume||initial).digits),[neg,N]=useState((resume||initial).neg),[source,W]=useState((resume||initial).source),[target,T]=useState((resume||initial).target),[category,C]=useState((resume||initial).category),[date,A]=useState((resume||initial).date),[note,F]=useState((resume||initial).note);
  const noteColumns=Math.max(14,Math.floor((Math.min(availableWidth,contentWidth)-96)/(8*dimensions.fontScale)));
  const noteLines=note.split("\n").reduce((sum,line)=>sum+Math.max(1,Math.ceil(line.length/noteColumns)),0);
  const noteHeight=Math.min(132,Math.max(48,26+noteLines*22*dimensions.fontScale));
  const [panel,P]=useState<Panel>(null),[newWalletFor,NW]=useState<"source"|"target">("source");
  const [busy,B]=useState(false),lock=useRef(false),[error,E]=useState(""),[editingNote,EN]=useState(false),[keypad,KP]=useState(!old&&!resume),[attempted,AT]=useState(false),[siblings,SB]=useState(!!old||!!resume);
  const [requestId]=useState(()=>resume?.requestId||randomUUID()),selectAll=useRef(!!old&&!resume),[clockDate]=useState(()=>isoLocal());
  const noteInput=useRef<TextInput>(null), bodyScroll=useRef<ScrollView>(null),calc=useMoneyCalculator(digits,D,selectAll);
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
  // Recent chips stay put while a tap is corrected; siblings follow a choice from the sheet.
  const suggested=useMemo(()=>{
    if(!normal)return [];
    const relevant=siblings&&(chosen?.parentId||chosen&&index.parents.has(chosen.id))?data.categories.filter(x=>x.parentId===(chosen?.parentId||chosen?.id)&&index.leaf(x)).sort((a,b)=>Number(b.id===chosen.id)-Number(a.id===chosen.id)||a.name.localeCompare(b.name,"vi")):recent;
    return relevant.slice(0,dimensions.width/dimensions.fontScale<370?3:6);
  },[normal,chosen,siblings,recent,data.categories,index,dimensions.width,dimensions.fontScale]);
  const amount=Number(digits||0)*(kind==="ADJUSTMENT"&&neg?-1:1);
  const [need,missing]:[Need,string]=calc.pending?["calc","Hoàn tất phép tính bằng = hoặc Xong."]
    :!Number.isSafeInteger(amount)||amount===0||Math.abs(amount)>9e15?["amount","Nhập số tiền để lưu."]
    :!source||(!historyLock&&!active.some(w=>w.id===source))?["source",active.length?"Chọn ví để lưu.":"Tạo ví để lưu."]
    :normal&&(!chosen||chosen.type!==kind||(!index.leaf(chosen)&&!(old?.categoryId===chosen.id&&old?.type===kind)))?["category",chosen&&index.parents.has(chosen.id)?"Chọn một mục con trong "+chosen.name+".":"Chọn danh mục để lưu."]
    :kind==="TRANSFER"&&(!target||target===source||!historyLock&&!active.some(w=>w.id===target))?["target","Chọn ví nhận để lưu."]
    :!validDate(date)?["date","Chọn ngày hợp lệ."]
    :historyLock&&old&&(old.date<=clockDate)!==(date<=clockDate)?["history","Không đổi trạng thái dự kiến của ví lưu trữ."]:["",""];
  const ready=!missing,reason=attempted||digits||calc.pending?missing:"";
  const dirty=kind!==initial.kind||digits!==initial.digits||neg!==initial.neg||source!==initial.source||target!==initial.target||date!==initial.date||note!==initial.note||category!==initial.category;
  // An unfinished sum has no amount yet; keeping its last operand would look like one.
  const draftDigits=calc.pending?"":digits;
  useEffect(()=>{onDraft?.(dirty?{requestId,kind,digits:draftDigits,neg,source,target,category,date,note}:null);},[onDraft,dirty,requestId,kind,draftDigits,neg,source,target,category,date,note]);
  const close=()=>{if(lock.current)return;dismissInputs();if(panel){P(null);return;}if(dirty)P("discard");else onClose();};
  const back=()=>{if(lock.current)return;if(panel){P(null);return;}if(imeVisible||focused||expanded||pendingOpen.current||Keyboard.isVisible?.()){dismissInputs();return;}close();};
  useEffect(()=>{if(!present)return;const h=BackHandler.addEventListener("hardwareBackPress",()=>{back();return true;});return()=>h.remove();});
  function doneNote(){dismissInputs();}
  function show(panel:Panel){dismissInputs();P(panel);E("");}

  function setKind(next:string){if(historyLock||next===kind)return;K(next);C(old?.type===next?old.categoryId||"":"");SB(old?.type===next);E("");}
  function key(k:string){if(lock.current||historyLock)return;E("");calc.key(k);}
  function finishAmount(){if(calc.finish()!==undefined)dismissInputs();}
  /** The save button always responds: it leads to whatever is still missing. */
  function submit(){
    if(ready){void save();return;}
    AT(true);
    if(need==="calc"||need==="amount"){if(!expanded)togglePad();}
    else if(need==="source"||need==="category"||need==="target")show(need);
  }
  useWebKeys(present&&!panel&&!busy,e=>{if(e.key==="Enter"&&(e.ctrlKey||e.metaKey)){e.preventDefault();e.stopPropagation();submit();}});
  async function save(){
    if(lock.current)return;lock.current=true;B(true);E("");doneNote();
    try{
      if(!/^\d+$/.test(digits)||!Number.isSafeInteger(amount)||!amount||Math.abs(amount)>9e15)throw Error("Nhập số tiền lớn hơn 0.");
      if(historyLock&&(kind!==old?.type||source!==old?.walletId||amount!==old?.amount||(target||null)!==(old?.toWalletId||null)))throw Error("Khoản thuộc ví lưu trữ chỉ có thể sửa nội dung.");
      if(!source||(!active.some(w=>w.id===source)&&!historyLock))throw Error("Chọn một ví đang hoạt động.");
      if(normal&&(!chosen||chosen.type!==kind||!index.leaf(chosen)&&!(old?.categoryId===chosen.id&&old?.type===kind)))throw Error("Chọn danh mục cho khoản này.");
      if(kind==="TRANSFER"&&(!target||source===target||(!active.some(w=>w.id===target)&&!historyLock)))throw Error("Chọn ví nhận khác ví chuyển.");
      if(!validDate(date))throw Error("Chọn ngày hợp lệ.");
      const body={type:kind,amount,walletId:source,toWalletId:kind==="TRANSFER"?target:null,categoryId:normal?category:null,date,note:note.trim(),tagIds:initial.tagIds};
      const tx=old?await api.patch<Tx>("/transactions/"+old.id,body):await api.post<Tx>("/transactions",{...body,clientRequestId:requestId});
      const replayMismatch=!!tx&&[tx.amount!==amount,tx.type!==kind,tx.date!==date,tx.walletId!==source,(tx.categoryId||null)!==body.categoryId,(tx.toWalletId||null)!==body.toWalletId,(tx.note||"")!==body.note].some(Boolean);
      onSaved({message:replayMismatch?"Đã tìm thấy khoản được lưu trước đó. Kiểm tra lại nội dung.":(old?"Đã cập nhật giao dịch":"Đã lưu "+kindNames[kind].toLocaleLowerCase("vi"))+(date!==clockDate?" ngày "+shortDate(date,date.slice(0,4)!==clockDate.slice(0,4)):"")+".",review:tx});
    }catch(e){E(errorMessage(e));}finally{lock.current=false;B(false);}
  }
  const themeAmt={fontVariant:["tabular-nums" as const],fontSize:compact?font.total:font.amount,fontWeight:"600" as const,color:digits?c.ink:c.muted,letterSpacing:-1.6};
  const groupId=chosen?.parentId||(chosen&&index.parents.has(chosen.id)?chosen.id:undefined);
  const canAddChild=groupId&&index.cats.has(groupId)&&!index.cats.get(groupId)?.archived;
  const categoryLabel=chosen?index.historyLabel(chosen.id):"Chọn danh mục";
  const adjusted=index.wallets.get(source);
  const adjustedText=adjusted?"Hiện có "+money(adjusted.balance)+(ready&&date<=clockDate?" → "+money(balanceAfterAdjustment(adjusted,amount,date,old,clockDate)):""):"";
  const badge=(name:Parameters<typeof Icon>[0]["name"],selected=false)=><View style={{width:36,height:36,borderRadius:radius.full,backgroundColor:selected?c.highlight:c.surface,alignItems:"center",justifyContent:"center"}}><Icon name={name} size={20}/></View>;
  function fieldWallet(side:"source"|"target",label:string){
    const w=index.wallets.get(side==="source"?source:target),caption=w?.name||"Chọn ví";
    return <Pressable accessibilityRole="button" accessibilityLabel={label+", "+caption} accessibilityState={{disabled:historyLock}} disabled={historyLock} onPress={()=>show(side)} style={{minHeight:48,flexDirection:"row",alignItems:"center",gap:space.md}}>{badge(walletIcon(w?.type||"OTHER",w?.icon))}<Words size={font.body} weight="500" style={{flex:1,minWidth:0}}>{kind==="TRANSFER"&&<Words muted size={font.small}>{side==="source"?"Từ: ":"Đến: "}</Words>}{caption}</Words><Icon name={historyLock?"lock":"next"} size={15}/></Pressable>;
  }
  const quickCats=(suggested.length||siblings&&canAddChild)?<View style={{flexDirection:"row",flexWrap:"wrap",alignItems:"center",gap:space.xs,marginLeft:dimensions.width/dimensions.fontScale>=365?48:0}}>
    {suggested.map(x=><Pressable key={x.id} accessibilityRole="button" accessibilityLabel={"Chọn nhanh "+index.path(x.id)} accessibilityState={{selected:category===x.id}} onPress={()=>{if(editingNote||imeVisible)doneNote();C(x.id);E("");}} style={{minHeight:48,justifyContent:"center",maxWidth:"100%"}}><View style={{minHeight:34,paddingVertical:6,paddingHorizontal:10,borderRadius:radius.full,borderWidth:1,borderColor:x.id===category?c.ink:c.border,backgroundColor:x.id===category?c.highlight:"transparent"}}><Words size={font.small} weight={x.id===category?"700":"500"}>{suggested.some(y=>y.id!==x.id&&y.name===x.name)?index.path(x.id):x.name}</Words></View></Pressable>)}
    {siblings&&canAddChild&&<Pressable accessibilityRole="button" accessibilityLabel="Thêm danh mục con" onPress={()=>show("childNew")} style={{width:48,height:48,alignItems:"center",justifyContent:"center"}}><View style={{width:34,height:34,borderWidth:1,borderColor:c.border,borderRadius:radius.full,alignItems:"center",justifyContent:"center"}}><Icon name="plus" size={18}/></View></Pressable>}
  </View>:null;
  const kindControl=historyLock?<Words size={font.body} weight="600">{kindNames[kind]}</Words>:kind!=="ADJUSTMENT"?<Segment options={[["EXPENSE","Chi"],["INCOME","Thu"],["TRANSFER","Chuyển"]]} value={kind} onChange={setKind}/>:<Segment options={[["up","Tăng"],["down","Giảm"]]} value={neg?"down":"up"} onChange={v=>N(v==="down")}/>;
  const saveLabel=old?"Lưu thay đổi":kind==="TRANSFER"?"Lưu chuyển ví":kind==="ADJUSTMENT"?"Lưu điều chỉnh":"Lưu "+kindNames[kind].toLowerCase();
  const saveAction=<Pressable accessibilityRole="button" accessibilityLabel={saveLabel} accessibilityHint={missing||undefined} accessibilityState={{disabled:busy,busy}} disabled={busy} onPress={submit} style={({pressed})=>({minHeight:50,borderRadius:radius.control,backgroundColor:ready&&!busy?c.action:c.surface,alignItems:"center",justifyContent:"center",opacity:pressed?.65:1})}>{busy?<View style={{flexDirection:"row",alignItems:"center",gap:space.sm}}><ActivityIndicator size="small" color={ready?c.bg:c.muted}/><Words size={font.label} weight="600" style={{color:ready?c.bg:c.muted}}>Đang lưu…</Words></View>:<Words size={font.label} weight="600" style={{color:ready?c.bg:c.muted}}>{saveLabel}</Words>}</Pressable>;
  const title=old?"Sửa giao dịch":kind==="ADJUSTMENT"?"Điều chỉnh số dư":"Ghi khoản";
  const large=!!old||kind==="ADJUSTMENT"||stacked;
  return <KeyboardAvoidingView style={{flex:1,backgroundColor:c.bg}} onLayout={e=>{AH(e.nativeEvent.layout.height);AW(e.nativeEvent.layout.width);}} behavior={Platform.OS==="ios"?"padding":undefined}>
    <View style={{paddingHorizontal:8,backgroundColor:c.bg,flexDirection:"row",alignItems:"center",gap:space.xs}}><IconButton label="Đóng ghi khoản" name="close" onPress={close} disabled={busy}/><View style={{flex:1,minWidth:0}}>{large?<Words header size={font.title} weight="600">{title}</Words>:<>{/* The segmented control takes the title's place; screen readers still get a heading. */}<Text accessibilityRole="header" style={{position:"absolute",width:1,height:1,overflow:"hidden",color:"transparent"}}>{title}</Text>{kindControl}</>}</View></View>
    {large&&<View style={{paddingHorizontal:16,paddingBottom:4}}>{kindControl}</View>}
    <ScrollView pointerEvents={busy?"none":"auto"} ref={bodyScroll} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" style={{flex:1}} contentContainerStyle={{paddingHorizontal:20,paddingTop:compact?4:10,paddingBottom:8,gap:compact?3:10}}>
      {historyLock&&<Words muted size={font.small}>Ví đã lưu trữ. Chỉ sửa ghi chú, ngày và danh mục.</Words>}
      <Pressable accessibilityRole="button" accessibilityLabel={"Số tiền, "+money(amount)+(historyLock?", Không thể sửa":expanded?". Thu bàn phím số":". Mở bàn phím số")} accessibilityState={{disabled:historyLock,expanded}} disabled={historyLock} onPress={togglePad} style={{minHeight:compact?54:88,justifyContent:"center",alignItems:"center",gap:space.xs}}><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.55} style={[themeAmt,{width:"100%",textAlign:"center"}]}>{digits?money(amount):"0 ₫"}</Text>{!!calc.expression&&<Words muted size={font.small}>{calc.expression}</Words>}</Pressable>
      {/* Always reserves its line, so the form does not jump while an amount is typed. */}
      <View style={{minHeight:20,marginTop:compact?-3:-8,justifyContent:"center"}}>{calc.error||error?<Text accessibilityRole="alert" style={{color:c.danger,fontSize:font.small,textAlign:"center"}}>{calc.error||error}</Text>:!!reason&&<Text accessibilityLiveRegion="polite" style={{color:c.muted,fontSize:font.small,textAlign:"center"}}>{reason}</Text>}</View>
      <View style={{flexDirection:"row",alignItems:"flex-start",gap:space.md,minHeight:48}}>{/* A larger way into the field beside it, not a control of its own. */}<Pressable accessible={false} focusable={false} importantForAccessibility="no" hitSlop={6} onPress={()=>noteInput.current?.focus()} style={{marginTop:6}}>{badge("edit")}</Pressable><AppInput accessibilityLabel="Ghi chú (tùy chọn)" ref={noteInput} value={note} onChangeText={F} editable={!busy} onFocus={()=>{stopPending();EN(true);FN(true);KP(false);}} onBlur={()=>{EN(false);FN(false);}} maxLength={2000} placeholder="Ghi chú" placeholderTextColor={c.muted} multiline returnKeyType="done" blurOnSubmit onSubmitEditing={doneNote} style={{flex:1,height:noteHeight,minHeight:48,maxHeight:132,color:c.ink,fontSize:font.body,paddingVertical:13,textAlignVertical:"top"}}/></View>
      {normal&&<><Pressable accessibilityRole="button" accessibilityLabel={"Danh mục, "+categoryLabel} onPress={()=>show("category")} style={{minHeight:48,flexDirection:"row",alignItems:"center",gap:space.md}}>{badge(chosen?categoryIcon(chosen.name,kind,chosen.icon):"category",!!chosen)}<Words size={font.body} weight="500" style={{flex:1}}>{categoryLabel}</Words><Icon name="next" size={17}/></Pressable>{quickCats}</>}
      {kind==="TRANSFER"?<>{fieldWallet("source","Từ ví")}{fieldWallet("target","Đến ví")}</>:fieldWallet("source","Ví")}
      {kind==="ADJUSTMENT"&&!historyLock&&adjusted&&<Text accessibilityLabel={adjustedText.replace(" → ",", sau điều chỉnh ")} style={{fontSize:font.label,color:c.muted,marginLeft:48,fontVariant:["tabular-nums"]}}>{adjustedText}</Text>}
      <CalendarField entry labelMode="value" label="Ngày" value={date} onOpen={()=>{doneNote();KP(false);}} onChange={A} stepDays/>
      {date>clockDate&&<Words muted size={font.small} style={{textAlign:"center"}}>Giao dịch dự kiến · Chưa tính vào số dư hiện tại</Words>}
      {kind==="TRANSFER"&&<Words muted size={font.small} style={{textAlign:"center"}}>Không tính vào thu/chi.</Words>}
    </ScrollView>
    <View style={{paddingHorizontal:20,paddingTop:6,paddingBottom:8}}>{saveAction}</View>
    <MotionPresence kind="dock" instant={!present||editingNote||imeVisible||!!panel}>{expanded&&<MoneyPad digits={digits} onKey={key} onClear={calc.clear} onDone={finishAmount} doneLabel="Ẩn bàn phím số" doneText="Ẩn phím" disabled={busy}/>}</MotionPresence>
    {(panel==="category"||panel==="childNew")&&<CategorySheet api={api} cats={data.categories} kind={kind} chosen={category} initialCreateParent={panel==="childNew"?groupId:undefined} onSelect={id=>{C(id);SB(true);}} onCreated={x=>{EC(a=>[...a,x]);onCatalogChange();}} onClose={()=>P(null)}/>}
    {(panel==="source"||panel==="target")&&<SelectionSheet title={panel==="target"?"Chọn ví nhận":"Chọn ví"} choices={active.filter(w=>panel!=="target"||w.id!==source).map(w=>({id:w.id,title:w.name,meta:money(w.balance),icon:walletIcon(w.type,w.icon)}))} value={panel==="target"?target:source} onChange={id=>{if(panel==="target")T(id);else{W(id);if(target===id)T("")}}} onClose={()=>P(null)} extra={<ActionRow label="Tạo ví mới" icon="plus" endIcon={null} onPress={()=>{NW(panel);P("walletNew")}}/>}/>}
    {panel==="walletNew"&&<WalletEditor api={api} onClose={()=>P(newWalletFor)} onSaved={w=>{EW(a=>[...a,w]);onCatalogChange();if(newWalletFor==="target")T(w.id);else{W(w.id);if(target===w.id)T("")}P(null)}}/>}
    {panel==="discard"&&<Confirm title="Bỏ thay đổi?" detail="Giao dịch chưa được lưu." confirm="Bỏ thay đổi" cancelLabel="Tiếp tục sửa" danger cancel={()=>P(null)} action={onClose}/>}
  </KeyboardAvoidingView>;
}
