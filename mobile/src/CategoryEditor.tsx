import React,{useRef,useState} from "react";
import {Keyboard,View,useWindowDimensions} from "react-native";
import {Pressable} from "./Pressable";
import type {ApiClient} from "./api";
import {errorMessage} from "./errors";
import {Field,Btn} from "./components";
import {Icon,categoryIcon,type IconName} from "./brand";
import {IconPicker} from "./WalletEditor";
import {BottomSheet,Words,Confirm,ActionRow,restoreFocus} from "./LedgerUI";
import {SelectField,type SelectOption} from "./Selection";
import {normalizeSearch,type Category} from "./ledger";
import {useTheme,font,space,radius} from "./theme";

const glyphs:SelectOption[]=[
 ["food","Ăn uống"],["coffee","Cà phê"],["beer","Nhậu"],["transport","Di chuyển"],["motorbike","Xe máy"],["car","Ô tô"],["repair","Sửa chữa"],["shopping","Mua sắm"],["beauty","Làm đẹp"],["market","Đi chợ"],["utilities","Hóa đơn"],["wifi","Internet"],["entertainment","Giải trí"],["game","Game"],["music","Nhạc"],["health","Sức khỏe"],["salary","Lương"],["loan","Vay nợ"],["gold","Vàng"],["work","Công việc"],["housing","Nhà ở"],["gift","Quà tặng"],["education","Học tập"],["fitness","Thể thao"],["pet","Thú cưng"],["baby","Em bé"],["wedding","Đám cưới"],["charity","Từ thiện"],["travel","Du lịch"],["phone","Điện thoại"],["other","Khác"]
 ].map(([id,title])=>({id,title}));
