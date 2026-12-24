import * as SecureStore from "expo-secure-store";
import { DemoStore } from "./demo";
export type Session = {
  accessToken: string;
  refreshToken: string;
  user: { id: string; email: string; displayName: string };
};
const key = "nummivio.session.v1";
const origin = (
  process.env.EXPO_PUBLIC_API_URL || "http://localhost:8080/api/v1"
).replace(/\/$/, "");
const base = origin.endsWith("/api/v1") ? origin : origin + "/api/v1";
export class ApiClient {
  session: Session | null = null;
  onAuth: (s: Session | null) => void = () => {};
  private renewing: Promise<void> | null = null;
  private persistence: Promise<void> = Promise.resolve();
  private generation = 0;
  private demo: DemoStore | null = null;
  get isDemo() { return this.demo !== null; }
  startDemo() {
    if (this.demo) return;
    if (this.session) throw Error("Đăng xuất khỏi tài khoản trước khi dùng thử.");
    this.generation++;
    this.demo = new DemoStore();
    const { id, displayName, email } = this.demo.profile;
    // Local view model, never a JWT or a persisted real session.
    this.session = { user: { id, displayName, email }, accessToken: "", refreshToken: "" };
    this.onAuth(this.session);
  }
  resetDemo() {
    if (!this.demo) throw Error("Chưa mở chế độ dùng thử.");
    this.generation++;
    this.demo = new DemoStore();
    const { id, displayName, email } = this.demo.profile;
    this.session = { user: { id, displayName, email }, accessToken: "", refreshToken: "" };
    this.onAuth(this.session);
  }
  private leaveDemo() {
    this.generation++;
    this.demo = null;
    this.session = null;
    this.onAuth(null);
  }
  async boot() {
    if (this.demo) return;
    const generation = this.generation;
    const s = await SecureStore.getItemAsync(key);
    if (s && !this.demo && generation === this.generation) await this.set(JSON.parse(s), false);
  }
  private async set(s: Session | null, persist = true) {
    this.session = s;
    this.onAuth(s);
    if (!persist) return;
    const write = this.persistence
      .catch(() => {})
      .then(() =>
        s
          ? SecureStore.setItemAsync(key, JSON.stringify(s))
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
    if (this.demo) throw Error("Chế độ dùng thử không kết nối máy chủ.");
    const r = await fetch(base + path, {
      method,
      headers: {
        Accept: "application/json",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return r;
  }
  private async decode<T>(r: Response): Promise<T> {
    const t = await r.text();
    let j;
    try {
      j = t ? JSON.parse(t) : undefined;
    } catch {}
    if (!r.ok)
      throw Error(j?.message || "Yêu cầu thất bại (" + r.status + ").");
    return j as T;
  }
  async auth(mode: "login" | "register", body: unknown) {
    if (this.demo) throw Error("Thoát chế độ dùng thử trước khi đăng nhập.");
    const generation = this.generation;
    const next = await this.decode<Session>(await this.call("/auth/" + mode, "POST", body));
    if (generation !== this.generation || this.demo) throw Error("Phiên đăng nhập đã thay đổi.");
    await this.set(next);
  }
  async logout() {
    if (this.demo) return this.leaveDemo();
    const s = this.session;
    if (!s) return;
    this.generation++;
    // Begin real token revocation *before* exposing the signed-out UI. A
    // subsequently opened tour must never issue or interfere with this call.
    await Promise.all([
      this.call("/auth/logout", "POST", { refreshToken: s.refreshToken }, s.accessToken),
      this.set(null),
    ]);
  }
  async clear() {
    if (this.demo) return this.leaveDemo();
    if (!this.session) return;
    this.generation++;
    await this.set(null);
  }
  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<T> {
    if (this.demo) return this.demo.request<T>(method, path, body);
    const s = this.session;
    if (!s && !(method === "POST" && (path === "/auth/forgot-password" || path === "/auth/reset-password")))
      throw Error("Vui lòng đăng nhập hoặc mở chế độ dùng thử.");
    const generation = this.generation;
    const checkGeneration = () => {
      if (generation !== this.generation || this.demo)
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
              if (this.session === s) await this.set(null);
              throw Error("Phiên đăng nhập đã hết hạn.");
            }
            const next = await this.decode<Session>(rr);
            if (this.session === s) await this.set(next);
          })().finally(() => {
            this.renewing = null;
          });
        await this.renewing;
      }
      if (this.session && generation === this.generation) {
        const retried = this.session;
        r = await this.call(path, method, body, retried.accessToken);
        if (r.status === 401 && this.session === retried) await this.clear();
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
