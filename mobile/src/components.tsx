import React from "react";
import {
  Text,
  TextInput,
  Pressable,
  View,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  TextInputProps,
} from "react-native";
import { useTheme } from "./theme";
export const vnd = (n: number) =>
  new Intl.NumberFormat("vi-VN").format(n) + " ₫";
export const localDate = (d = new Date()) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
export function Page({ children }: { children: React.ReactNode }) {
  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 22, paddingBottom: 48, gap: 14 }}
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
export function Title({ children }: { children: React.ReactNode }) {
  const c = useTheme();
  return (
    <Text
      accessibilityRole="header"
      style={{
        fontSize: 32,
        letterSpacing: -1.3,
        fontWeight: "600",
        color: c.text,
      }}
    >
      {children}
    </Text>
  );
}
export function Muted({ children }: { children: React.ReactNode }) {
  const c = useTheme();
  return (
    <Text style={{ color: c.muted, fontSize: 14, lineHeight: 20 }}>
      {children}
    </Text>
  );
}
export function Btn({
  title,
  onPress,
  primary = false,
  disabled = false,
}: {
  title: string;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
}) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        minHeight: 44,
        borderRadius: 24,
        borderWidth: 1,
        borderColor: c.ink,
        backgroundColor: primary ? c.ink : c.bg,
        paddingHorizontal: 14,
        alignItems: "center",
        justifyContent: "center",
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <Text
        style={{
          fontWeight: "600",
          color: primary ? c.white : c.ink,
          textAlign: "center",
        }}
      >
        {title}
      </Text>
    </Pressable>
  );
}
export function Row({ children }: { children: React.ReactNode }) {
  return (
    <View
      style={{
        flexDirection: "row",
        gap: 8,
        flexWrap: "wrap",
        alignItems: "center",
      }}
    >
      {children}
    </View>
  );
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const c = useTheme();
  return (
    <View style={{ gap: 5 }}>
      <Muted>{label}</Muted>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.muted}
        {...props}
        style={[
          {
            fontSize: 17,
            color: c.ink,
            padding: 12,
            borderBottomWidth: 1,
            borderColor: c.border,
          },
          props.style,
        ]}
      />
    </View>
  );
}
export function Choices({
  items,
  value,
  change,
}: {
  items: [string, string][];
  value: string;
  change: (v: string) => void;
}) {
  return (
    <Row>
      {items.map(([k, t]) => (
        <Btn
          key={k}
          title={t}
          primary={k === value}
          onPress={() => change(k)}
        />
      ))}
    </Row>
  );
}
