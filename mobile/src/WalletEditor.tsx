import React,{useRef,useState} from "react";
import {Pressable,View,useWindowDimensions} from "react-native";
import {AppText as Text} from "./Typography";
import type {ApiClient} from "./api";
import {Sheet,Words,ActionRow,Confirm} from "./LedgerUI";
import {MoneyField} from "./MoneyInput";
import {Field,Btn} from "./components";
import {Icon,walletIcon,type IconName} from "./brand";
import {useTheme} from "./theme";
import {walletKinds,type Wallet} from "./ledger";

type IconOption={id:IconName;label:string};
const walletIcons:IconOption[]=[
  {id:"cash",label:"Tiền mặt"},{id:"bank",label:"Ngân hàng"},{id:"ewallet",label:"Ví điện tử"},{id:"savings",label:"Tiết kiệm"},
  {id:"wallet",label:"Ví"},{id:"card",label:"Thẻ"},{id:"investment",label:"Đầu tư"},{id:"work",label:"Công việc"},
  {id:"family",label:"Gia đình"},{id:"housing",label:"Nhà ở"},{id:"travel",label:"Du lịch"},{id:"transport",label:"Xe"},
  {id:"shopping",label:"Mua sắm"},{id:"gift",label:"Quà tặng"},{id:"phone",label:"Điện thoại"},{id:"education",label:"Học tập"},
];
export function IconPicker({choices,value,onChange,disabled=false}:{choices:IconOption[];value:IconName;onChange:(icon:IconName)=>void;disabled?:boolean}){
  const c=useTheme(),{width,fontScale}=useWindowDimensions(),cols=fontScale>1.3||width<340?3:4;
  return <View style={{gap:6}}>{Array.from({length:Math.ceil(choices.length/cols)},(_,row)=><View key={row} style={{flexDirection:"row",gap:6}}>
    {Array.from({length:cols},(_,i)=>{const item=choices[row*cols+i];if(!item)return <View key={i} style={{flex:1}}/>;const selected=item.id===value;return <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={"Biểu tượng "+item.label} accessibilityState={{selected,disabled}} disabled={disabled} onPress={()=>onChange(item.id)} style={({pressed})=>({flex:1,minHeight:58,borderRadius:10,borderWidth:selected?1:0,borderColor:c.ink,backgroundColor:selected?c.highlight:c.surface,opacity:pressed?.7:1,alignItems:"center",justifyContent:"center",gap:5,paddingVertical:8,paddingHorizontal:4})}>
      <Icon name={item.id} size={26}/>{selected&&<View style={{position:"absolute",top:4,right:3}}><Icon name="check" size={13}/></View>}
    </Pressable>;})}
  </View>)}</View>;
}
export function WalletEditor({api,wallet,onClose,onSaved}:{api:ApiClient;wallet?:Wallet;onClose:()=>void;onSaved:(w:Wallet)=>void}){
  const [name,N]=useState(wallet?.name||""),[kind,K]=useState(wallet?.type||"CASH"),[opening,A]=useState("0"),[error,E]=useState(""),[busy,B]=useState(false),lock=useRef(false);
  const [pick,P]=useState(false),[icons,I]=useState(false),[chosen,C]=useState<string|undefined>(wallet?.icon),[discard,D]=useState(false);
  const selected=walletIcon(kind,chosen),selectedLabel=walletIcons.find(i=>i.id===selected)?.label||"Đã chọn";
  const dirty=name!==(wallet?.name||"")||kind!==(wallet?.type||"CASH")||selected!==walletIcon(wallet?.type||"CASH",wallet?.icon)||(!wallet&&opening!=="0");
  function close(){if(lock.current)return;if(dirty)D(true);else onClose();}
  async function save(){
    if(lock.current)return;lock.current=true;B(true);E("");
    try{
      if(!name.trim())throw Error("Nhập tên ví.");
      const n=Number(opening);
      if(!wallet&&(!/^-?\d+$/.test(opening)||!Number.isSafeInteger(n)||Math.abs(n)>9e15))throw Error("Số dư ban đầu phải là số nguyên VND hợp lệ.");
      const body={name:name.trim(),type:kind,icon:selected};
      const w=wallet?await api.patch<Wallet>("/wallets/"+wallet.id,body):await api.post<Wallet>("/wallets",{...body,openingBalance:n});
      onSaved(w);
    }catch(e){E((e as Error).message);}finally{lock.current=false;B(false);}
  }
  return <Sheet title={wallet?"Sửa ví":"Tạo ví"} onClose={close} footer={<>{!busy&&!name.trim()&&<Words muted size={13} style={{textAlign:"center",paddingBottom:5}}>Nhập tên ví.</Words>}<Btn primary title={busy?"Đang lưu…":"Lưu ví"} disabled={busy||!name.trim()} onPress={()=>void save()}/></>}>
    <Field label="Tên ví" value={name} onChangeText={N} maxLength={100} placeholder="Ví dụ: Tiền mặt" editable={!busy}/>
    <ActionRow label={walletKinds[kind]} caption="Loại ví" icon={walletIcon(kind)} endIcon={pick?"chevron-up":"chevron-down"} disabled={busy} onPress={()=>{P(!pick);I(false);}}/>
    {pick&&Object.entries(walletKinds).map(([k,l])=><ActionRow key={k} label={l} icon={walletIcon(k)} selected={kind===k} endIcon={kind===k?"check":null} disabled={busy} onPress={()=>{K(k);P(false);}}/>)}
    <ActionRow label="Biểu tượng" caption={selectedLabel} icon={selected} endIcon={icons?"chevron-up":"chevron-down"} disabled={busy} onPress={()=>{I(!icons);P(false);}}/>
    {icons&&<><IconPicker choices={walletIcons} value={selected} onChange={C} disabled={busy}/><Btn title="Dùng biểu tượng mặc định" secondary disabled={busy} onPress={()=>{C(undefined);I(false);}}/><Btn title="Xong" disabled={busy} onPress={()=>I(false)}/></>}
    {!wallet&&<MoneyField label="Số dư ban đầu (₫)" value={opening} onChange={A} disabled={busy} allowNegative/>}
    {!!error&&<Words danger>{error}</Words>}
    {discard&&<Confirm title="Bỏ thay đổi?" detail="Thông tin ví chưa được lưu. Bạn có thể quay lại để sửa tiếp." confirm="Bỏ thay đổi" cancelLabel="Tiếp tục sửa" danger cancel={()=>D(false)} action={onClose}/>}
  </Sheet>;
}
