import {errorMessage} from "./errors";
import {useIsPresent} from "./motion";
import React,{useEffect,useRef,useState} from "react";
import {ScrollView,View,useWindowDimensions} from "react-native";
import {Pressable} from "./Pressable";
import {BackHandler} from "./back";
import {AppText as Text} from "./Typography";
import {useTheme,font,space,radius} from "./theme";
import type {ApiClient} from "./api";
import {Icon,categoryIcon,walletIcon} from "./brand";
import {Btn} from "./components";
import {Words,Heading,Rule,ActionRow,IconButton,Popup,Confirm,restoreFocus} from "./LedgerUI";
import {makeIndex,canRestore,kindNames,txAmount,dayDisplay,walletPath,isoLocal,type Tx,type Books} from "./ledger";
export function TransactionDetail({api,books,tx,onBack,onEdit,onDeleted}:{api:ApiClient;books:Books;tx:Tx;onBack:()=>void;onEdit:()=>void;onDeleted:()=>void}){
  const c=useTheme(),{fontScale}=useWindowDimensions(),i=makeIndex(books),category=tx.categoryId?i.cats.get(tx.categoryId):undefined,source=i.wallets.get(tx.walletId),target=tx.toWalletId?i.wallets.get(tx.toWalletId):undefined;
  const [menu,M]=useState<"delete"|null>(null),[busy,B]=useState(false),[error,E]=useState(""),lock=useRef(false),more=useRef<View>(null);
  const closeMenu=()=>{if(!lock.current){M(null);restoreFocus(more.current);}};
  // The toast offers undo; only a deletion that cannot be undone asks first.
  const present=useIsPresent(),undoable=canRestore(tx,i);
  useEffect(()=>{if(!present)return;const h=BackHandler.addEventListener("hardwareBackPress",()=>{if(lock.current)return true;if(menu){closeMenu();return true;}onBack();return true;});return()=>h.remove();});
  async function remove(){
    if(lock.current)return;lock.current=true;B(true);E("");M(null);
    try{await api.del("/transactions/"+tx.id);onDeleted();}
    catch(e){E(errorMessage(e));}finally{B(false);lock.current=false;}
  }
  const row=(label:string,value:string,icon?:Parameters<typeof Icon>[0]["name"])=><View accessible accessibilityLabel={label+", "+value} style={{minHeight:54,flexDirection:"row",alignItems:"center",gap:space.md}}><View style={{width:36,height:36,borderRadius:radius.full,backgroundColor:c.surface,alignItems:"center",justifyContent:"center"}}>{icon&&<Icon name={icon} size={20}/>}</View><Words weight="500" style={{flex:1,minWidth:0}}>{value}</Words></View>;
  return <View style={{flex:1,backgroundColor:c.bg}}>
    <View style={{paddingHorizontal:10,flexDirection:"row",alignItems:"center",gap:space.xs}}><IconButton name="back" label="Quay lại giao dịch" onPress={onBack} disabled={busy}/><Words header size={font.title} weight="600">{tx.type==="EXPENSE"?"Chi tiết khoản chi":tx.type==="INCOME"?"Chi tiết khoản thu":kindNames[tx.type]}</Words></View>
    <ScrollView contentContainerStyle={{paddingHorizontal:20,paddingTop:16,paddingBottom:22,gap:space.sm}}>
      <View style={{alignItems:"center",gap:space.sm,paddingVertical:22}}><Text adjustsFontSizeToFit numberOfLines={1} minimumFontScale={.58} style={{fontSize:fontScale>1.3?font.total:font.amount,fontWeight:"600",fontVariant:["tabular-nums"],color:tx.type==="INCOME"?c.income:tx.type==="EXPENSE"?c.expense:tx.type==="TRANSFER"?c.transfer:c.ink,letterSpacing:-1.5,width:"100%",textAlign:"center"}}>{txAmount(tx)}</Text><Words muted size={font.small}>{dayDisplay(tx.date,true)}{tx.date>isoLocal()?" · Dự kiến":""}</Words></View>
      {!!tx.note?.trim()&&row("Ghi chú",tx.note,"edit")}
      {!!category&&row("Danh mục",i.historyLabel(category.id),categoryIcon(category.name,category.type,category.icon))}
      {row(tx.type==="TRANSFER"?"Từ ví":"Ví",(tx.type==="TRANSFER"?"Từ: ":"")+(source?.name||i.walletName(tx.walletId))+(source?.archived?" · Đã lưu trữ":""),walletIcon(source?.type||"OTHER",source?.icon))}
      {target&&row("Đến ví","Đến: "+target.name+(target.archived?" · Đã lưu trữ":""),walletIcon(target.type,target.icon))}
      {!!error&&<Text accessibilityRole="alert" style={{color:c.danger,paddingVertical:12}}>{error}</Text>}
    </ScrollView>
    <View style={{paddingHorizontal:20,paddingVertical:10,flexDirection:"row",gap:space.sm}}><Pressable accessibilityRole="button" accessibilityLabel="Xóa giao dịch" disabled={busy} onPress={()=>{if(undoable)void remove();else M("delete");}} style={{width:48,minHeight:48,borderWidth:1,borderColor:c.controlBorder,borderRadius:radius.control,alignItems:"center",justifyContent:"center"}}><Icon name="trash" color={c.danger} size={22}/></Pressable><View style={{flex:1}}><Btn title={busy?"Đang xóa…":"Chỉnh sửa"} icon="edit" primary disabled={busy} onPress={onEdit}/></View></View>
    {menu&&<Confirm title="Xóa giao dịch?" detail="Ví hoặc danh mục của khoản này đã lưu trữ nên không thể hoàn tác. Số dư và báo cáo sẽ được cập nhật." confirm="Xóa giao dịch" danger cancel={closeMenu} action={()=>void remove()}/>}
  </View>
}