export function CategoryEditor({api,cats,kind,old,initialParent,initialName="",onClose,onSaved}:{api:ApiClient;cats:Category[];kind:string;old?:Category;initialParent?:string;initialName?:string;onClose:()=>void;onSaved:(cat:Category,message:string)=>void}){
 const c=useTheme(),{width,fontScale}=useWindowDimensions(),wide=width/fontScale>=300;
 const [name,N]=useState(old?.name||initialName),[parent,P]=useState(old?.parentId||initialParent||""),[picked,G]=useState<IconName|undefined>(old?.icon as IconName|undefined),[icons,I]=useState(false),[confirm,C]=useState<"discard"|"archive"|null>(null),[busy,B]=useState(false),[error,E]=useState(""),lock=useRef(false),iconRef=useRef<View>(null);
 const closeIcons=()=>{I(false);setTimeout(()=>restoreFocus(iconRef.current),180)};
 const hasKids=(id:string)=>cats.some(x=>x.parentId===id);
 const isGroup=!!old&&hasKids(old.id),fixedChild=!!initialParent&&!old;
 const parentCat=cats.find(x=>x.id===parent);
 const inferred=categoryIcon(name,kind,picked),glyph=picked?inferred:parentCat&&(inferred==="expense"||inferred==="income")?categoryIcon(parentCat.name,kind,parentCat.icon):inferred;
 const choices:SelectOption[]=[...(fixedChild?[]:[{id:"",title:"Danh mục chính",icon:"category" as IconName}]),...cats.filter(x=>x.id!==old?.id&&!x.parentId&&x.type===kind&&(!x.archived||x.id===old?.parentId)).sort((a,b)=>a.name.localeCompare(b.name,"vi")).map(x=>({id:x.id,title:x.name,icon:categoryIcon(x.name,kind,x.icon)}))];
 const archivedBlocked=!!old&&!old.archived&&cats.some(x=>x.parentId===old.id&&!x.archived);
 const restoreBlocked=!!old?.archived&&!!old.parentId&&!!cats.find(x=>x.id===old.parentId)?.archived;
 const dirty=name!==(old?.name||initialName)||parent!==(old?.parentId||initialParent||"")||picked!==(old?.icon as IconName|undefined);
 const duplicate=!!name.trim()&&cats.some(x=>x.id!==old?.id&&x.type===kind&&(x.parentId||"")===(isGroup?"":parent)&&normalizeSearch(x.name)===normalizeSearch(name.trim()));
 const missing=duplicate?"Đã có danh mục cùng tên.":!name.trim()?"":fixedChild&&!choices.some(x=>x.id===parent)?"Chọn nhóm đang sử dụng.":"";
 const close=()=>{if(lock.current)return;Keyboard.dismiss();if(dirty)C("discard");else onClose()};
 async function save(archive=false){
  if(lock.current)return;lock.current=true;B(true);E("");Keyboard.dismiss();
  try{let cat:Category;
   if(archive&&old)cat=await api.patch<Category>("/categories/"+old.id,{archived:!old.archived});
   else{
    if(!name.trim()||missing)throw Error(missing||"Nhập tên danh mục.");
    const data={name:name.trim(),type:kind,icon:glyph,parentId:isGroup?null:parent||null};
    cat=old?await api.patch<Category>("/categories/"+old.id,data):await api.post<Category>("/categories",data);
   }
   onSaved(cat,archive?(old?.archived?"Đã khôi phục danh mục.":"Đã lưu trữ danh mục."):(old?"Đã cập nhật danh mục.":"Đã thêm danh mục."));
  }catch(e){E(errorMessage(e))}finally{lock.current=false;B(false);C(null)}
 }
 const title=old?"Sửa danh mục":fixedChild||parent?"Thêm danh mục con":kind==="INCOME"?"Thêm danh mục thu":"Thêm danh mục chi";
 return <BottomSheet title={title} onClose={close} footer={<>
   {!!(error||missing)&&<Words danger size={font.small}>{error||missing}</Words>}
   <Btn title={busy?"Đang lưu…":"Lưu danh mục"} primary disabled={busy||!name.trim()||!!missing} onPress={()=>void save()}/>
 </>}>
   {!isGroup&&<SelectField label="Nhóm" mode="sheet" choices={choices} value={parent} onChange={v=>{P(v);E("")}} disabled={busy}/>}
   <View style={{flexDirection:wide?"row":"column",alignItems:wide?"flex-end":"stretch",gap:space.sm}}>
     <View style={{flex:wide?1:undefined,minWidth:0}}><Field label="Tên danh mục" placeholder={parentCat&&categoryIcon(parentCat.name,kind,parentCat.icon)==="transport"?"Ví dụ: Bảo dưỡng":undefined} value={name} maxLength={100} editable={!busy} onChangeText={v=>{N(v);E("")}}/></View>
     <Pressable ref={iconRef} accessibilityRole="button" accessibilityLabel="Chọn biểu tượng" disabled={busy} onPress={()=>{Keyboard.dismiss();I(true)}} style={{width:wide?62:undefined,minHeight:48,alignItems:"center",justifyContent:"center",backgroundColor:c.surface,borderColor:c.controlBorder,borderWidth:1,borderRadius:radius.control,paddingHorizontal:12}}><Icon name={glyph} size={24}/></Pressable>
   </View>
   {!!parent&&!hasKids(parent)&&!old?.parentId&&<Words muted size={font.small}>Nhóm sẽ dùng danh mục con cho giao dịch mới. Lịch sử cũ được giữ.</Words>}
   {old&&<>{archivedBlocked&&<Words muted size={font.small}>Lưu trữ hoặc chuyển mục con trước.</Words>}{restoreBlocked&&<Words muted size={font.small}>Khôi phục nhóm trước.</Words>}<ActionRow label={old.archived?"Khôi phục danh mục":"Lưu trữ danh mục"} icon={old.archived?"restore":"archive"} disabled={busy||archivedBlocked||restoreBlocked} endIcon={null} onPress={()=>old.archived?void save(true):C("archive")}/></>}
   {icons&&<BottomSheet title="Chọn biểu tượng" onClose={closeIcons}><IconPicker choices={glyphs.map(x=>({id:x.id as IconName,label:x.title}))} value={glyph} onChange={v=>{G(v);closeIcons()}} disabled={busy}/></BottomSheet>}
   {confirm==="discard"&&<Confirm title="Bỏ thay đổi?" detail="Thông tin chưa được lưu." confirm="Bỏ thay đổi" cancelLabel="Tiếp tục sửa" danger cancel={()=>C(null)} action={onClose}/>}
   {confirm==="archive"&&old&&<Confirm title={"Lưu trữ "+old.name+"?"} detail="Danh mục sẽ ẩn khi ghi khoản mới. Giao dịch và báo cáo cũ vẫn được giữ." confirm="Lưu trữ" cancel={()=>C(null)} action={()=>void save(true)}/>}
 </BottomSheet>
}
