/** The only place that turns a failure into user-facing copy. Server and native
 * messages are English; an unrecognised one must never reach the screen. */
export type ErrorContext="login"|"register"|"forgot"|"reset";

const vietnamese=/[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i;
const invalid=/invalid input|bad request|invalid request|\(400\)/i;

function inContext(text:string,context:ErrorContext){
  if(context==="login"&&/invalid credentials|invalid input|bad request|\(40[01]\)/i.test(text))return "Email hoặc mật khẩu không đúng.";
  if(context==="register"){
    if(/conflict|duplicate|\(409\)/i.test(text))return "Email này có thể đã được đăng ký. Đăng nhập hoặc dùng email khác.";
    if(invalid.test(text))return "Kiểm tra lại tên, email và mật khẩu.";
  }
  if(context==="reset"&&(/reset code/i.test(text)||invalid.test(text)))return "Mã không đúng hoặc đã hết hạn. Kiểm tra email hoặc gửi mã mới.";
  if(context==="forgot"&&invalid.test(text))return "Kiểm tra lại địa chỉ email.";
  return "";
}
const rules:[RegExp,string][]=[
  [/insufficient wallet balance/i,"Ví nguồn không đủ tiền. Chọn ví khác hoặc giảm số tiền gửi."],
  [/deposit already processed/i,"Sổ đã được xử lý. Tải lại danh sách để xem kết quả."],
  [/network request failed|failed to fetch|networkerror|timed?\s*out|timeout|load failed|econnreset/i,"Không kết nối được. Kiểm tra mạng rồi thử lại."],
  [/too many requests|\(429\)/i,"Bạn thao tác quá nhanh. Đợi một lát rồi thử lại."],
  [/update or pause the recurring rule first/i,"Tạm dừng hoặc đổi danh mục của lịch định kỳ đang dùng trước."],
  [/active child categories first/i,"Lưu trữ hoặc chuyển các danh mục con đang dùng trước."],
  [/active root category/i,"Chọn nhóm cha đang dùng và cùng loại thu/chi."],
  [/active leaf category/i,"Chọn danh mục con đang dùng."],
  [/category type cannot change/i,"Không đổi được loại thu/chi. Tạo danh mục mới nếu cần."],
  [/invalid category hierarchy/i,"Danh mục chỉ có hai cấp. Kiểm tra lại nhóm cha."],
  [/invalid wallet|invalid tags|invalid transaction/i,"Kiểm tra loại giao dịch, số tiền, ví và danh mục."],
  [/invalid backup/i,"Bản sao không hợp lệ. Kiểm tra tệp khác rồi thử lại."],
  [/invalid amount/i,"Số tiền không hợp lệ."],
  [/transactions must share a date/i,"Giao dịch đã đổi ngày. Đóng bảng và tải lại sổ."],
  [/invalid (?:date|month)/i,"Ngày không hợp lệ."],
  [/email recovery is not configured/i,"Máy chủ chưa hỗ trợ đặt lại mật khẩu qua email."],
  [/invalid or expired (?:reset|verification) code/i,"Mã không đúng hoặc đã hết hạn. Kiểm tra email hoặc gửi mã mới."],
  [/update is not ready/i,"Bản cập nhật chưa sẵn sàng. Thử lại sau."],
  [/invalid credentials/i,"Thông tin đăng nhập không đúng."],
  [/authentication required|unauthorized|\(401\)/i,"Phiên đăng nhập không còn hiệu lực. Đăng nhập lại để tiếp tục."],
  [/forbidden|access denied|\(403\)/i,"Tài khoản không có quyền thực hiện thao tác này."],
  [/not found|\(404\)/i,"Mục này không còn tồn tại. Quay lại và tải lại danh sách."],
  [/\(409\)|duplicate|conflict/i,"Dữ liệu bị trùng hoặc đang được sử dụng. Kiểm tra lại trước khi thử."],
  [/\(400\)|bad request|invalid (?:request|input|identifier)/i,"Thông tin chưa hợp lệ. Kiểm tra lại rồi thử lại."],
  [/\(5\d\d\)|internal server error|unexpected error|request failed/i,"Máy chủ chưa xử lý được. Thử lại sau."],
];
export function errorMessage(e:unknown,context?:ErrorContext):string{
  const text=(e instanceof Error?e.message:typeof e==="string"?e:"").trim();
  const specific=context&&inContext(text,context);if(specific)return specific;
  const rule=rules.find(([pattern])=>pattern.test(text));if(rule)return rule[1];
  return vietnamese.test(text)?text:"Chưa thực hiện được. Thử lại.";
}

export const passwordHint="Ít nhất 8 ký tự";
/** Mirrors the server limits: 8 to 72 characters and at most 72 UTF-8 bytes. */
export function passwordProblem(password:string):string{
  if(password.length<8)return "Mật khẩu cần ít nhất 8 ký tự.";
  let bytes=0;for(const ch of password){const n=ch.codePointAt(0)!;bytes+=n<0x80?1:n<0x800?2:n<0x10000?3:4;}
  return bytes>72?"Mật khẩu quá dài. Dùng mật khẩu ngắn hơn.":"";
}
export const emailProblem=(email:string)=>/^\S+@\S+$/.test(email.trim())?"":"Nhập địa chỉ email hợp lệ.";
