import { View } from "react-native";
import { useTheme } from "../theme";

/** Vòng tròn chọn một, chỉ để nhìn. Vai trò và trạng thái do hàng bọc ngoài đọc. */
export function RadioMark({ selected }: { selected: boolean }) {
  const c = useTheme();
  return (
    <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: selected ? c.primary : c.strongBorder, alignItems: "center", justifyContent: "center" }}>
      {selected && <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: c.primary }} />}
    </View>
  );
}
