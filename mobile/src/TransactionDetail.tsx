import React,{useEffect,useRef,useState} from "react";
import {BackHandler,Pressable,ScrollView,View,useWindowDimensions} from "react-native";
import {AppText as Text} from "./Typography";
import {useTheme} from "./theme";
import type {ApiClient} from "./api";
import {Icon,categoryIcon,walletIcon} from "./brand";
import {Btn} from "./components";
import {Words,Heading,Rule,ActionRow,IconButton,Popup,restoreFocus} from "./LedgerUI";
import {makeIndex,kindNames,txAmount,dayDisplay,walletPath,type Tx,type Books} from "./ledger";
export function TransactionDetail({api,books,tx,onBack,onEdit,onDeleted}:{api:ApiClient;books:Books;tx:Tx;onBack:()=>void;onEdit:()=>void;onDeleted:()=>void}){
  const c=useTheme(),{fontScale}=useWindowDimensions(),i=makeIndex(books),category=tx.categoryId?i.cats.get(tx.categoryId):undefined,source=i.wallets.get(tx.walletId),target=tx.toWalletId?i.wallets.get(tx.toWalletId):undefined;
  const [menu,M]=useState<"options"|"delete"|null>(null),[busy,B]=useState(false),[error,E]=useState(""),lock=useRef(false),more=useRef<View>(null);
  const closeMenu=()=>{if(!lock.current){M(null);restoreFocus(more.current);}};
  useEffect(()=>{const h=BackHandler.addEventListener("hardwareBackPress",()=>{if(lock.current)return true;if(menu){closeMenu();return true;}onBack();return true;});return()=>h.remove();});
  async function remove(){
    if(lock.current)return;lock.current=true;B(true);E("");M(null);
    try{await api.del("/transactions/"+tx.id);onDeleted();}
    catch(e){E((e as Error).message);}finally{B(false);lock.current=false;}
  }
  const row=(label:string,value:string,icon?:Parameters<typeof Icon>[0]["name"])=><View style={{paddingVertical:11,gap:5}}><Words muted size={12.5}>{label}</Words><View style={{flexDirection:"row",alignItems:"center",gap:9}}>{icon&&<Icon name={icon} size={20}/>}<Words weight="500" style={{flex:1,minWidth:0}}>{value}</Words></View></View>;
  return <View style={{flex:1,backgroundColor:c.bg}}>
    <View style={{paddingHorizontal:10,flexDirection:"row",alignItems:"center",gap:4}}><IconButton name="back" label="Quay lại giao dịch" onPress={onBack} disabled={busy}/><View style={{flex:1}}><Words header size={24} weight="600">Giao dịch</Words></View><Pressable ref={more} accessibilityRole="button" accessibilityLabel="Tùy chọn giao dịch" accessibilityState={{disabled:busy,expanded:!!menu}} disabled={busy} onPress={()=>M("options")} style={{width:48,height:48,justifyContent:"center",alignItems:"center"}}><Icon name="more" size={25}/></Pressable></View>
    <ScrollView contentContainerStyle={{paddingHorizontal:20,paddingTop:16,paddingBottom:22}}>
      <View style={{gap:8,paddingBottom:20}}><View style={{flexDirection:"row",alignItems:"center",gap:8}}><Icon name={categoryIcon(category?.name||"",tx.type,category?.icon)} size={23}/><Words muted weight="500">{kindNames[tx.type]}</Words></View>
        <Text adjustsFontSizeToFit numberOfLines={1} minimumFontScale={.58} style={{fontSize:fontScale>1.3?36:42,fontWeight:"600",fontVariant:["tabular-nums"],color:c.ink,letterSpacing:-1.5}}>{txAmount(tx)}</Text>
        <Words muted size={13}>{dayDisplay(tx.date,true)}</Words></View>
      <Rule/>{!!tx.note?.trim()&&<><Text accessibilityLabel={"Ghi chú: "+tx.note} style={{fontSize:17,fontWeight:"500",color:c.ink,paddingVertical:15}}>{tx.note}</Text><Rule/></>}
      {!!category&&<>{row("Danh mục",i.path(category.id),categoryIcon(category.name,category.type,category.icon))}<Rule/></>}
      {row(tx.type==="TRANSFER"?"Từ ví":"Ví",(source?.name||i.walletName(tx.walletId))+(source?.archived?" · Đã lưu trữ":""),walletIcon(source?.type||"OTHER",source?.icon))}<Rule/>
      {target&&<>{row("Đến ví",target.name+(target.archived?" · Đã lưu trữ":""),walletIcon(target.type,target.icon))}<Rule/></>}
      {!!error&&<Text accessibilityRole="alert" style={{color:c.danger,paddingVertical:12}}>{error}</Text>}
    </ScrollView>
    <View style={{paddingHorizontal:20,paddingVertical:10,borderTopWidth:.6,borderColor:c.border}}><Btn title={busy?"Đang xóa…":"Sửa giao dịch"} icon="edit" primary disabled={busy} onPress={onEdit}/></View>
    {!!menu&&<Popup title={menu==="delete"?"Xóa giao dịch?":"Tùy chọn giao dịch"} onClose={menu==="delete"?()=>M("options"):closeMenu}>
      {menu==="options"?<><ActionRow label="Xóa giao dịch" icon="trash" endIcon={null} danger onPress={()=>M("delete")}/><Btn title="Đóng" secondary onPress={closeMenu}/></>:<><Words muted>Khoản này sẽ bị xóa khỏi sổ; số dư và báo cáo sẽ được cập nhật.</Words><View style={{flexDirection:"row",gap:8,justifyContent:"flex-end",flexWrap:"wrap"}}><Btn title="Hủy" secondary onPress={closeMenu}/><Pressable accessibilityRole="button" accessibilityLabel="Xóa giao dịch" onPress={()=>void remove()} style={{minHeight:48,paddingHorizontal:16,justifyContent:"center",backgroundColor:c.danger,borderRadius:10}}><Text style={{color:c.bg,fontWeight:"700",fontSize:15}}>Xóa giao dịch</Text></Pressable></View></>}
    </Popup>}
  </View>;
}
