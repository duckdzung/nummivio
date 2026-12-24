import React, { useState, useEffect, useRef } from "react";
import { AppState, Alert } from "react-native";
import * as Local from "expo-local-authentication";
import * as Store from "expo-secure-store";
import { Page, Btn } from "./components";
import { BrandLoading, StateArt, Wordmark } from "./brand";
const ask = () =>
  Local.authenticateAsync({
    promptMessage: "Mở khóa Nummivio",
    fallbackLabel: "Dùng mã khóa thiết bị",
    cancelLabel: "Hủy",
    disableDeviceFallback: false,
  });
export function AppLock({
  id,
  settings,
  logout,
  children,
}: {
  id: string;
  settings: boolean;
  logout: () => void;
  children: React.ReactNode;
}) {
  const key = "nummivio.lock." + id,
    [ready, R] = useState(false),
    [enabled, E] = useState(false),
    [locked, L] = useState(true),
    [busy, B] = useState(false),
    running = useRef(false);
  useEffect(() => {
    let alive = true;
    Store.getItemAsync(key)
      .then((v) => {
        if (alive) {
          E(v === "1");
          L(v === "1");
          R(true);
        }
      })
      .catch(() => {
        if (alive) {
          E(true);
          L(true);
          R(true);
        }
      });
    return () => {
      alive = false;
    };
  }, [key]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (enabled && s === "background") L(true);
    });
    return () => sub.remove();
  }, [enabled]);
  async function verify(toggle: boolean) {
    if (running.current) return;
    running.current = true;
    B(true);
    try {
      if (
        toggle &&
        !enabled &&
        (!(await Local.hasHardwareAsync()) || !(await Local.isEnrolledAsync()))
      )
        throw Error(
          "Thiết bị cần có vân tay hoặc khuôn mặt đã đăng ký để bật khóa ứng dụng.",
        );
      const result = await ask();
      if (!result.success) {
        if (
          !["user_cancel", "app_cancel", "system_cancel"].includes(result.error)
        )
          throw Error("Không thể xác thực. Hãy thử lại hoặc đăng xuất.");
        return;
      }
      if (toggle) {
        await Store.setItemAsync(key, enabled ? "0" : "1");
        E(!enabled);
      }
      L(false);
    } catch (e) {
      Alert.alert("Khóa ứng dụng", (e as Error).message);
    } finally {
      running.current = false;
      B(false);
    }
  }
  if (!ready) return <BrandLoading />;
  if (locked && enabled)
    return (
      <Page>
        <Wordmark/>
        <StateArt name="secure" title="Sổ đang khóa" description="Xác thực trên thiết bị để xem dữ liệu của bạn."/>
        <Btn
          primary
          title="Mở khóa" icon="lock"
          disabled={busy}
          onPress={() => verify(false)}
        />
        <Btn title="Đăng xuất" icon="logout" onPress={logout} />
      </Page>
    );
  return (
    <>
      {settings && (
        <Btn
          title={"Khóa ứng dụng: " + (enabled ? "đang bật" : "đang tắt")}
          onPress={() => verify(true)}
          disabled={busy}
        />
      )}
      {children}
    </>
  );
}
