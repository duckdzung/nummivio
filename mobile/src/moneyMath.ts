export const MAX_VND=9_000_000_000_000_000;
export const moneyKey=(digits:string,key:string,replace=false)=>{
  if(key==="del")return digits.slice(0,-1);
  if(!/^\d+$/.test(key))return digits;
  const next=((replace?"":digits)+key).replace(/^0+(?=\d)/,"");
  return next.length<=16&&Number.isSafeInteger(Number(next))&&Number(next)<=MAX_VND?next:digits;
};
type Rat={n:bigint,d:bigint};
const norm=(n:bigint,d:bigint):Rat=>{if(!d)throw Error("Không thể chia cho 0.");return d<0n?{n:-n,d:-d}:{n,d}};
const add=(a:Rat,b:Rat,minus=false)=>norm(a.n*b.d+(minus?-1n:1n)*b.n*a.d,a.d*b.d);
export function calculateMoney(tokens:string[]):string{
  if(!tokens.length||tokens.length%2===0||tokens.length>101)throw Error("Hoàn tất phép tính.");
  const value=(s:string)=>{if(!/^\d+$/.test(s)||BigInt(s)>BigInt(MAX_VND))throw Error("Số tiền không hợp lệ.");return {n:BigInt(s),d:1n}};
  let a=value(tokens[0]),sum:Rat={n:0n,d:1n},minus=false;
  for(let i=1;i<tokens.length;i+=2){const op=tokens[i],b=value(tokens[i+1]);if(op==="×")a=norm(a.n*b.n,a.d*b.d);else if(op==="÷")a=norm(a.n*b.d,a.d*b.n);else if(op==="+"||op==="−"){sum=add(sum,a,minus);minus=op==="−";a=b}else throw Error("Phép tính không hợp lệ.");}
  sum=add(sum,a,minus);if(sum.n<0n)throw Error("Kết quả không được âm.");const rounded=(sum.n*2n+sum.d)/(2n*sum.d);if(rounded>BigInt(MAX_VND))throw Error("Số tiền vượt giới hạn.");return String(rounded);
}
