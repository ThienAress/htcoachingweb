import type { LucideIcon } from "lucide-react-native";
import Minus from "lucide-react-native/icons/minus";
import Plus from "lucide-react-native/icons/plus";
import { useState } from "react";
import { StyleSheet, TextInput, useWindowDimensions, View } from "react-native";
import { font, type, useTheme } from "../theme";
import { Notice } from "../ui/controls";
import { IconButton } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { Meter } from "../ui/Tracking";
import { invalidNumber, numberText, numberValue, rangeMessage, type Numeric } from "./numbers";

const format = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });

export type AmountSpec = Numeric & { title: string; unit: string; step: number; first: number };

type Props = {
  spec: AmountSpec; icon: LucideIcon; value: string; goal?: number; disabled: boolean;
  divider?: boolean; change: (next: string) => void;
};

export function AmountRow({ spec, icon: Icon, value, goal, disabled, divider, change }: Props) {
  const c = useTheme();
  const { fontScale } = useWindowDimensions();
  const [typing, setTyping] = useState(false);
  const { label, title, unit, step, first, min, max, integer } = spec;
  const raw = numberValue(value, integer);
  const amount = raw !== null && Number.isFinite(raw) ? raw : null;
  const name = title.toLowerCase();
  const height = Math.max(54, 54 * fontScale);
  function adjust(delta: number) {
    const next = amount === null ? first : Math.round((amount + delta) * 100) / 100;
    change(numberText(Math.max(min, Math.min(max, next))));
  }
  return (
    <View style={[styles.item, divider && { borderTopWidth: 1, borderColor: c.border }]}>
      <View style={styles.row}>
        <View style={[styles.name, { flexBasis: 120 * fontScale }]}>
          <Icon size={24} color={c.primary} />
          <View style={{ flex: 1 }}>
            <Text style={type.label}>{title}</Text>
            {!!goal && <Text style={type.small}>Mục tiêu {format.format(goal)}{integer ? "" : " " + unit}</Text>}
          </View>
        </View>
        <View style={styles.controls}>
          <IconButton label={"Bớt " + name} soft disabled={disabled || amount === null || amount <= min}
            onPress={() => adjust(-step)}>
            <Minus size={20} color={c.text} />
          </IconButton>
          <View style={{ height, width: Math.max(76, 76 * fontScale) }}>
            <TextInput accessibilityLabel={label} editable={!disabled} maxLength={16} selectTextOnFocus
              value={!typing && integer && amount !== null ? format.format(amount) : value}
              placeholder="Nhập" placeholderTextColor={c.secondary}
              keyboardType={integer ? "number-pad" : "decimal-pad"} onChangeText={change}
              onFocus={() => setTyping(true)} onBlur={() => setTyping(false)}
              style={[styles.value, { height, paddingBottom: 20 * fontScale, color: c.text }]} />
            <Text style={[type.small, styles.unit]}>{unit}</Text>
          </View>
          <IconButton label={"Thêm " + name} soft disabled={disabled || (amount !== null && amount >= max)}
            onPress={() => adjust(step)}>
            <Plus size={20} color={c.text} />
          </IconButton>
        </View>
      </View>
      {!!goal && <Meter label={"Mục tiêu " + name}
        percent={amount === null ? null : Math.min(100, Math.round(amount / goal * 100))} />}
      {invalidNumber(value, spec) && <Notice>{rangeMessage(spec)}</Notice>}
    </View>
  );
}

const styles = StyleSheet.create({
  item: { gap: 12, paddingVertical: 16 },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  name: { flexDirection: "row", alignItems: "center", gap: 12, flexGrow: 1, flexShrink: 1 },
  controls: { flexDirection: "row", alignItems: "center", gap: 4, marginLeft: "auto" },
  value: {
    fontFamily: font.display, fontSize: 24, textAlign: "center", width: "100%", paddingTop: 0, paddingHorizontal: 0,
    textAlignVertical: "center",
  },
  unit: { position: "absolute", bottom: 0, width: "100%", textAlign: "center", pointerEvents: "none" },
});
