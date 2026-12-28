import * as DocumentPicker from "expo-document-picker";

export async function fileText(types:string[],limit:number){
  const res=await DocumentPicker.getDocumentAsync({type:types,base64:false});if(res.canceled)return null;
  const {file,uri,name}=res.assets[0];
  URL.revokeObjectURL(uri);
  if(!file||file.size>limit)throw Error("Tệp không hợp lệ hoặc vượt quá "+limit/1e6+" MB.");
  return {name,raw:(await file.text()).replace(/^\uFEFF/,"")};
}
/** Downloads the file; the browser decides where it is saved. */
export async function shareFile(content:string,ext:"csv"|"json"){
  // The BOM lets Excel read Vietnamese text. Both importers strip it.
  const blob=new Blob(ext==="csv"?["\uFEFF",content]:[content],{type:ext==="csv"?"text/csv;charset=utf-8":"application/json"});
  const url=URL.createObjectURL(blob),link=document.createElement("a");
  link.href=url;link.download="nummivio-"+Date.now()+"."+ext;
  document.body.appendChild(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
