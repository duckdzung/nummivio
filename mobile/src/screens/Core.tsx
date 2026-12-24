import React, { useState, useEffect } from "react";
import { View, Text, Pressable, Alert, BackHandler } from "react-native";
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
  Money,
  SectionLabel,
} from "../components";
import { useTheme } from "../theme";
import { Wordmark, Icon, IconBadge, Illustration, Contours, StateArt, BrandLoading, walletIcon, categoryIcon } from "../brand";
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
        <Wordmark/>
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
          title="Trở về đăng nhập" icon="back" secondary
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
      <Wordmark/>
      <View style={{backgroundColor:c.surface,borderRadius:24,overflow:"hidden",alignItems:"center",padding:12,gap:4}}>
        <Contours/>
        <Illustration name="onboarding" width={226}/>
        <Text style={{fontWeight:"700",fontSize:21,letterSpacing:-.5,color:c.text,textAlign:"center"}}>Hiểu từng khoản, nhẹ đầu mỗi ngày.</Text>
        <Text style={{fontSize:13,color:c.muted,marginBottom:8}}>Money, made clear.</Text>
      </View>
      <Btn title="Xem thử với dữ liệu mẫu" icon="spark" disabled={busy} onPress={()=>api.startDemo()} />
      <Text style={{fontSize:12,lineHeight:17,color:c.muted,textAlign:"center"}}>Không cần tài khoản hay máy chủ. Chỉ dùng dữ liệu mẫu, tự mất khi thoát.</Text>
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
          title="Quên mật khẩu?" secondary icon="key"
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
  registerGuard,
}: {
  api: ApiClient;
  start: "home" | "wallets" | "form";
  onExitForm: () => void;
  goSettings: () => void;
  registerGuard?: (guard:((go:()=>void)=>void)|null)=>void;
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
  function rows(a: T[], searching=false) {
    return a.length ? (
      a.map((t) => (
        <Pressable
          key={t.id}
          accessibilityRole="button"
          accessibilityLabel={cat(t)+" · "+t.date+" · "+amt(t)}
          onPress={() => push({ name: "detail", t })}
          style={{
            paddingVertical: 13,
            borderBottomWidth: 1,
            borderColor: c.border,
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 10,
          }}
        >
          <View style={{ width: 40,height:40,borderRadius:14,backgroundColor:c.surface,alignItems:"center",justifyContent:"center"}}>
            <Icon name={categoryIcon(cat(t),t.type,cs.find(x=>x.id===t.categoryId)?.icon)} size={22}/>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 17, color: c.text }}>{cat(t)}</Text>
            <Muted>
              {t.date} · {t.note || wallet(t.walletId)}
            </Muted>
          </View>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.65} style={{ fontSize: 16,fontWeight:"700",fontVariant:["tabular-nums"],maxWidth:"44%",color:c.ink }}>{amt(t)}</Text>
        </Pressable>
      ))
    ) : (
      <StateArt name={searching?"search-empty":"transaction-empty"} title={searching?"Không tìm thấy giao dịch":"Chưa có giao dịch"} description={searching?"Thử từ khóa hoặc bộ lọc khác.":"Những khoản thu chi mới sẽ xuất hiện ở đây."} compact/>
    );
  }
  if (busy)
    return (
      <Page>
        <BrandLoading/>
      </Page>
    );
  if (err)
    return (
      <Page>
        <StateArt name={/network|fetch|kết nối/i.test(err)?"offline":"error"} title="Chưa tải được dữ liệu" description="Kiểm tra kết nối hoặc thử lại."/>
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
        registerGuard={registerGuard}
        back={start === "form" && stack.length === 1 ? onExitForm : back}
        saved={() => changed({ name: "home" })}
      />
    );
  if (r.name === "walletForm")
    return (
      <WalletForm api={api} wallet={r.w} back={back} saved={() => changed()} />
    );
  const previous = <Row><Btn title="Quay lại" icon="back" secondary onPress={back} /></Row>;
  if (r.name === "detail" && r.t) {
    const t = r.t;
    return (
      <Page>
        {previous}
        <View style={{padding:20,borderRadius:22,backgroundColor:c.highlight,gap:8}}>
          <IconBadge name={categoryIcon(cat(t),t.type,cs.find(x=>x.id===t.categoryId)?.icon)} size={44}/>
          <Muted>{label(t.type)}</Muted>
          <Text accessibilityRole="header" adjustsFontSizeToFit numberOfLines={1} style={{fontSize:34,letterSpacing:-1,fontWeight:"700",fontVariant:["tabular-nums"],color:c.ink}}>{amt(t)}</Text>
        </View>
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
          title="Sửa giao dịch" icon="edit"
          onPress={() => push({ name: "form", t })}
        />
        <Btn title="Xóa giao dịch" icon="trash" danger onPress={() => remove(t)} />
      </Page>
    );
  }
  if (r.name === "wallets")
    return (
      <Page>
        <Muted>TÀI SẢN</Muted>
        <Title>Ví của tôi</Title>
        <Muted>Tổng số dư hiện tại · gồm cả ví lưu trữ</Muted>
        <View style={{backgroundColor:c.highlight,borderRadius:22,padding:18,gap:6,overflow:"hidden"}}><Contours/><Icon name="wallet" size={26}/><Money value={wm.reduce((a,w)=>a+w.balance,0)}/></View>
        <Btn title="Tạo ví" icon="plus" onPress={() => push({ name: "walletForm" })} />
        {wm.length===0&&<StateArt name="wallet-empty" title="Bắt đầu với một chiếc ví" description="Theo dõi số dư và từng khoản chi ở cùng một nơi."/>}
        {wm.map(w=><Pressable key={w.id} accessibilityRole="button" onPress={()=>push({name:"wallet",w})} style={{flexDirection:"row",alignItems:"center",gap:12,paddingVertical:10,borderBottomWidth:1,borderColor:c.border}}>
          <View style={{width:48,height:48,borderRadius:16,backgroundColor:c.surface,alignItems:"center",justifyContent:"center"}}><Icon name={walletIcon(w.type)} size={25}/></View>
          <View style={{flex:1}}><Text style={{fontSize:17,fontWeight:"600",color:c.ink}}>{w.name}</Text><Muted>{w.archived?"Đã lưu trữ":wt.find(t=>t[0]===w.type)?.[1]||w.type}</Muted></View><Text style={{color:c.ink,fontSize:16,fontWeight:"600"}}>{vnd(w.balance)}</Text><Icon name="next" size={16}/>
        </Pressable>)}
      </Page>
    );
  if (r.name === "wallet" && r.w) {
    const w = wm.find((w) => w.id === r.w?.id) || r.w;
    return (
      <Page>
        {previous}
        <Title>{w.name}</Title>
        <View style={{padding:20,borderRadius:22,backgroundColor:c.highlight,gap:8,overflow:"hidden"}}>
          <Contours/><IconBadge name={walletIcon(w.type)} size={46}/>
          <Muted>Số dư hiện tại</Muted><Money value={w.balance}/>
          {w.archived&&<Text style={{fontSize:12,color:c.ink}}>Đã lưu trữ</Text>}
        </View>
        <Row>
          <Btn title="Sửa ví" icon="edit" onPress={() => push({ name: "walletForm", w })} />
          {!w.archived && (
            <Btn
              title="Điều chỉnh số dư" icon="adjustment"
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
        {rows(items,!!(query||filter||walletFilter))}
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
      <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}>
        <Wordmark size={25}/>
        <Pressable accessibilityRole="button" accessibilityLabel="Cá nhân và cài đặt" onPress={goSettings} style={{width:44,height:44,borderRadius:22,backgroundColor:c.surface,alignItems:"center",justifyContent:"center"}}><Icon name="profile" size={23}/></Pressable>
      </View>
      <View style={{padding:20,gap:9,backgroundColor:c.highlight,borderRadius:24,overflow:"hidden"}}>
        <Contours/>
        <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}>
          <Text style={{fontSize:14,fontWeight:"600",color:c.ink}}>Tổng số dư hiện tại</Text><Icon name="wallet" size={22}/>
        </View>
        <Money value={wm.reduce((sum,w)=>sum+w.balance,0)} size={40}/>
        <Text style={{fontSize:12,color:c.ink}}>Bao gồm cả ví đã lưu trữ</Text>
      </View>
      <View style={{flexDirection:"row",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:8}}>
        <View style={{flex:1}}><Text style={{fontSize:19,fontWeight:"700",color:c.ink}}>Chi tiêu</Text><Muted>Theo từng ngày</Muted></View>
        <Money value={s?.expense||0} size={21}/>
      </View>
      <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}>
        <Pressable accessibilityRole="button" accessibilityLabel="Tháng trước" onPress={()=>{O(x=>x-1);D(0)}} style={{minHeight:44,minWidth:44,borderRadius:14,backgroundColor:c.surface,alignItems:"center",justifyContent:"center"}}><Icon name="back" size={20}/></Pressable>
        <View style={{flexDirection:"row",alignItems:"center",gap:7}}><Icon name="calendar" size={18}/><Text style={{color:c.ink,fontWeight:"600"}}>Tháng {first.getMonth()+1}/{first.getFullYear()}</Text></View>
        <Pressable disabled={offset>=0} accessibilityRole="button" accessibilityLabel="Tháng sau" accessibilityState={{disabled:offset>=0}} onPress={()=>{O(x=>x+1);D(0)}} style={{minHeight:44,minWidth:44,borderRadius:14,backgroundColor:c.surface,alignItems:"center",justifyContent:"center",opacity:offset>=0?.4:1}}><Icon name="next" size={20}/></Pressable>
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
        style={{backgroundColor:c.surface,borderRadius:18,paddingHorizontal:8,paddingVertical:10}}
      >
        <Svg
          width="100%"
          height={108}
          viewBox="0 0 300 100"
          preserveAspectRatio="none"
        >
          <Polyline
            fill="none"
            stroke={c.ink}
            strokeWidth="2"
            points={data
              .map(
                (v, i) =>
                  (i * 280) / Math.max(1, n - 1) +
                  10 +
                  "," +
                  (90 - (v / max) * 78),
              )
              .join(" ")}
          />
          <Circle
            cx={(Math.min(day,n-1)*280)/Math.max(1,n-1)+10}
            cy={90 - ((data[day] || 0) / max) * 78}
            r={5}
            fill={c.highlight}
            stroke={c.ink}
            strokeWidth={2}
          />
        </Svg>
      </View>
      <Row>
        <Btn
          title="Ngày trước" icon="back" secondary
          disabled={day === 0}
          onPress={() => D((i) => i - 1)}
        />
        <Text style={{ color: c.text }}>
          {day + 1}/{first.getMonth() + 1} · {vnd(data[day] || 0)}
        </Text>
        <Btn
          title="Ngày sau" icon="next" secondary
          disabled={day >= n - 1}
          onPress={() => D((i) => i + 1)}
        />
      </Row>
      <SectionLabel>GIAO DỊCH GẦN ĐÂY</SectionLabel>
      {rows(monthTs.slice(0, 5))}
      <Btn
        title="Xem tất cả giao dịch" icon="receipt" secondary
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
  saved: (created?: W) => void;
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
      const body = { name: name.trim(), type, icon: w?.icon || walletIcon(type) };
      if (w) {await api.patch("/wallets/" + w.id,body);saved();}
      else {
        const created=await api.post<W>("/wallets",{...body,openingBalance:Number(amount)});
        saved(created);
      }
    } catch (e) {
      X((e as Error).message);
    } finally {
      B(false);
    }
  }
  return (
    <Page>
      <Row><Btn title="Quay lại" icon="back" secondary onPress={back}/></Row>
      <Title>{w?"Sửa ví":"Ví mới"}</Title><IconBadge name={walletIcon(type)} size={56} highlight/>
      <Field label="Tên ví" value={name} onChangeText={N} />
      <Choices items={wt} value={type} change={K} iconFor={walletIcon}/>
      {!w && (
        <Field
          label="Số dư ban đầu (₫)"
          keyboardType="numbers-and-punctuation"
          value={amount}
          onChangeText={A}
        />
      )}
      <ErrorLine s={err} />
      <Btn primary title="Lưu ví" icon="check" disabled={busy} onPress={save} />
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
  registerGuard,
}: {
  api: ApiClient;
  w: W[];
  cats: C[];
  tags: { id: string; name: string }[];
  route: Route;
  back: () => void;
  saved: () => void;
  registerGuard?: (guard:((go:()=>void)=>void)|null)=>void;
}) {
  const [newWallets,setNewWallets]=useState<W[]>([]);
  const [newCats,setNewCats]=useState<C[]>([]);
  const [creatingWallet,setCreatingWallet]=useState(false);
  const [details,setDetails]=useState(!!route.t);
  const old = route.t,
    active = [...w,...newWallets].filter(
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
  const byKind = [...cats,...newCats].filter(
      (c) => c.type === kind && (!c.archived || c.id === old?.categoryId),
    ),
    normal = ["INCOME", "EXPENSE"].includes(kind);
  const dirty=amount!==(old?String(old.amount):"")||note!==(old?.note||"")||date!==(old?.date||localDate())||kind!==(old?.type||route.kind||"EXPENSE")||source!==(old?.walletId||route.w?.id||w.find(x=>!x.archived)?.id||"")||dest!==(old?.toWalletId||"")||cat!==(old?.categoryId||"")||ids.join(",")!==(old?.tagIds||[]).join(",");
  function leave(){
    if(busy)return;
    if(creatingWallet){setCreatingWallet(false);return;}
    if(!dirty){back();return;}
    Alert.alert("Bỏ thay đổi chưa lưu?","Giao dịch chưa được ghi vào sổ.",[{text:"Tiếp tục sửa",style:"cancel"},{text:"Bỏ thay đổi",style:"destructive",onPress:back}]);
  }
  useEffect(()=>{const sub=BackHandler.addEventListener("hardwareBackPress",()=>{leave();return true;});return()=>sub.remove();});
  useEffect(()=>{
    registerGuard?.(go=>{
      if(busy)return;
      if(!dirty&&!creatingWallet){go();return;}
      Alert.alert("Bỏ thay đổi chưa lưu?","Giao dịch chưa được ghi vào sổ.",[{text:"Tiếp tục sửa",style:"cancel"},{text:"Rời màn hình",style:"destructive",onPress:go}]);
    });
    return ()=>registerGuard?.(null);
  },[registerGuard,dirty,busy,creatingWallet]);
  async function createCategory(name:string){
    if(busy)return;
    B(true);X("");
    try{const created=await api.post<C>("/categories",{name,type:kind,icon:categoryIcon(name,kind)});setNewCats(xs=>[...xs,created]);C(created.id);}
    catch(e){X((e as Error).message);}finally{B(false);}
  }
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
  if(creatingWallet)return <WalletForm api={api} back={()=>setCreatingWallet(false)} saved={created=>{
    if(created){setNewWallets(xs=>[...xs,created]);if(!source)W(created.id);else if(kind==="TRANSFER"&&!dest)T(created.id);}
    setCreatingWallet(false);
  }}/>;
  return (
    <Page>
      <Row><Btn title="Quay lại" icon="back" secondary onPress={leave}/></Row>
      <Title>{old?"Sửa giao dịch":"Ghi giao dịch"}</Title>
      <Choices
        items={types}
        iconFor={k=>categoryIcon("",k)}
        value={kind}
        change={(k) => {
          K(k);
          C("");
          X("");
        }}
      />
      {kind==="TRANSFER"&&<Muted>Chuyển giữa hai ví, không tính vào tổng thu/chi.</Muted>}
      {kind==="ADJUSTMENT"&&<Muted>Nhập chênh lệch dương hoặc âm để điều chỉnh số dư ví.</Muted>}
      <Field
        label={kind === "ADJUSTMENT" ? "Chênh lệch (+/− ₫)" : "Số tiền (₫)"}
        keyboardType={
          kind === "ADJUSTMENT" ? "numbers-and-punctuation" : "number-pad"
        }
        autoFocus={!old&&active.length>0}
        style={{fontSize:28,fontWeight:"700",fontVariant:["tabular-nums"],minHeight:68}}
        value={amount}
        onChangeText={A}
      />
      {Number.isSafeInteger(Number(amount)) && amount !== "" && (
        <Muted>{vnd(Number(amount))}</Muted>
      )}
      <Muted>{kind === "TRANSFER" ? "Từ ví" : "Ví"}</Muted>
      <Choices
        items={active.map((w) => [w.id, w.name])}
        iconFor={id=>walletIcon(active.find(w=>w.id===id)?.type||"OTHER")}
        value={source}
        change={id=>{W(id);if(id===dest)T("");}}
      />
      {(!active.length || (kind === "TRANSFER" && active.length < 2)) && (
        <Btn title="Tạo ví" icon="plus" onPress={()=>setCreatingWallet(true)} />
      )}
      {kind === "TRANSFER" && (
        <>
          <Muted>Đến ví</Muted>
          <Choices
            items={active
              .filter((w) => w.id !== source)
              .map((w) => [w.id, w.name])}
            iconFor={id=>walletIcon(active.find(w=>w.id===id)?.type||"OTHER")}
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
            iconFor={id=>{const item=byKind.find(c=>c.id===id);return categoryIcon(item?.name||"",kind,item?.icon);}}
            value={cat}
            change={C}
          />
          {!byKind.length&&<View style={{gap:8}}><Muted>Chưa có danh mục {kind==="INCOME"?"thu":"chi"}. Tạo nhanh để ghi khoản này.</Muted>
            <Row>{(kind==="INCOME"?["Lương","Thu nhập khác"]:["Ăn uống","Di chuyển","Chi khác"]).map(name=><Btn key={name} title={"Tạo "+name} icon="plus" disabled={busy} onPress={()=>void createCategory(name)}/>)}</Row>
          </View>}
        </>
      )}
      <Btn title={details?"Ẩn chi tiết":"Chi tiết · ngày, ghi chú, nhãn"} icon={details?"chevron-up":"chevron-down"} secondary onPress={()=>setDetails(v=>!v)}/>
      {details&&<><Field label="Ngày (YYYY-MM-DD)" value={date} onChangeText={D}/>
      <Field label="Ghi chú (tùy chọn)" value={note} onChangeText={N}/>
      {tags.length > 0 && (
        <>
          <Muted>Thẻ</Muted>
          <Row>
            {tags.map((g) => (
              <Btn
                key={g.id}
                title={g.name}
                icon="tag"
                selected={ids.includes(g.id)}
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
      </>}
      <ErrorLine s={err} />
      <Btn
        primary icon="check"
        title={
          busy ? "Đang lưu…" : "Lưu " + label(kind).toLocaleLowerCase("vi")
        }
        disabled={busy}
        onPress={submit}
      />
    </Page>
  );
}
