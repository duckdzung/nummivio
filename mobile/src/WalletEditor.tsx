import React,{useRef,useState} from "react";
import type {ApiClient} from "./api";
import {Sheet,Words,ActionRow} from "./LedgerUI";
import {Field,Btn} from "./components";
import {walletIcon} from "./brand";
import {walletKinds,type Wallet} from "./ledger";
export function WalletEditor({api,wallet,onClose,onSaved}:{api:ApiClient;wallet?:Wallet;onClose:()=>void;onSaved:(w:Wallet)=>void}){
  const [name,N]=useState(wallet?.name||""),[kind,K]=useState(wallet?.type||"CASH"),[opening,A]=useState("0"),[error,E]=useState(""),[busy,B]=useState(false),lock=useRef(false);
  const [pick,P]=useState(false);
  async function save(){
    if(lock.current)return;lock.current=true;B(true);E("");
    try{
      if(!name.trim())throw Error("Nhập tên ví.");
      const n=Number(opening);
      if(!wallet&&(!/^-?\d+$/.test(opening)||!Number.isSafeInteger(n)||Math.abs(n)>9e15))throw Error("Số dư ban đầu phải là số nguyên VND hợp lệ.");
      const body={name:name.trim(),type:kind,icon:walletIcon(kind)};
      const w=wallet?await api.patch<Wallet>("/wallets/"+wallet.id,body):await api.post<Wallet>("/wallets",{...body,openingBalance:n});
      onSaved(w);
    }catch(e){E((e as Error).message);}finally{lock.current=false;B(false);}
  }
  return <Sheet title={wallet?"Sửa ví":"Tạo ví"} onClose={()=>{if(!lock.current)onClose();}} footer={<Btn primary title={busy?"Đang lưu…":"Lưu ví"} disabled={busy} onPress={()=>void save()}/>}>
    <Field label="Tên ví" value={name} onChangeText={N} maxLength={100} placeholder="Ví dụ: Tiền mặt"/>
    <ActionRow label={walletKinds[kind]} caption="Loại ví" icon={walletIcon(kind)} endIcon={pick?"chevron-up":"chevron-down"} onPress={()=>P(!pick)}/>
    {pick&&Object.entries(walletKinds).map(([k,l])=><ActionRow key={k} label={l} icon={walletIcon(k)} selected={kind===k} endIcon={kind===k?"check":null} onPress={()=>{K(k);P(false);}}/>)}
    {!wallet&&<Field label="Số dư ban đầu (₫)" value={opening} onChangeText={A} keyboardType="numbers-and-punctuation" selectTextOnFocus/>}
    {!!error&&<Words danger>{error}</Words>}
  </Sheet>;
}
