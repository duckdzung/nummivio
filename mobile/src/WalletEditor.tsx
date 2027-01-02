import {errorMessage} from "./errors";
import {SelectField} from "./Selection";
import React,{useRef,useState} from "react";
import {View,useWindowDimensions} from "react-native";
import {Pressable} from "./Pressable";
import {AppText as Text} from "./Typography";
import type {ApiClient} from "./api";
import {Sheet,BottomSheet,Words,ActionRow,Confirm} from "./LedgerUI";
import {MoneyField} from "./MoneyInput";
import {Field,Btn} from "./components";
import {Icon,walletIcon,type IconName} from "./brand";
import {useTheme,font,space,radius} from "./theme";
import {walletKinds,savingsTerms,addMonths,isoLocal,validDate,type Wallet} from "./ledger";
import {SavingsEstimate} from "./SavingsBook";
import {CalendarField} from "./Calendar";

type IconOption={id:IconName;label:string};
const walletIcons:IconOption[]=[
  {id:"cash",label:"Tiền mặt"},{id:"bank",label:"Ngân hàng"},{id:"ewallet",label:"Ví điện tử"},{id:"savings",label:"Tiết kiệm"},
  {id:"wallet",label:"Ví"},{id:"card",label:"Thẻ"},{id:"investment",label:"Đầu tư"},{id:"work",label:"Công việc"},
  {id:"family",label:"Gia đình"},{id:"housing",label:"Nhà ở"},{id:"travel",label:"Du lịch"},{id:"transport",label:"Xe"},
  {id:"shopping",label:"Mua sắm"},{id:"gift",label:"Quà tặng"},{id:"phone",label:"Điện thoại"},{id:"education",label:"Học tập"},
];
export function IconPicker({choices,value,onChange,disabled=false}:{choices:IconOption[];value:IconName;onChange:(icon:IconName)=>void;disabled?:boolean}){
  const c=useTheme(),{width,fontScale}=useWindowDimensions(),cols=fontScale>1.3||width<340?3:4;
  return <View style={{gap:space.sm}}>{Array.from({length:Math.ceil(choices.length/cols)},(_,row)=><View key={row} style={{flexDirection:"row",gap:space.sm}}>
    {Array.from({length:cols},(_,i)=>{const item=choices[row*cols+i];if(!item)return <View key={i} style={{flex:1}}/>;const selected=item.id===value;return <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={"Biểu tượng "+item.label} accessibilityState={{selected,disabled}} disabled={disabled} onPress={()=>onChange(item.id)} style={({pressed})=>({flex:1,minHeight:58,borderRadius:radius.control,borderWidth:1,borderColor:selected?c.ink:c.controlBorder,backgroundColor:selected?c.highlight:c.surface,opacity:pressed?.7:1,alignItems:"center",justifyContent:"center",gap:space.xs,paddingVertical:8,paddingHorizontal:4})}>
      <Icon name={item.id} size={26}/>
    </Pressable>;})}
  </View>)}</View>;
}
export function WalletEditor({api,wallet,intro,onClose,onSaved}:{api:ApiClient;wallet?:Wallet;intro?:string;onClose:()=>void;onSaved:(w:Wallet)=>void}){
  const {width,fontScale}=useWindowDimensions(),c=useTheme(),wide=width/fontScale>=300;
  const [name,N]=useState(wallet?.name||""),[kind,K]=useState(wallet?.type||"CASH"),[opening,A]=useState("0"),[error,E]=useState(""),[busy,B]=useState(false),lock=useRef(false);
  const initialRate=wallet?.rateBps!=null?String(wallet.rateBps/100).replace(".",","):"";
  const [bank,NB]=useState(wallet?.bankName||""),[rate,R]=useState(initialRate),[term,T]=useState(String(wallet?.termMonths??12)),[start,S]=useState(wallet?.startDate||"");
  const [icons,I]=useState(false),[chosen,C]=useState<string|undefined>(wallet?.icon),[discard,D]=useState(false);
  const selected=walletIcon(kind,chosen),selectedLabel=walletIcons.find(i=>i.id===selected)?.label||"Đã chọn";
  const saving=kind==="SAVINGS";
  const bps=rate===""?null:Math.round(Number(rate.replace(",","."))*100);
  const invalidRate=bps!=null&&(!Number.isFinite(bps)||bps<0||bps>2000);
  const months=Number(term),day=start||isoLocal(),maturityDate=saving?addMonths(day,months):undefined;
  const dirty=name!==(wallet?.name||"")||kind!==(wallet?.type||"CASH")||selected!==walletIcon(wallet?.type||"CASH",wallet?.icon)||(!wallet&&opening!=="0")
    ||saving&&(bank!==(wallet?.bankName||"")||rate!==initialRate||term!==String(wallet?.termMonths??12)||start!==(wallet?.startDate||""));
  function close(){if(lock.current)return;if(dirty)D(true);else onClose();}
  async function save(){
    if(lock.current)return;lock.current=true;B(true);E("");
    try{
      if(!name.trim())throw Error("Nhập tên ví.");
      const n=Number(opening);
      if(!wallet&&(!/^\d+$/.test(opening)||!Number.isSafeInteger(n)||Math.abs(n)>9e15))throw Error("Số dư ban đầu phải là số nguyên VND hợp lệ.");
      const body:Record<string,unknown>={name:name.trim(),type:kind,icon:selected};
      if(saving){
        if(invalidRate)throw Error("Lãi suất phải từ 0 đến 20%/năm.");
        if(!savingsTerms.includes(months))throw Error("Chọn kỳ hạn sổ tiết kiệm.");
        if(!validDate(day))throw Error("Ngày gửi không hợp lệ.");
        body.bankName=bank.trim()||null;
        if(bps!=null)body.rateBps=bps;
        body.termMonths=months;body.startDate=day;body.maturityDate=maturityDate;
      }
      const w=wallet?await api.patch<Wallet>("/wallets/"+wallet.id,body):await api.post<Wallet>("/wallets",{...body,openingBalance:n});
      onSaved(w);
    }catch(e){E(errorMessage(e));}finally{lock.current=false;B(false);}
  }
  const title=(wallet?"Sửa ":"Tạo ")+(saving?"sổ tiết kiệm":"ví");
  return <BottomSheet title={title} onClose={close} footer={<Btn primary title={busy?"Đang lưu…":saving?"Lưu sổ":"Lưu ví"} disabled={busy||!name.trim()} onPress={()=>void save()}/>}>
    {!!intro&&<Words muted size={font.small}>{intro}</Words>}
    <Field label={saving?"Tên sổ":"Tên ví"} value={name} onChangeText={N} maxLength={100} placeholder={saving?"Ví dụ: Quỹ mua nhà":"Ví dụ: Tiền mặt"} editable={!busy}/>
    <View style={{flexDirection:wide?"row":"column",gap:space.sm,alignItems:"stretch"}}>
      <View style={{flex:wide?1:undefined,minWidth:0}}><SelectField label="Loại ví" mode="menu" choices={Object.entries(walletKinds).map(([id,title])=>({id,title,icon:saving?undefined:walletIcon(id)}))} value={kind} onChange={v=>{K(v);if(v==="SAVINGS"&&!start)S(isoLocal())}} disabled={busy}/></View>
      <Pressable accessibilityRole="button" accessibilityLabel={"Biểu tượng, "+selectedLabel} onPress={()=>I(true)} disabled={busy} style={{width:wide?62:undefined,minHeight:48,paddingHorizontal:12,borderRadius:radius.control,borderWidth:1,borderColor:c.controlBorder,backgroundColor:c.surface,alignItems:"center",justifyContent:"center"}}><Icon name={selected} size={24}/></Pressable>
    </View>
    {saving&&<Field label="Ngân hàng" value={bank} onChangeText={NB} maxLength={100} placeholder="Ví dụ: Vietcombank" editable={!busy}/>}
    {!wallet&&<MoneyField label="Số dư ban đầu" value={opening} onChange={v=>A(v||"0")} disabled={busy}/>}
    {saving&&<>
      <View style={{flexDirection:wide?"row":"column",gap:space.md,alignItems:wide?"flex-end":"stretch"}}>
        <View style={{flex:wide?1:undefined,minWidth:0}}><Field label="Lãi suất (%/năm)" value={rate} onChangeText={R} keyboardType="decimal-pad" maxLength={6} placeholder="4,7" editable={!busy}/></View>
        <View style={{flex:wide?1:undefined,minWidth:0,gap:space.sm}}>
          <Words size={font.small} muted weight="600">Kỳ hạn</Words>
          <SelectField label="Kỳ hạn" mode="menu" choices={savingsTerms.map(m=>({id:String(m),title:m+" tháng"}))} value={term} onChange={T} disabled={busy}/>
        </View>
      </View>
      <CalendarField label="Ngày gửi" labelMode="inline" value={day} onChange={S}/>
      <SavingsEstimate preview deposit={{balance:wallet?.balance??Number(opening),rateBps:invalidRate?null:bps,termMonths:months,maturityDate}}/>
    </>}
    {icons&&<BottomSheet title="Chọn biểu tượng" onClose={()=>I(false)}><IconPicker choices={walletIcons} value={selected} onChange={g=>{C(g);I(false)}} disabled={busy}/><Btn title="Dùng biểu tượng mặc định" secondary disabled={busy} onPress={()=>{C(undefined);I(false)}}/></BottomSheet>}
    {!!error&&<Text accessibilityRole="alert" style={{color:c.danger,fontSize:font.label}}>{error}</Text>}
    {discard&&<Confirm title="Bỏ thay đổi?" detail="Thông tin ví chưa được lưu." confirm="Bỏ thay đổi" cancelLabel="Tiếp tục sửa" danger cancel={()=>D(false)} action={onClose}/>}
  </BottomSheet>;
}
