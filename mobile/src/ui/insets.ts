import { createContext, useContext } from "react";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { size } from "../theme";

export const MenuVisible = createContext(false);

export function menuBottom(bottom: number) {
  return Math.max(20, bottom);
}

export function useContentBottom() {
  const safe = useContext(SafeAreaInsetsContext)?.bottom ?? 0;
  return useContext(MenuVisible) ? menuBottom(safe) + size.tabBar + 32 : safe + 30;
}
