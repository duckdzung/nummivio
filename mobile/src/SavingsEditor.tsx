import React,{useRef,useState} from "react";
import {View,useWindowDimensions} from "react-native";
import type {ApiClient} from "./api";
import {Btn,Field} from "./components";
import {BottomSheet,Confirm,Segment,Words} from "./LedgerUI";
import {CalendarField} from "./Calendar";
import {MoneyField,MAX_VND} from "./MoneyInput";
import {SelectField} from "./Selection";
import {SavingsEstimate} from "./SavingsBook";
import {addMonths,isoLocal,money,projectedInterest,savingsTerms,shortDate,spendable,type Wallet} from "./ledger";
import {font,space} from "./theme";
import {randomUUID} from "./uuid";
import {errorMessage} from "./errors";

type Mode="open"|"settle"|"renew";
type Props={api:ApiClient;wallets:Wallet[];mode:Mode;book?:Wallet;onClose:()=>void;onSaved:(w:Wallet,message:string)=>void};

export function SavingsEditor({api,wallets,mode,book,onClose,onSaved}:Props){
  const opening=mode==="open",renewing=mode==="renew",today=isoLocal();
  const {width,fontScale}=useWindowDimensions(),wide=width/fontScale>=320;
  const sources=wallets.filter(spendable),initialWallet=sources.length===1?sources[0].id:"";
  const [walletId,setWallet]=useState(initialWallet),wallet=sources.find(w=>w.id===walletId);
  const [funding,setFunding]=useState("source"),existing=opening&&funding==="existing";
  const [payout,setPayout]=useState("wallet"),capitalize=renewing&&payout==="compound";
  const [bank,setBank]=useState(""),[name,setName]=useState(""),[amount,setAmount]=useState("");
  const initialRate=book?.rateBps!=null?String(book.rateBps/100).replace(".",","):"";
  const [rate,setRate]=useState(initialRate),[months,setMonths]=useState(String(book?.termMonths??12));
  const [date,setDate]=useState(renewing?book!.maturityDate!:today);
  const early=!!book?.maturityDate&&date<book.maturityDate;
  const estimate=book&&!early?projectedInterest(book):null;
  const suggested=estimate!=null&&estimate<=MAX_VND?String(estimate):"";
  const [interest,setInterest]=useState<string|null>(null),actual=interest??suggested;
  const [requestId]=useState(randomUUID),lock=useRef(false),[busy,setBusy]=useState(false);
  const [error,setError]=useState(""),[discard,setDiscard]=useState(false);
  React.useEffect(()=>setError(""),[walletId,funding,payout,bank,amount,rate,months,date,interest]);
  const principal=opening?Number(amount):book!.principal!,actualInterest=Number(actual);
  const nextPrincipal=principal+(capitalize?actualInterest:0);
  const termMonths=Number(months),rateBps=/^\d{1,2}([,.]\d{1,2})?$/.test(rate)?Math.round(Number(rate.replace(",","."))*100):null;
  const validRate=rateBps!=null&&rateBps<=2000;
  const needWallet=!existing&&!capitalize,short=opening&&!existing&&wallet&&principal>wallet.balance;
  const title=opening?"Sổ tiết kiệm":renewing?"Tái tục":early?"Tất toán trước hạn":"Tất toán";
  const action=opening?existing?"Thêm sổ":"Mở sổ":renewing?"Xác nhận tái tục":"Xác nhận tất toán";
  function dismiss(){
    if(lock.current)return;
    if(bank||name||amount||interest!==null||walletId!==initialWallet||rate!==initialRate||
       termMonths!==(book?.termMonths??12)||capitalize||(!renewing&&date!==today))setDiscard(true);
    else onClose();
  }
  async function save(){
    if(lock.current)return;
    if(needWallet&&!wallet)return setError(opening?"Chọn ví nguồn.":"Chọn ví nhận tiền.");
    if(opening&&!principal)return setError("Nhập số tiền gửi lớn hơn 0 ₫.");
    if(opening&&!bank.trim())return setError("Nhập tên ngân hàng.");
    if(!opening&&!actual)return setError("Không có lãi thì nhập 0.");
    if(nextPrincipal>MAX_VND||actualInterest>MAX_VND)return setError("Số tiền vượt giới hạn.");
    if(mode!=="settle"&&!validRate)return setError("Nhập lãi suất từ 0 đến 20%/năm, tối đa hai chữ số thập phân.");
    lock.current=true;setBusy(true);setError("");
    try{
      const terms={rateBps,termMonths,clientRequestId:requestId};
      const result=opening
        ?await api.post<Wallet>("/savings",{...terms,bankName:bank.trim(),name:name.trim()||bank.trim(),startDate:date,principal,existing,sourceWalletId:existing?undefined:walletId})
        :await api.post<Wallet>(`/savings/${book!.id}/close`,{
          ...(renewing?terms:{clientRequestId:requestId}),date,actualInterest,destinationWalletId:capitalize?undefined:walletId,
          action:renewing?capitalize?"RENEW_ALL":"RENEW_PRINCIPAL":"SETTLE"});
      onSaved(result,opening?existing?"Đã thêm sổ có sẵn.":"Đã mở sổ tiết kiệm.":renewing?"Đã tái tục sổ.":"Đã tất toán sổ.");
    }catch(e){setError(errorMessage(e));}finally{lock.current=false;setBusy(false);}
  }
  return <BottomSheet title={title} onClose={dismiss} footer={<View style={{gap:space.sm}}>
    {!!error&&<Words danger>{error}</Words>}
    <Btn primary title={busy?"Đang lưu…":action} disabled={busy||!!short||needWallet&&!sources.length} onPress={()=>void save()}/>
  </View>}>
    {opening?<Segment options={[["source","Từ ví"],["existing","Sổ có sẵn"]]} value={funding} onChange={setFunding}/>:<>
      <Words weight="600">{book!.name+" · "+money(principal)}</Words>
      {renewing?<Words muted size={font.small}>{"Kỳ mới từ "+shortDate(date,true)}</Words>
        :<CalendarField label="Ngày tất toán" labelMode="inline" value={date} min={book!.startDate!} max={today} onChange={v=>{setDate(v);setInterest(null);}}/>}
      <MoneyField label="Lãi thực nhận" labelMode="inline" placeholder="Chưa nhập" value={actual} onChange={setInterest} disabled={busy}/>
      {renewing&&<Segment options={[["wallet","Lãi về ví"],["compound","Nhập lãi vào gốc"]]} value={payout} onChange={setPayout}/>}
    </>}
    {existing&&<Words muted size={font.small}>Chỉ thêm tiền chưa tính vào tài sản.</Words>}
    {needWallet&&(sources.length?<SelectField label={opening?"Ví nguồn":"Ví nhận"} labelMode="inline" value={walletId} onChange={setWallet} disabled={busy}
      choices={sources.map(w=>({id:w.id,title:w.name,meta:money(w.balance)}))}/>
      :<Words danger>{opening?"Tạo ví và ghi số dư trước khi mở sổ mới.":"Tạo hoặc khôi phục ví để nhận tiền."}</Words>)}
    {opening&&<>
      <MoneyField label="Số tiền gửi" labelMode="inline" value={amount} onChange={setAmount} disabled={busy}/>
      {!existing&&wallet&&<Words muted={!short} danger={!!short} size={font.small}>{short?"Ví chỉ còn "+money(wallet.balance):amount?"Còn lại "+money(wallet.balance-principal):"Số dư "+money(wallet.balance)}</Words>}
      <View style={{flexDirection:wide?"row":"column",gap:space.md}}>
        <View style={{flex:wide?1:undefined,minWidth:0}}><Field label="Ngân hàng" value={bank} onChangeText={setBank} maxLength={100} placeholder="Vietcombank" editable={!busy}/></View>
        <View style={{flex:wide?1:undefined,minWidth:0}}><Field label="Tên sổ" value={name} onChangeText={setName} maxLength={100} placeholder="Tùy chọn" editable={!busy}/></View>
      </View>
    </>}
    {!!actual&&mode==="settle"&&<Words weight="600">{"Nhận về "+money(principal+actualInterest)}</Words>}
    {!!actual&&capitalize&&<Words weight="600">{"Gốc mới "+money(nextPrincipal)}</Words>}
    {mode!=="settle"&&<>
      <View style={{flexDirection:wide?"row":"column",gap:space.md,alignItems:wide?"flex-end":"stretch"}}>
        <View style={{flex:wide?1:undefined,minWidth:0}}><Field label="Lãi suất (%/năm)" value={rate} onChangeText={setRate} keyboardType="decimal-pad" maxLength={6} placeholder="4,7" editable={!busy}/></View>
        <View style={{flex:wide?1:undefined,minWidth:0,gap:space.sm}}>
          <Words size={font.small} muted weight="600">Kỳ hạn</Words>
          <SelectField label="Kỳ hạn" mode="menu" choices={savingsTerms.map(m=>({id:String(m),title:m+" tháng"}))} displayValue={months+" tháng"} value={months} onChange={setMonths} disabled={busy}/>
        </View>
      </View>
      {opening&&<CalendarField label="Ngày gửi" labelMode="inline" value={date} onChange={setDate} max={today}/>}
      <SavingsEstimate preview deposit={{principal:nextPrincipal,rateBps:validRate?rateBps:null,termMonths,maturityDate:addMonths(date,termMonths)}}/>
    </>}
    {discard&&<Confirm title="Bỏ thay đổi?" detail="Thông tin sổ chưa được lưu." confirm="Bỏ thay đổi" cancelLabel="Tiếp tục sửa" danger cancel={()=>setDiscard(false)} action={onClose}/>}
  </BottomSheet>;
}
