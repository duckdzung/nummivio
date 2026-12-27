export type Manifest={available:false}|{available:true;versionName:string;versionCode:number;size:number;sha256:string};
export function validUpdate(value:unknown):value is Extract<Manifest,{available:true}>{
  if(!value||typeof value!=="object")return false;
  const m=value as Record<string,unknown>;
  return m.available===true&&typeof m.versionName==="string"&&/^\d+\.\d+\.\d+$/.test(m.versionName)&&
    typeof m.versionCode==="number"&&Number.isSafeInteger(m.versionCode)&&m.versionCode>0&&m.versionCode<=2100000000&&
    typeof m.size==="number"&&Number.isSafeInteger(m.size)&&m.size>0&&m.size<=100000000&&
    typeof m.sha256==="string"&&/^[a-f0-9]{64}$/.test(m.sha256);
}
