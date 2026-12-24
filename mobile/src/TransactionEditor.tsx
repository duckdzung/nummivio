import React,{useEffect,useMemo,useRef,useState} from "react";
import {BackHandler,Keyboard,KeyboardAvoidingView,Platform,Pressable,ScrollView,Text,TextInput,useWindowDimensions,View} from "react-native";
import * as Crypto from "expo-crypto";
import type {ApiClient} from "./api";
import {Icon,categoryIcon,walletIcon} from "./brand";
import {Btn} from "./components";
import {useTheme} from "./theme";
import {Words,Heading,IconButton,Segment,Rule,Sheet,Confirm,ActionRow} from "./LedgerUI";
import {CalendarField} from "./Calendar";
import {CategorySheet} from "./CategorySheet";
import {WalletEditor} from "./WalletEditor";
import {money,makeIndex,isoLocal,validDate,kindNames,shortDate,recentLeaves,amountPresets,walletKinds,type Wallet,type Category,type Tx,type Books,type DraftRoute} from "./ledger";

type Panel="category"|"source"|"target"|"walletNew"|"tags"|"discard"|"delete"|null;
export type EditResult={message:string;review?:Tx};
export function TransactionEditor({api,books,route,onClose,onSaved,onCatalogChange}:{api:ApiClient;books:Books;route:DraftRoute;onClose:()=>void;onSaved:(r:EditResult)=>void;onCatalogChange:()=>void}){
  const c=useTheme(), dimensions=useWindowDimensions(), compact=dimensions.height<740, small=dimensions.height<550;
  const old=route.tx;
  const [extraWallets,EW]=useState<Wallet[]>([]),[extraCats,EC]=useState<Category[]>([]);
  const merge=<T extends {id:string},>(a:T[],b:T[])=>Array.from(new Map(a.concat(b).map(x=>[x.id,x])).values());
  const data=useMemo(()=>({...books,wallets:merge(books.wallets,extraWallets),categories:merge(books.categories,extraCats)}),[books,extraWallets,extraCats]);
  const index=useMemo(()=>makeIndex(data),[data]), active=data.wallets.filter(w=>!w.archived);
  const [initial]=useState(()=>({kind:old?.type||route.kind||"EXPENSE",digits:old?String(Math.abs(old.amount)):"",neg:!!old&&old.amount<0,source:old?.walletId||route.walletId||active[0]?.id||"",target:old?.toWalletId||"",category:old?.categoryId||"",date:old?.date||route.date||isoLocal(),note:old?.note||"",tagIds:old?.tagIds||[]}));
  const [kind,K]=useState(initial.kind),[digits,D]=useState(initial.digits),[neg,N]=useState(initial.neg),[source,W]=useState(initial.source),[target,T]=useState(initial.target),[category,C]=useState(initial.category),[date,A]=useState(initial.date),[note,F]=useState(initial.note),[tagIds,G]=useState(initial.tagIds);
  const [panel,P]=useState<Panel>(null),[newWalletFor,NW]=useState<"source"|"target">("source");
  const [busy,B]=useState(false),lock=useRef(false),[error,E]=useState(""),[editingNote,EN]=useState(false),[keypad,KP]=useState(!small);
  const [requestId]=useState(()=>Crypto.randomUUID()),selectAll=useRef(!!old),[clockDate]=useState(()=>isoLocal());
  const noteInput=useRef<TextInput>(null);
  const normal=kind==="EXPENSE"||kind==="INCOME",chosen=category?index.cats.get(category):undefined;
  const recent=useMemo(()=>recentLeaves(data.transactions,kind,index,4),[data.transactions,kind,index]);
  const suggested=useMemo(()=>{
    if(!normal)return [];
    const relevant=chosen?.parentId?data.categories.filter(x=>x.parentId===chosen.parentId&&index.leaf(x)).sort((a,b)=>Number(b.id===chosen.id)-Number(a.id===chosen.id)||a.name.localeCompare(b.name,"vi")):recent;
    return relevant.slice(0,4);
  },[normal,chosen,recent,data.categories,index]);
  const amount=Number(digits||0)*(kind==="ADJUSTMENT"&&neg?-1:1);
  const dirty=kind!==initial.kind||digits!==initial.digits||neg!==initial.neg||source!==initial.source||target!==initial.target||date!==initial.date||note!==initial.note||category!==initial.category||tagIds.join()!==initial.tagIds.join();
  const close=()=>{if(lock.current)return;if(panel){P(null);return;}if(dirty)P("discard");else onClose();};
  useEffect(()=>{const h=BackHandler.addEventListener("hardwareBackPress",()=>{close();return true;});return()=>h.remove();});
  function doneNote(){noteInput.current?.blur();Keyboard.dismiss();EN(false);}
  function show(panel:Panel){doneNote();P(panel);E("");}
  function setKind(next:string){if(next===kind)return;K(next);C(old?.type===next?old.categoryId||"":"");E("");}
  function key(k:string){
    if(lock.current)return;E("");
    if(k==="del"){D(prev=>prev.slice(0,-1));selectAll.current=false;return;}
    const replace=selectAll.current;selectAll.current=false;
    D(prev=>{const next=((replace?"":prev)+k).replace(/^0+(?=\d)/,"");return next.length<=16&&Number(next)<=9e15?next:prev;});
  }
  async function save(){
    if(lock.current)return;lock.current=true;B(true);E("");doneNote();
    try{
      if(!/^\d+$/.test(digits)||!Number.isSafeInteger(amount)||!amount||Math.abs(amount)>9e15)throw Error("Nhập số tiền lớn hơn 0.");
      if(!source||!active.some(w=>w.id===source))throw Error("Chọn một ví đang hoạt động.");
      if(normal&&(!chosen||chosen.type!==kind||!index.leaf(chosen)&&!(old?.categoryId===chosen.id&&old?.type===kind)))throw Error("Chọn danh mục cho khoản này.");
      if(kind==="TRANSFER"&&(!active.some(w=>w.id===target)||source===target))throw Error("Chọn ví nhận khác ví chuyển.");
      if(!validDate(date)||date>clockDate&&date!==old?.date)throw Error("Chọn ngày giao dịch không sau hôm nay.");
      const body={type:kind,amount,walletId:source,toWalletId:kind==="TRANSFER"?target:null,categoryId:normal?category:null,date,note:note.trim(),tagIds};
      const tx=old?await api.patch<Tx>("/transactions/"+old.id,body):await api.post<Tx>("/transactions",{...body,clientRequestId:requestId});
      const replayMismatch=!!tx&&[tx.amount!==amount,tx.type!==kind,tx.date!==date,tx.walletId!==source,(tx.categoryId||null)!==body.categoryId,(tx.toWalletId||null)!==body.toWalletId,(tx.note||"")!==body.note].some(Boolean);
      onSaved({message:replayMismatch?"Đã tìm thấy khoản được lưu trước đó. Kiểm tra lại nội dung.":(old?"Đã cập nhật giao dịch":"Đã lưu "+kindNames[kind].toLocaleLowerCase("vi"))+(date!==clockDate?" ngày "+shortDate(date,date.slice(0,4)!==clockDate.slice(0,4)):"")+".",review:tx});
    }catch(e){E((e as Error).message);}finally{lock.current=false;B(false);}
  }
  async function remove(){
    if(!old||lock.current)return;P(null);lock.current=true;B(true);E("");
    try{await api.del("/transactions/"+old.id);onSaved({message:"Đã xóa giao dịch."});}catch(e){E((e as Error).message);}finally{lock.current=false;B(false);}
  }
  const themeAmt={fontVariant:["tabular-nums" as const],fontSize:compact?35:43,fontWeight:"700" as const,color:c.ink,letterSpacing:-1.6};
  const openWallet=(side:"source"|"target")=>show(side);
  function fieldWallet(side:"source"|"target",label:string){
    const w=index.wallets.get(side==="source"?source:target);return <Pressable accessibilityRole="button" accessibilityLabel={label+", "+(w?.name||"Chọn ví")} onPress={()=>openWallet(side)} style={{minHeight:56,gap:5,justifyContent:"center",paddingRight:4}}><Words size={13} weight="600" muted>{label}</Words><View style={{flexDirection:"row",alignItems:"center",gap:6}}><Icon name={walletIcon(w?.type||"OTHER")} size={18}/><Words size={15} weight="600" numberOfLines={2} style={{flexShrink:1}}>{w?.name||"Chọn ví"}</Words><Icon name="next" size={14}/></View></Pressable>;
  }
  const padHeight=compact?44:48, slim=dimensions.height<710||dimensions.fontScale>1.2;
  const quickCats=suggested.length?<ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} style={{flexGrow:0}} contentContainerStyle={{alignItems:"center",gap:6}}>
      {suggested.map(x=><Pressable key={x.id} accessibilityRole="button" accessibilityLabel={"Chọn nhanh "+index.path(x.id)} accessibilityState={{selected:category===x.id}} onPress={()=>{doneNote();C(x.id);E("");}} style={{minHeight:44,justifyContent:"center"}}>
        <View style={{paddingVertical:5,paddingHorizontal:9,borderRadius:7,flexDirection:"row",alignItems:"center",gap:3,backgroundColor:x.id===category?c.highlight:c.surface}}>{x.id===category&&<Icon name="check" size={13}/>}<Words size={13} weight={x.id===category?"700":"500"}>{x.name}</Words></View>
      </Pressable>)}
    </ScrollView>:null;
  return <KeyboardAvoidingView style={{flex:1,backgroundColor:c.bg}} behavior={Platform.OS==="ios"?"padding":undefined}>
    <View style={{paddingLeft:20,paddingRight:8,paddingTop:3}}><Heading title={old?"Sửa giao dịch":kind==="ADJUSTMENT"?"Điều chỉnh số dư":"Ghi khoản"}><IconButton label="Đóng ghi khoản" name="close" onPress={close} disabled={busy}/></Heading></View>
    <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" style={{flex:1}} contentContainerStyle={{paddingHorizontal:20,paddingBottom:4,gap:compact?3:5}}>
      {kind!=="ADJUSTMENT"?<Segment accent options={[[ "EXPENSE","Chi" ],["INCOME","Thu"],["TRANSFER","Chuyển ví"]]} value={kind} onChange={setKind}/>:<Segment accent options={[[ "up","Tăng số dư" ],["down","Giảm số dư"]]} value={neg?"down":"up"} onChange={v=>N(v==="down")}/>}
      <Pressable accessibilityRole="button" accessibilityLabel={"Số tiền, "+money(amount)+". Mở bàn phím số"} onPress={()=>{doneNote();KP(true);}} style={{minHeight:compact?64:76,justifyContent:"center",paddingTop:4}}><Words muted size={13} weight="600">{old&&selectAll.current?"Số tiền · Gõ để thay":"Số tiền"}</Words><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.48} style={themeAmt}>{money(amount)}</Text></Pressable><Rule/>
      <View style={{paddingTop:5}}><Words muted size={13} weight="600">Ghi chú</Words><TextInput accessibilityLabel="Ghi chú (tùy chọn)" ref={noteInput} value={note} onChangeText={F} onFocus={()=>EN(true)} onBlur={()=>EN(false)} maxLength={2000} placeholder="Thêm ghi chú (tùy chọn)" placeholderTextColor={c.muted} returnKeyType="done" onSubmitEditing={doneNote} style={{minHeight:40,color:c.ink,fontSize:17,paddingHorizontal:0,paddingVertical:5}}/></View><Rule/>
      {normal&&<><Pressable accessibilityRole="button" accessibilityLabel={"Danh mục, "+(index.path(category)||"Chọn danh mục")} onPress={()=>show("category")} style={{minHeight:56,justifyContent:"center",gap:5}}><Words muted size={13} weight="600">{chosen&&!index.leaf(chosen)?"Danh mục · Lịch sử":"Danh mục"}</Words><View style={{flexDirection:"row",alignItems:"center",gap:8}}><Icon name={chosen?categoryIcon(chosen.name,kind,chosen.icon):"category"} size={20}/><Words size={16} weight="600" style={{flex:1}} numberOfLines={2}>{index.path(category)||"Chọn danh mục"}</Words><Icon name="next" size={17}/></View></Pressable>{!slim&&quickCats}<Rule/></>}
      {kind==="TRANSFER"&&<><View style={{flexDirection:"row",gap:12}}><View style={{flex:1}}>{fieldWallet("source","Từ ví")}</View><View style={{flex:1}}>{fieldWallet("target","Đến ví")}</View></View><Rule/></>}
      <View style={{flexDirection:"row",gap:12,alignItems:"center"}}>{kind!=="TRANSFER"&&<View style={{flex:1}}>{fieldWallet("source","Ví")}</View>}<View style={{flex:1}}><CalendarField label="Ngày" value={date} onChange={A} max={clockDate} stepDays={dimensions.width>=560}/></View></View><Rule/>{normal&&slim&&quickCats}
      {old?.date&&date===old.date&&date>clockDate&&<Words muted size={12}>Ngày đã lưu ở tương lai. Bạn có thể giữ nguyên hoặc chọn từ hôm nay trở về trước.</Words>}
      {kind==="TRANSFER"&&<Words muted size={12}>Chuyển ví không tính vào thu hoặc chi.</Words>}
      {data.tags.length>0&&<Pressable accessibilityRole="button" onPress={()=>show("tags")} style={{minHeight:44,flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}><Words size={14} muted style={{flex:1}}>{tagIds.length?data.tags.filter(g=>tagIds.includes(g.id)).map(g=>"#"+g.name).join("  "):"Thêm nhãn (tùy chọn)"}</Words><Icon name="next" size={14}/></Pressable>}
      {old&&<ActionRow label="Xóa giao dịch" icon="trash" endIcon={null} danger onPress={()=>show("delete")}/>}
    </ScrollView>
    <View style={{paddingHorizontal:20,paddingVertical:6,gap:4}}>
      {!!error&&<Text accessibilityRole="alert" style={{color:c.danger,fontSize:14}}>{error}</Text>}
      <Btn primary title={busy?"Đang lưu…":old?"Lưu thay đổi":kind==="TRANSFER"?"Lưu chuyển ví":kind==="ADJUSTMENT"?"Lưu điều chỉnh":"Lưu "+kindNames[kind].toLowerCase()} onPress={()=>void save()} disabled={busy}/>
    </View>
    {!editingNote&&keypad&&<View style={{backgroundColor:c.surface,paddingHorizontal:14,paddingTop:5,paddingBottom:4}}>
      <Words muted size={11}>Đặt nhanh số tiền</Words><View style={{flexDirection:"row",gap:5,paddingBottom:2}}>{amountPresets(digits).map(n=><Pressable key={n} accessibilityRole="button" accessibilityLabel={"Đặt số tiền "+money(n)} accessibilityHint="Thay thế số tiền đang nhập" onPress={()=>{D(String(n));selectAll.current=false;E("");}} style={{flex:1,minHeight:compact?36:42,alignItems:"center",justifyContent:"center",borderRadius:7,backgroundColor:c.bg}}><Words size={13} weight="700">{n.toLocaleString("vi-VN")}</Words></Pressable>)}{small&&<IconButton name="chevron-down" label="Thu bàn phím số" onPress={()=>KP(false)}/>}</View>
      {[[ "1","2","3" ],["4","5","6"],["7","8","9"],["000","0","del"]].map((row,i)=><View key={i} style={{flexDirection:"row"}}>{row.map(k=><Pressable key={k} accessibilityRole="button" accessibilityLabel={k==="del"?"Xóa một chữ số":k} onPress={()=>key(k)} delayLongPress={550} onLongPress={k==="del"?()=>{D("");selectAll.current=false;}:undefined} style={({pressed})=>({flex:1,minHeight:padHeight,alignItems:"center",justifyContent:"center",borderRadius:7,backgroundColor:pressed?c.highlight:"transparent"})}><Text style={{color:c.ink,fontSize:k==="000"?20:24,fontWeight:"500",fontVariant:["tabular-nums"]}}>{k==="del"?"⌫":k}</Text></Pressable>)}</View>)}
    </View>}
    {panel==="category"&&<CategorySheet api={api} books={data} kind={kind} chosen={category} onSelect={C} onCreated={x=>{EC(a=>[...a,x]);onCatalogChange();}} onClose={()=>P(null)}/>}
    {(panel==="source"||panel==="target")&&<Sheet title={panel==="target"?"Chọn ví nhận":"Chọn ví"} onClose={()=>P(null)}>{active.filter(w=>panel!=="target"||w.id!==source).map(w=><React.Fragment key={w.id}><ActionRow label={w.name} caption={walletKinds[w.type]+" · "+money(w.balance)} icon={walletIcon(w.type)} endIcon={(panel==="target"?target:source)===w.id?"check":null} onPress={()=>{if(panel==="target")T(w.id);else{W(w.id);if(target===w.id)T("");}P(null);}}/><Rule/></React.Fragment>)}<ActionRow label="Tạo ví mới" icon="plus" endIcon={null} onPress={()=>{NW(panel);P("walletNew");}}/></Sheet>}
    {panel==="walletNew"&&<WalletEditor api={api} onClose={()=>P(newWalletFor)} onSaved={w=>{EW(a=>[...a,w]);onCatalogChange();if(newWalletFor==="target")T(w.id);else W(w.id);P(null);}}/>}
    {panel==="tags"&&<Sheet title="Nhãn giao dịch" onClose={()=>P(null)} footer={<Btn primary title="Xong" onPress={()=>P(null)}/>}>{data.tags.map(tag=><ActionRow key={tag.id} label={tag.name} icon="tag" selected={tagIds.includes(tag.id)} endIcon={tagIds.includes(tag.id)?"check":null} onPress={()=>G(ids=>ids.includes(tag.id)?ids.filter(x=>x!==tag.id):[...ids,tag.id])}/>)}</Sheet>}
    {panel==="discard"&&<Confirm title="Bỏ thay đổi chưa lưu?" detail="Giao dịch chưa được lưu. Bạn có thể quay lại để ghi tiếp." confirm="Bỏ thay đổi" danger cancel={()=>P(null)} action={onClose}/>}
    {panel==="delete"&&<Confirm title="Xóa giao dịch?" detail="Khoản này sẽ được xóa khỏi sổ. Số dư và báo cáo sẽ cập nhật." confirm="Xóa giao dịch" danger cancel={()=>P(null)} action={()=>void remove()}/>}
  </KeyboardAvoidingView>;
}
