import * as SecureStore from "expo-secure-store";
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
  async boot() {
    const s = await SecureStore.getItemAsync(key);
    if (s) await this.set(JSON.parse(s), false);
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
    await this.set(
      await this.decode<Session>(
        await this.call("/auth/" + mode, "POST", body),
      ),
    );
  }
  async logout() {
    const s = this.session;
    this.generation++;
    await this.set(null);
    {
      if (s)
        await this.call(
          "/auth/logout",
          "POST",
          { refreshToken: s.refreshToken },
          s.accessToken,
        );
    }
  }
  async clear() {
    this.generation++;
    await this.set(null);
  }
  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<T> {
    const s = this.session;
    const generation = this.generation;
    let r = await this.call(path, method, body, s?.accessToken);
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
    return this.decode<T>(r);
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
