export type Manifest={available:false}|{available:true;versionName:string;versionCode:number;size:number;sha256:string};
export function validUpdate(value:unknown):value is Extract<Manifest,{available:true}>{
  if(!value||typeof value!=="object")return false;
  const m=value as Record<string,unknown>;
  return m.available===true&&typeof m.versionName==="string"&&/^\d+\.\d+\.\d+$/.test(m.versionName)&&
    typeof m.versionCode==="number"&&Number.isSafeInteger(m.versionCode)&&m.versionCode>0&&m.versionCode<=2100000000&&
    typeof m.size==="number"&&Number.isSafeInteger(m.size)&&m.size>0&&m.size<=100000000&&
    typeof m.sha256==="string"&&/^[a-f0-9]{64}$/.test(m.sha256);
}
export type AvailableUpdate=Extract<Manifest,{available:true}>;
export type UpdateResult={kind:"available";manifest:AvailableUpdate}|{kind:"current"|"empty"|"error";message:string};
export function classifyUpdate(value:unknown,installedCode:number):UpdateResult{
  if(!Number.isSafeInteger(installedCode)||installedCode<=0)return {kind:"error",message:"Không đọc được phiên bản hiện tại."};
  if(value&&typeof value==="object"&&(value as {available?:unknown}).available===false)return {kind:"empty",message:"Chưa có bản cập nhật được phát hành."};
  if(!validUpdate(value))return {kind:"error",message:"Thông tin bản cập nhật không hợp lệ. Vui lòng thử lại."};
  return value.versionCode<=installedCode?{kind:"current",message:"Bạn đang dùng phiên bản mới nhất."}:{kind:"available",manifest:value};
}
/** Let the existing 260 ms sheet entrance settle before showing a fast response. */
export function checkSettleDelay(elapsed:number){return Math.max(0,300-Math.max(0,elapsed));}
