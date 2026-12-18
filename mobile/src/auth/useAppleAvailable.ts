import { isAvailableAsync } from "expo-apple-authentication";
import { useEffect, useState } from "react";
import { Platform } from "react-native";

export function useAppleAvailable() {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    if (Platform.OS !== "ios") return;
    let mounted = true;
    isAvailableAsync().then(supported => {
      if (mounted) setAvailable(supported);
    }).catch(() => {
      // Thiết bị không hỗ trợ vẫn đăng nhập được bằng Google.
    });
    return () => { mounted = false; };
  }, []);
  return available;
}
