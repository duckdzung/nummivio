import { useColorScheme } from "react-native";
export const colors = {
  bg: "#FFFFFF",
  background: "#FFFFFF",
  surface: "#F7F7F4",
  text: "#181916",
  ink: "#181916",
  muted: "#60615B",
  border: "#D3D4CD",
  line: "#D3D4CD",
  accent: "#181916",
  danger: "#943528",
  white: "#FFFFFF",
};
export function useTheme() {
  return useColorScheme() === "dark"
    ? {
        bg: "#10110F",
        background: "#10110F",
        surface: "#1D1E1B",
        text: "#F3F3EE",
        ink: "#F3F3EE",
        muted: "#C0C1B9",
        border: "#4F504B",
        line: "#4F504B",
        accent: "#F3F3EE",
        danger: "#FFA99D",
        white: "#10110F",
      }
    : colors;
}
