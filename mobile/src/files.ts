import {Share} from "react-native";
import * as DocumentPicker from "expo-document-picker";
import * as Files from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";

export async function fileText(types:string[],limit:number){
  const res=await DocumentPicker.getDocumentAsync({type:types,copyToCacheDirectory:true});if(res.canceled)return null;
  const f=res.assets[0];
  try{
    const stat=await Files.getInfoAsync(f.uri);
    if(!stat.exists||stat.isDirectory||stat.size>limit||(f.size??0)>limit)throw Error("Tệp không hợp lệ hoặc vượt quá "+limit/1e6+" MB.");
    const raw=await Files.readAsStringAsync(f.uri);if(raw.length>limit)throw Error("Tệp quá lớn.");
    return {name:f.name,raw:raw.replace(/^\uFEFF/,"")};
  }finally{await Files.deleteAsync(f.uri,{idempotent:true})}
}
export async function shareFile(content:string,ext:"csv"|"json"){
  if(!Files.cacheDirectory||!(await Sharing.isAvailableAsync())){
    if(ext==="csv"){await Share.share({message:content});return}
    throw Error("Thiết bị không hỗ trợ chia sẻ tệp.");
  }
  const uri=Files.cacheDirectory+"nummivio-"+Date.now()+"."+ext;
  try{
    await Files.writeAsStringAsync(uri,content);
    await Sharing.shareAsync(uri,{mimeType:ext==="csv"?"text/csv":"application/json",UTI:ext==="csv"?"public.comma-separated-values-text":"public.json",dialogTitle:ext==="csv"?"Xuất giao dịch":"Lưu bản sao tài chính"});
  }finally{await Files.deleteAsync(uri,{idempotent:true})}
}
