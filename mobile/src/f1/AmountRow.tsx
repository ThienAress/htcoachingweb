import Minus from "lucide-react-native/icons/minus";
import Plus from "lucide-react-native/icons/plus";
import type { ReactNode } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { type, useTheme } from "../theme";
import { IconButton } from "../ui/Surfaces";
import { Text } from "../ui/Text";

type Props = {
  label: string; hint: string; value: string; unit?: string; changed?: boolean; divider?: boolean; children?: ReactNode;
  /** Bỏ trống khi đã tới giới hạn. */
  down?: () => void; up?: () => void;
};

/** Một số lớn có nút bớt và thêm ở hai bên. Màn hẹp hoặc chữ to thì phần số xuống dưới nhãn. */
export function AmountRow({ label, hint, value, unit = "", changed, divider, down, up, children }: Props) {
  const c = useTheme();
  const { fontScale } = useWindowDimensions();
  const name = label.toLowerCase();
  const none = () => {};
  return (
    <View style={[{ gap: 2 }, divider && { borderTopWidth: 1, paddingTop: 12, borderColor: c.border }]}>
      <View style={styles.row}>
        <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 84 * fontScale }}>
          <Text style={[type.label, { color: c.text }]}>{label}</Text>
          <Text style={type.small}>{hint}</Text>
        </View>
        <View style={styles.amount}>
          <IconButton soft label={"Giảm " + name} disabled={!down} onPress={down ?? none}><Minus size={20} color={c.text} /></IconButton>
          <View accessible accessibilityLiveRegion="polite" accessibilityLabel={label + ": " + value + (unit && " " + unit)}
            style={{ minWidth: 72 * Math.min(fontScale, 1.3), alignItems: "center" }}>
            <Text style={[type.title, { color: changed ? c.primary : c.text }]}>{value}</Text>
            {!!unit && <Text style={type.small}>{unit}</Text>}
          </View>
          <IconButton soft label={"Tăng " + name} disabled={!up} onPress={up ?? none}><Plus size={20} color={c.text} /></IconButton>
        </View>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 8, rowGap: 6 },
  amount: { flexDirection: "row", alignItems: "center", gap: 4 },
});
