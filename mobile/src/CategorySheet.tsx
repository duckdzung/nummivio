import React,{useRef,useState} from "react";
import {ScrollView,Keyboard} from "react-native";
import type {ApiClient} from "./api";
import {Btn} from "./components";
import {CategoryEditor} from "./CategoryEditor";
import {CategoryList} from "./CategoryList";
import {BottomSheet,SearchBox} from "./LedgerUI";
import {categoryIndex,type Category} from "./ledger";

type Props={
  api:ApiClient;cats:Category[];kind:string;chosen:string;initialCreateParent?:string;
  onSelect:(id:string)=>void;onClose:()=>void;onCreated:(c:Category)=>void;
};

export function CategorySheet({api,cats,kind,chosen,onSelect,onClose,onCreated,initialCreateParent}:Props){
  const [open,expand]=useState(()=>{
    const index=categoryIndex(cats);
    return index.cats.get(chosen)?.parentId||(index.parents.has(chosen)?chosen:"");
  });
  const [search,setSearch]=useState(""),scroll=useRef<ScrollView>(null);
  const [create,setCreate]=useState<{parentId?:string}|null>(initialCreateParent?{parentId:initialCreateParent}:null);
  const choose=(id:string)=>{Keyboard.dismiss();onSelect(id);onClose()};
  const add=(parentId?:string)=>{Keyboard.dismiss();setCreate({parentId})};
  if(create)return <CategoryEditor api={api} cats={cats} kind={kind} initialParent={create.parentId}
    initialName={create.parentId?"":search.trim()} onClose={()=>initialCreateParent?onClose():setCreate(null)}
    onSaved={next=>{onCreated(next);choose(next.id)}}/>;
  return <BottomSheet title={kind==="INCOME"?"Chọn danh mục thu":"Chọn danh mục chi"} onClose={onClose} large scroll={false}
    footer={<Btn title="Tạo danh mục" icon="plus" onPress={()=>add()}/>}>
    <SearchBox value={search} onChange={v=>{setSearch(v);scroll.current?.scrollTo({y:0,animated:false})}} placeholder="Tìm danh mục"/>
    <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
      <CategoryList mode="pick" cats={cats} kind={kind} query={search} chosen={chosen} choose={choose}
        open={open} expand={expand} addChild={add}/>
    </ScrollView>
  </BottomSheet>;
}
