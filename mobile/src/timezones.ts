/** Common zones with names people recognise. Any other valid zone already saved
 * on the account, or used by the device, is still offered by its identifier. */
const names:Record<string,string>={
  "Asia/Ho_Chi_Minh":"Việt Nam","Asia/Bangkok":"Thái Lan (Bangkok)","Asia/Singapore":"Singapore","Asia/Kuala_Lumpur":"Malaysia (Kuala Lumpur)","Asia/Jakarta":"Indonesia (Jakarta)",
  "Asia/Manila":"Philippines (Manila)","Asia/Shanghai":"Trung Quốc (Thượng Hải)","Asia/Hong_Kong":"Hồng Kông","Asia/Taipei":"Đài Loan (Đài Bắc)","Asia/Tokyo":"Nhật Bản (Tokyo)","Asia/Seoul":"Hàn Quốc (Seoul)",
  "Asia/Dubai":"UAE (Dubai)","Australia/Sydney":"Úc (Sydney)","Australia/Perth":"Úc (Perth)","Europe/London":"Anh (London)","Europe/Paris":"Pháp (Paris)","Europe/Berlin":"Đức (Berlin)","Europe/Moscow":"Nga (Moskva)",
  "America/New_York":"Mỹ (New York)","America/Chicago":"Mỹ (Chicago)","America/Los_Angeles":"Mỹ (Los Angeles)","America/Toronto":"Canada (Toronto)",
};
const canonical=(id:string)=>id==="Asia/Saigon"?"Asia/Ho_Chi_Minh":id;
export const zoneName=(id:string)=>names[canonical(id)]||id;
export function deviceZone():string{
  try{return canonical(Intl.DateTimeFormat().resolvedOptions().timeZone||"");}catch{return "";}
}
export function zoneChoices(current:string,device=deviceZone()):{id:string;title:string;meta?:string}[]{
  const ids=[...new Set([device,canonical(current),...Object.keys(names)])].filter(Boolean);
  return ids.map(id=>({id,title:zoneName(id),meta:id===device?"Múi giờ của thiết bị":undefined}));
}
export const zoneId=canonical;
