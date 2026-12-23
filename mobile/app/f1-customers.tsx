import { router, useIsFocused } from "expo-router";
import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { F1Customers } from "../src/f1/F1Customers";

const leave = () => router.canGoBack() ? router.back() : router.replace("/coach-clients");

/** Hồ sơ sức khỏe của khách không được nằm lại trên màn khi app chạy nền. */
export default function F1CustomersRoute() {
  const focused = useIsFocused();
  const [active, setActive] = useState(AppState.currentState !== "background");
  useEffect(() => {
    const listener = AppState.addEventListener("change", state => setActive(state === "active"));
    return () => listener.remove();
  }, []);
  return focused && active ? <F1Customers leave={leave} /> : null;
}
