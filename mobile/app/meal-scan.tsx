import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { MealScanScreen } from "../src/mealScan/MealScanScreen";

export default function ScanRoute() {
  // Tab ẩn vẫn có thể được giữ trong bộ nhớ. Dọn ảnh và kết quả khi rời màn.
  const [focused, setFocused] = useState(false);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));
  return focused ? <MealScanScreen /> : null;
}
