import * as SecureStore from "./sessionStore";
import {normalizeApiBase,productionRelease,devWebOrigin} from "./releaseConfig";
export type Session = {
  accessToken: string;
  refreshToken: string;
  user: { id: string; email: string; displayName: string };
};
const key = productionRelease ? "nummivio.session.production.v1" : "nummivio.session.v1";
const base = normalizeApiBase(process.env.EXPO_PUBLIC_API_URL||devWebOrigin(),productionRelease);
function validSession(s:any):s is Session {
 return !!s&&typeof s.accessToken==="string"&&s.accessToken.length>0&&typeof s.refreshToken==="string"&&s.refreshToken.length>0&&typeof s.user?.id==="string"&&typeof s.user?.email==="string";
}
export class ApiClient {
  session: Session | null = null;
  /** `reason` is set only when the server ended the session, not on logout. */
  onAuth: (s: Session | null, reason?: "expired") => void = () => {};
  private renewing: Promise<void> | null = null;
  private persistence: Promise<void> = Promise.resolve();
  private generation = 0;
  async boot() {
    const generation = this.generation;
    const raw = await SecureStore.getItemAsync(key);
    if(!raw||generation!==this.generation)return;
    let data:any;
    try{data=JSON.parse(raw)}catch{data=null}
    const candidate=productionRelease?(data?.apiBase===base&&base?data.session:null):data;
    if(validSession(candidate))await this.set(candidate,false);
    else await SecureStore.deleteItemAsync(key);
  }
  private async set(s: Session | null, persist = true, reason?: "expired") {
    this.session = s;
    this.onAuth(s, reason);
    if (!persist) return;
    const write = this.persistence
      .catch(() => {})
      .then(() =>
        s
          ? SecureStore.setItemAsync(key, JSON.stringify(productionRelease?{apiBase:base,session:s}:s))
          : SecureStore.deleteItemAsync(key),
      );
    this.persistence = write;
    await write;
  }
  private async call(
    path: string,
    method: string,
    body?: unknown,
    token?: string,
  ) {
    if(!base)throw Error("Chưa cấu hình địa chỉ HTTPS máy chủ Nummivio.");
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),path.startsWith("/backup")?90000:30000);
    try{
      return await fetch(base + path, {
        method, signal:controller.signal,
        headers:{
          Accept:"application/json",
          ...(body!==undefined?{"Content-Type":"application/json"}:{}),
          ...(token?{Authorization:"Bearer "+token}:{}),
        },
        body:body!==undefined?JSON.stringify(body):undefined,
      });
    }catch(e){
      if(controller.signal.aborted)throw Error("Máy chủ phản hồi quá lâu. Kiểm tra kết nối trước khi thử lại.");
      throw Error("Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.");
    }finally{clearTimeout(timeout);}
  }
  private async decode<T>(r: Response): Promise<T> {
    const t = await r.text();
    let j;
    try {
      j = t ? JSON.parse(t) : undefined;
    } catch {}
    if (!r.ok)
      throw Error(j?.message || (r.status===429?"Quá nhiều yêu cầu. Vui lòng thử lại sau.":"Yêu cầu thất bại (" + r.status + ")."));
    if(t && j===undefined)throw Error("Máy chủ trả dữ liệu không hợp lệ.");
    return j as T;
  }
  /** Returns an ID when the server emailed a code that must be confirmed before the account exists. */
  async auth(mode: "login" | "register" | "verify-email", body: unknown): Promise<string | null> {
    const generation = this.generation;
    const next = await this.decode<Session & { verificationId?: unknown }>(await this.call("/auth/" + mode, "POST", body));
    if (generation !== this.generation) throw Error("Phiên đăng nhập đã thay đổi.");
    if(mode==="register"&&typeof next?.verificationId==="string"&&next.verificationId)return next.verificationId;
    if(!validSession(next))throw Error("Phiên đăng nhập không hợp lệ.");
    await this.set(next);
    return null;
  }
  async logout() {
    const s = this.session;
    if (!s) return;
    this.generation++;
    await Promise.all([
      this.call("/auth/logout", "POST", { refreshToken: s.refreshToken }, s.accessToken),
      this.set(null),
    ]);
  }
  async clear() {
    if (!this.session) return;
    this.generation++;
    await this.set(null);
  }
  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<T> {
    const s = this.session;
    if (!s && !(method === "POST" && (path === "/auth/forgot-password" || path === "/auth/reset-password")))
      throw Error("Vui lòng đăng nhập.");
    const generation = this.generation;
    const checkGeneration = () => {
      if (generation !== this.generation)
        throw Error("Phiên đăng nhập đã thay đổi.");
    };
    let r = await this.call(path, method, body, s?.accessToken);
    checkGeneration();
    if (r.status === 401 && s) {
      if (this.session === s) {
        if (!this.renewing)
          this.renewing = (async () => {
            const rr = await this.call("/auth/refresh", "POST", {
              refreshToken: s.refreshToken,
            });
            if (rr.status === 401 || rr.status === 403) {
              if (this.session === s) await this.set(null, true, "expired");
              throw Error("Phiên đăng nhập đã hết hạn.");
            }
            const next = await this.decode<Session>(rr);
            if(!validSession(next))throw Error("Phiên đăng nhập không hợp lệ.");
            if (this.session === s) await this.set(next);
          })().finally(() => {
            this.renewing = null;
          });
        await this.renewing;
      }
      if (this.session && generation === this.generation) {
        const retried = this.session;
        r = await this.call(path, method, body, retried.accessToken);
        if (r.status === 401 && this.session === retried) {
          this.generation++;
          await this.set(null, true, "expired");
        }
      }
    }
    const result = await this.decode<T>(r);
    checkGeneration();
    return result;
  }
  get<T = any>(path: string) {
    return this.request<T>("GET", path);
  }
  post<T = any>(path: string, body?: unknown) {
    return this.request<T>("POST", path, body);
  }
  patch<T = any>(path: string, body?: unknown) {
    return this.request<T>("PATCH", path, body);
  }
  del<T = any>(path: string) {
    return this.request<T>("DELETE", path);
  }
}
