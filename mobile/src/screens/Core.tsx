import React, { useState, useEffect } from "react";
import { View, Text, Pressable, Alert, ActivityIndicator } from "react-native";
import Svg, { Circle, Polyline } from "react-native-svg";
import * as Crypto from "expo-crypto";
import { ApiClient } from "../api";
import {
  Page,
  Title,
  Muted,
  Btn,
  Field,
  Row,
  Choices,
  vnd,
  localDate,
} from "../components";
import { useTheme } from "../theme";
type W = {
  id: string;
  name: string;
  type: string;
  balance: number;
  openingBalance: number;
  icon: string;
  archived: boolean;
};
type C = {
  id: string;
  name: string;
  type: string;
  icon: string;
  archived: boolean;
};
type T = {
  id: string;
  type: string;
  amount: number;
  walletId: string;
  toWalletId?: string;
  categoryId?: string;
  date: string;
  note?: string;
  tagIds: string[];
};
type S = { expense: number; byDay: { date: string; expense: number }[] };
const types: [string, string][] = [
  ["EXPENSE", "Khoản chi"],
  ["INCOME", "Khoản thu"],
  ["TRANSFER", "Chuyển ví"],
  ["ADJUSTMENT", "Điều chỉnh"],
];
const wt: [string, string][] = [
  ["CASH", "Tiền mặt"],
  ["BANK", "Ngân hàng"],
  ["E_WALLET", "Ví điện tử"],
  ["SAVINGS", "Tiết kiệm"],
  ["OTHER", "Khác"],
];
const label = (type: string) => types.find((t) => t[0] === type)?.[1] || type;
const dateOk = (s: string) =>
  /^\d{4}-\d\d-\d\d$/.test(s) &&
  !isNaN(Date.parse(s)) &&
  new Date(s + "T00:00:00Z").toISOString().slice(0, 10) === s;
const amt = (t: T) =>
  (t.type === "EXPENSE"
    ? "−"
    : t.type === "TRANSFER"
      ? "↔ "
      : t.amount >= 0
        ? "+"
        : "") + vnd(t.amount);
function ErrorLine({ s }: { s: string }) {
  const c = useTheme();
  return s ? (
    <Text accessibilityRole="alert" style={{ color: c.danger }}>
      {s}
    </Text>
  ) : null;
}
export function Auth({ api }: { api: ApiClient }) {
  const c = useTheme();
  const [reg, R] = useState(false),
    [email, E] = useState(""),
    [pass, P] = useState(""),
    [name, N] = useState(""),
    [busy, B] = useState(false),
    [err, X] = useState("");
  const [recovery, setRecovery] = useState<"off" | "email" | "code">("off");
  const [code, setCode] = useState("");
  async function recover() {
    X("");
    B(true);
    try {
      if (recovery === "email") {
        await api.post("/auth/forgot-password", { email: email.trim() });
        setRecovery("code");
        P("");
      } else {
        await api.post("/auth/reset-password", {
          token: code.trim(),
          newPassword: pass,
        });
        setCode("");
        P("");
        setRecovery("off");
        Alert.alert(
          "Mật khẩu đã được đổi",
          "Bạn có thể đăng nhập bằng mật khẩu mới.",
        );
      }
    } catch (e) {
      X((e as Error).message);
    } finally {
      B(false);
    }
  }
  if (recovery !== "off")
    return (
      <Page>
        <Muted>NUMMIVIO / TÀI KHOẢN</Muted>
        <Title>Đặt lại mật khẩu</Title>
        {recovery === "email" ? (
          <Field
            label="Địa chỉ email"
            autoComplete="email"
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={E}
          />
        ) : (
          <>
            <Muted>
              Nếu tài khoản tồn tại, mã xác nhận sẽ được gửi đến email của bạn.
            </Muted>
            <Field
              label="Mã trong email"
              autoCapitalize="none"
              value={code}
              onChangeText={setCode}
            />
            <Field
              label="Mật khẩu mới"
              autoComplete="new-password"
              secureTextEntry
              value={pass}
              onChangeText={P}
            />
          </>
        )}
        <ErrorLine s={err} />
        <Btn
          primary
          disabled={
            busy ||
            (recovery === "email" ? !email.trim() : !pass || !code.trim())
          }
          title={recovery === "email" ? "Gửi mã xác nhận" : "Đổi mật khẩu"}
          onPress={recover}
        />
        <Btn
          title="Trở về đăng nhập"
          disabled={busy}
          onPress={() => {
            setRecovery("off");
            X("");
            P("");
            setCode("");
          }}
        />
      </Page>
    );
  async function submit() {
    B(true);
    X("");
    try {
      await api.auth(reg ? "register" : "login", {
        email: email.trim(),
        password: pass,
        ...(reg ? { displayName: name.trim() } : {}),
      });
    } catch (e) {
      X(String((e as Error).message));
    } finally {
      B(false);
    }
  }
  return (
    <Page>
      <Muted>SỔ THU CHI CÁ NHÂN</Muted>
      <Title>Nummivio.</Title>
      <Text style={{ fontSize: 23, marginBottom: 24, color: c.text }}>
        Hiểu từng khoản, nhẹ đầu mỗi ngày.
      </Text>
      <Title>{reg ? "Tạo tài khoản" : "Chào bạn"}</Title>
      {reg && <Field label="Tên của bạn" value={name} onChangeText={N} />}
      <Field
        label="Email"
        value={email}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        onChangeText={E}
      />
      <Field
        label="Mật khẩu"
        value={pass}
        secureTextEntry
        autoComplete={reg ? "new-password" : "current-password"}
        onChangeText={P}
      />
      {!reg && (
        <Btn
          title="Quên mật khẩu?"
          onPress={() => {
            setRecovery("email");
            X("");
            P("");
          }}
        />
      )}
      <ErrorLine s={err} />
      <Btn
        primary
        title={busy ? "Đang xử lý…" : reg ? "Tạo tài khoản" : "Đăng nhập"}
        disabled={busy || !email || !pass || (reg && !name.trim())}
        onPress={submit}
      />
      <Btn
        title={
          reg ? "Đã có tài khoản? Đăng nhập" : "Chưa có tài khoản? Đăng ký"
        }
        onPress={() => {
          R(!reg);
          X("");
        }}
      />
    </Page>
  );
}
type Route = {
  name:
    | "home"
    | "wallets"
    | "wallet"
    | "walletForm"
    | "list"
    | "detail"
    | "form";
  w?: W;
  t?: T;
  kind?: string;
};
export function Core({
  api,
  start,
  onExitForm,
  goSettings,
}: {
  api: ApiClient;
  start: "home" | "wallets" | "form";
  onExitForm: () => void;
  goSettings: () => void;
}) {
  const c = useTheme();
  const [stack, stackSet] = useState<Route[]>([{ name: start }]),
    r = stack[stack.length - 1],
    push = (v: Route) => stackSet((a) => [...a, v]),
    back = () =>
      stackSet((a) => (a.length > 1 ? a.slice(0, -1) : [{ name: "home" }]));
  const [wm, WW] = useState<W[]>([]),
    [cs, CC] = useState<C[]>([]),
    [ts, TT] = useState<T[]>([]),
    [tags, TG] = useState<{ id: string; name: string }[]>([]),
    [s, SS] = useState<S | null>(null),
    [busy, B] = useState(true),
    [err, X] = useState(""),
    [refresh, F] = useState(0),
    [offset, O] = useState(0),
    [query, Q] = useState(""),
    [filter, K] = useState(""),
    [walletFilter, WF] = useState(""),
    [day, D] = useState(0);
  const now = new Date(),
    first = new Date(now.getFullYear(), now.getMonth() + offset, 1),
    last = new Date(first.getFullYear(), first.getMonth() + 1, 0),
    from = localDate(first),
    to = localDate(last),
    month = from.slice(0, 7);
  useEffect(() => {
    let live = true;
    B(true);
    X("");
    Promise.all([
      api.get<W[]>("/wallets"),
      api.get<C[]>("/categories"),
      api.get<T[]>("/transactions"),
      api.get<S>("/reports/summary?from=" + from + "&to=" + to),
      api.get<{ id: string; name: string }[]>("/tags"),
    ])
      .then(([w, c, t, summary, g]) => {
        if (live) {
          WW(w);
          CC(c);
          TT(t);
          SS(summary);
          TG(g);
        }
      })
      .catch((e) => {
        if (live) X(e.message);
      })
      .finally(() => {
        if (live) B(false);
      });
    return () => {
      live = false;
    };
  }, [api, from, to, refresh]);
  function changed(dest?: Route) {
    if (start === "form" && dest?.name === "home") {
      onExitForm();
      return;
    }
    F((v) => v + 1);
    if (dest) stackSet([dest]);
    else back();
  }
  function remove(t: T) {
    Alert.alert("Xóa giao dịch?", "Số dư và báo cáo sẽ được cập nhật.", [
      { text: "Hủy", style: "cancel" },
      {
        text: "Xóa",
        style: "destructive",
        onPress: () =>
          api
            .del("/transactions/" + t.id)
            .then(() => changed({ name: "list" }))
            .catch((e) => X(e.message)),
      },
    ]);
  }
  const wallet = (id?: string) => wm.find((w) => w.id === id)?.name || "Ví";
  const cat = (t: T) =>
    cs.find((z) => z.id === t.categoryId)?.name || label(t.type);
  function rows(a: T[]) {
    return a.length ? (
      a.map((t) => (
        <Pressable
          key={t.id}
          accessibilityRole="button"
          onPress={() => push({ name: "detail", t })}
          style={{
            paddingVertical: 13,
            borderBottomWidth: 1,
            borderColor: c.border,
            flexDirection: "row",
            justifyContent: "space-between",
            gap: 8,
          }}
        >
          <View style={{ width: 32, alignItems: "center", justifyContent: "center" }}>
            <Text style={{ fontSize: 25 }}>{cs.find((x) => x.id === t.categoryId)?.icon || (t.type === "TRANSFER" ? "↔" : "💰")}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 17, color: c.text }}>{cat(t)}</Text>
            <Muted>
              {t.date} · {t.note || wallet(t.walletId)}
            </Muted>
          </View>
          <Text style={{ fontSize: 16, color: c.ink }}>{amt(t)}</Text>
        </Pressable>
      ))
    ) : (
      <Muted>Chưa có giao dịch.</Muted>
    );
  }
  if (busy)
    return (
      <Page>
        <ActivityIndicator accessibilityLabel="Đang tải" />
      </Page>
    );
  if (err)
    return (
      <Page>
        <ErrorLine s={err} />
        <Btn title="Thử lại" onPress={() => F((x) => x + 1)} />
      </Page>
    );
  if (r.name === "form")
    return (
      <TxForm
        key={r.t?.id || r.kind || "new"}
        api={api}
        w={wm}
        cats={cs}
        tags={tags}
        route={r}
        back={start === "form" && stack.length === 1 ? onExitForm : back}
        createWallet={() => push({ name: "walletForm" })}
        saved={() => changed({ name: "home" })}
      />
    );
  if (r.name === "walletForm")
    return (
      <WalletForm api={api} wallet={r.w} back={back} saved={() => changed()} />
    );
  const previous = <Btn title="‹ Quay lại" onPress={back} />;
  if (r.name === "detail" && r.t) {
    const t = r.t;
    return (
      <Page>
        {previous}
        <Muted>{label(t.type)}</Muted>
        <Title>{amt(t)}</Title>
        <Text style={{ color: c.text }}>
          {cat(t)} · {t.date}
        </Text>
        <Text style={{ color: c.text }}>
          {wallet(t.walletId)}
          {t.toWalletId ? " → " + wallet(t.toWalletId) : ""}
        </Text>
        <Text style={{ color: c.text }}>{t.note || "Không có ghi chú"}</Text>
        <Muted>
          {tags
            .filter((g) => t.tagIds?.includes(g.id))
            .map((g) => "#" + g.name)
            .join(" ")}
        </Muted>
        <Btn
          primary
          title="Sửa giao dịch"
          onPress={() => push({ name: "form", t })}
        />
        <Btn title="Xóa giao dịch" onPress={() => remove(t)} />
      </Page>
    );
  }
  if (r.name === "wallets")
    return (
      <Page>
        <Muted>TÀI SẢN</Muted>
        <Title>Ví của tôi</Title>
        <Muted>Tổng số dư hiện tại · gồm cả ví lưu trữ</Muted>
        <Title>{vnd(wm.reduce((a, w) => a + w.balance, 0))}</Title>
        <Btn title="＋ Tạo ví" onPress={() => push({ name: "walletForm" })} />
        {wm.map((w) => (
          <Btn
            key={w.id}
            title={
              w.name +
              " · " +
              vnd(w.balance) +
              (w.archived ? " · Đã lưu trữ" : "")
            }
            onPress={() => push({ name: "wallet", w })}
          />
        ))}
      </Page>
    );
  if (r.name === "wallet" && r.w) {
    const w = wm.find((w) => w.id === r.w?.id) || r.w;
    return (
      <Page>
        {previous}
        <Title>{w.name}</Title>
        <Muted>Số dư hiện tại</Muted>
        <Title>{vnd(w.balance)}</Title>
        <Row>
          <Btn title="Sửa ví" onPress={() => push({ name: "walletForm", w })} />
          {!w.archived && (
            <Btn
              title="Điều chỉnh số dư"
              onPress={() => push({ name: "form", w, kind: "ADJUSTMENT" })}
            />
          )}
        </Row>
        <Btn
          title={w.archived ? "Khôi phục ví" : "Lưu trữ ví"}
          onPress={() =>
            Alert.alert(
              w.archived ? "Khôi phục ví?" : "Lưu trữ ví?",
              "Lịch sử giao dịch được giữ nguyên.",
              [
                { text: "Hủy" },
                {
                  text: "Xác nhận",
                  onPress: () =>
                    api
                      .patch("/wallets/" + w.id, { archived: !w.archived })
                      .then(() => changed({ name: "wallets" }))
                      .catch((e) => X(e.message)),
                },
              ],
            )
          }
        />
        <Muted>LỊCH SỬ GIAO DỊCH</Muted>
        {rows(ts.filter((t) => t.walletId === w.id || t.toWalletId === w.id))}
      </Page>
    );
  }
  if (r.name === "list") {
    const items = ts.filter(
      (t) =>
        (!filter || filter === t.type) &&
        (!walletFilter || [t.walletId, t.toWalletId].includes(walletFilter)) &&
        [cat(t), t.note, wallet(t.walletId), t.date]
          .join(" ")
          .toLocaleLowerCase("vi")
          .includes(query.trim().toLocaleLowerCase("vi")),
    );
    return (
      <Page>
        {previous}
        <Title>Giao dịch</Title>
        <Field
          label="Tìm giao dịch"
          placeholder="Danh mục, ngày, ví, ghi chú…"
          value={query}
          onChangeText={Q}
        />
        <Choices
          items={[["", "Mọi loại"], ...types]}
          value={filter}
          change={K}
        />
        <Choices
          items={[
            ["", "Mọi ví"],
            ...wm.map((w) => [w.id, w.name] as [string, string]),
          ]}
          value={walletFilter}
          change={WF}
        />
        {rows(items)}
      </Page>
    );
  }
  const data = Array.from(
    { length: offset === 0 ? now.getDate() : last.getDate() },
    (_, i) =>
      s?.byDay.find(
        (x) => x.date === month + "-" + String(i + 1).padStart(2, "0"),
      )?.expense || 0,
  );
  const max = Math.max(1, ...data),
    n = data.length,
    monthTs = ts.filter((t) => t.date >= from && t.date <= to);
  return (
    <Page>
      <Row>
        <Muted>NUMMIVIO / SỔ CHI TIÊU</Muted>
        <Btn title="Cá nhân" onPress={goSettings} />
      </Row>
      <Row>
        <Btn
          title="‹"
          onPress={() => {
            O((x) => x - 1);
            D(0);
          }}
        />
        <Text style={{ color: c.text }}>
          Tháng {first.getMonth() + 1}/{first.getFullYear()}
        </Text>
        <Btn
          title="›"
          disabled={offset >= 0}
          onPress={() => {
            O((x) => x + 1);
            D(0);
          }}
        />
      </Row>
      <View style={{ alignItems: "center", paddingVertical: 14, gap: 6 }}>
        <Muted>Đã chi trong tháng</Muted>
        <Text accessibilityRole="header" adjustsFontSizeToFit numberOfLines={1} style={{ fontSize: 42, letterSpacing: -2, fontWeight: "600", color: c.text }}>{vnd(s?.expense || 0)}</Text>
      </View>
      {wm.filter((w) => !w.archived).length === 0 && (
        <Btn
          primary
          title="Tạo ví đầu tiên"
          onPress={() => push({ name: "walletForm" })}
        />
      )}
      <View
        accessible
        accessibilityLabel="Biểu đồ chi theo ngày; chọn ngày bằng hai nút bên dưới"
      >
        <Svg
          width="100%"
          height={100}
          viewBox="0 0 300 94"
          preserveAspectRatio="none"
        >
          <Polyline
            fill="none"
            stroke={c.ink}
            strokeWidth="2"
            points={data
              .map(
                (v, i) =>
                  (i * 296) / Math.max(1, n - 1) +
                  2 +
                  "," +
                  (90 - (v / max) * 84),
              )
              .join(" ")}
          />
          <Circle
            cx={(day * 296) / Math.max(1, n - 1) + 2}
            cy={90 - ((data[day] || 0) / max) * 84}
            r={4}
            fill={c.bg}
            stroke={c.ink}
            strokeWidth={2}
          />
        </Svg>
      </View>
      <Row>
        <Btn
          title="‹ Ngày"
          disabled={day === 0}
          onPress={() => D((i) => i - 1)}
        />
        <Text style={{ color: c.text }}>
          {day + 1}/{first.getMonth() + 1} · {vnd(data[day] || 0)}
        </Text>
        <Btn
          title="Ngày ›"
          disabled={day >= n - 1}
          onPress={() => D((i) => i + 1)}
        />
      </Row>
      <Muted>GIAO DỊCH GẦN ĐÂY</Muted>
      {rows(monthTs.slice(0, 5))}
      <Btn
        title="Xem tất cả giao dịch"
        onPress={() => push({ name: "list" })}
      />
    </Page>
  );
}
function WalletForm({
  api,
  wallet: w,
  back,
  saved,
}: {
  api: ApiClient;
  wallet?: W;
  back: () => void;
  saved: () => void;
}) {
  const [name, N] = useState(w?.name || ""),
    [type, K] = useState(w?.type || "CASH"),
    [amount, A] = useState("0"),
    [err, X] = useState(""),
    [busy, B] = useState(false);
  async function save() {
    B(true);
    X("");
    try {
      if (!name.trim()) throw Error("Nhập tên ví.");
      if (
        !w &&
        (!/^-?\d+$/.test(amount) || !Number.isSafeInteger(Number(amount)))
      )
        throw Error("Số dư phải là số nguyên VND.");
      const body = { name: name.trim(), type, icon: w?.icon || "wallet" };
      if (w) await api.patch("/wallets/" + w.id, body);
      else
        await api.post("/wallets", { ...body, openingBalance: Number(amount) });
      saved();
    } catch (e) {
      X((e as Error).message);
    } finally {
      B(false);
    }
  }
  return (
    <Page>
      <Btn title="‹ Quay lại" onPress={back} />
      <Title>{w ? "Sửa ví" : "Ví mới"}</Title>
      <Field label="Tên ví" value={name} onChangeText={N} />
      <Choices items={wt} value={type} change={K} />
      {!w && (
        <Field
          label="Số dư ban đầu (₫)"
          keyboardType="numbers-and-punctuation"
          value={amount}
          onChangeText={A}
        />
      )}
      <ErrorLine s={err} />
      <Btn primary title="Lưu ví" disabled={busy} onPress={save} />
    </Page>
  );
}
function TxForm({
  api,
  w,
  cats,
  tags,
  route,
  back,
  saved,
  createWallet,
}: {
  api: ApiClient;
  w: W[];
  cats: C[];
  tags: { id: string; name: string }[];
  route: Route;
  back: () => void;
  saved: () => void;
  createWallet: () => void;
}) {
  const old = route.t,
    active = w.filter(
      (w) => !w.archived || w.id === old?.walletId || w.id === old?.toWalletId,
    );
  const [kind, K] = useState(old?.type || route.kind || "EXPENSE"),
    [amount, A] = useState(old ? String(old.amount) : ""),
    [source, W] = useState(old?.walletId || route.w?.id || active[0]?.id || ""),
    [dest, T] = useState(old?.toWalletId || ""),
    [cat, C] = useState(old?.categoryId || ""),
    [date, D] = useState(old?.date || localDate()),
    [note, N] = useState(old?.note || ""),
    [ids, I] = useState<string[]>(old?.tagIds || []),
    [busy, B] = useState(false),
    [err, X] = useState(""),
    [rid] = useState(() => Crypto.randomUUID());
  const byKind = cats.filter(
      (c) => c.type === kind && (!c.archived || c.id === old?.categoryId),
    ),
    normal = ["INCOME", "EXPENSE"].includes(kind);
  async function submit() {
    B(true);
    X("");
    try {
      const n = Number(amount);
      if (
        !/^-?\d+$/.test(amount) ||
        !Number.isSafeInteger(n) ||
        Math.abs(n) > 9e15 ||
        n === 0 ||
        (kind !== "ADJUSTMENT" && n < 0)
      )
        throw Error("Nhập số tiền nguyên, khác 0 và hợp lệ.");
      if (!source) throw Error("Chọn ví.");
      if (!dateOk(date)) throw Error("Ngày không hợp lệ (YYYY-MM-DD).");
      if (normal && !cat) throw Error("Chọn danh mục.");
      if (kind === "TRANSFER" && (!dest || source === dest))
        throw Error("Chọn hai ví khác nhau.");
      const b = {
        type: kind,
        amount: n,
        walletId: source,
        toWalletId: kind === "TRANSFER" ? dest : null,
        categoryId: normal ? cat : null,
        date,
        note: note.trim(),
        tagIds: ids,
      };
      if (old) await api.patch("/transactions/" + old.id, b);
      else await api.post("/transactions", { ...b, clientRequestId: rid });
      saved();
    } catch (e) {
      X((e as Error).message);
    } finally {
      B(false);
    }
  }
  return (
    <Page>
      <Btn title="‹ Quay lại" onPress={back} />
      <Title>{old ? "Sửa giao dịch" : "Ghi giao dịch"}</Title>
      <Choices
        items={types}
        value={kind}
        change={(k) => {
          K(k);
          C("");
          X("");
        }}
      />
      <Field
        label={kind === "ADJUSTMENT" ? "Chênh lệch (+/− ₫)" : "Số tiền (₫)"}
        keyboardType={
          kind === "ADJUSTMENT" ? "numbers-and-punctuation" : "number-pad"
        }
        autoFocus={!old}
        value={amount}
        onChangeText={A}
      />
      {Number.isSafeInteger(Number(amount)) && amount !== "" && (
        <Muted>{vnd(Number(amount))}</Muted>
      )}
      <Muted>{kind === "TRANSFER" ? "Từ ví" : "Ví"}</Muted>
      <Choices
        items={active.map((w) => [w.id, w.name])}
        value={source}
        change={W}
      />
      {(!active.length || (kind === "TRANSFER" && active.length < 2)) && (
        <Btn title="＋ Tạo ví" onPress={createWallet} />
      )}
      {kind === "TRANSFER" && (
        <>
          <Muted>Đến ví</Muted>
          <Choices
            items={active
              .filter((w) => w.id !== source)
              .map((w) => [w.id, w.name])}
            value={dest}
            change={T}
          />
        </>
      )}
      {normal && (
        <>
          <Muted>Danh mục</Muted>
          <Choices
            items={byKind.map((c) => [c.id, c.name])}
            value={cat}
            change={C}
          />
          {!byKind.length && (
            <Muted>Tạo danh mục trong Cá nhân → Danh mục.</Muted>
          )}
        </>
      )}
      <Field label="Ngày (YYYY-MM-DD)" value={date} onChangeText={D} />
      <Field label="Ghi chú (tùy chọn)" value={note} onChangeText={N} />
      {tags.length > 0 && (
        <>
          <Muted>Thẻ</Muted>
          <Row>
            {tags.map((g) => (
              <Btn
                key={g.id}
                title={"#" + g.name}
                primary={ids.includes(g.id)}
                onPress={() =>
                  I((a) =>
                    a.includes(g.id)
                      ? a.filter((id) => id !== g.id)
                      : [...a, g.id],
                  )
                }
              />
            ))}
          </Row>
        </>
      )}
      <ErrorLine s={err} />
      <Btn
        primary
        title={
          busy ? "Đang lưu…" : "Lưu " + label(kind).toLocaleLowerCase("vi")
        }
        disabled={busy}
        onPress={submit}
      />
    </Page>
  );
}
