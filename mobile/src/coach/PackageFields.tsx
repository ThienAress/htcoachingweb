import Check from "lucide-react-native/icons/check";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import Minus from "lucide-react-native/icons/minus";
import Plus from "lucide-react-native/icons/plus";
import { useState } from "react";
import { Pressable, StyleSheet, TextInput, View, useWindowDimensions } from "react-native";
import { font, size, type, useTheme } from "../theme";
import { Problem } from "../selfAssessment/Fields";
import { Chip } from "../ui/Inputs";
import { BottomSheet, IconButton } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { placeLabel, places } from "./packageLabels";

type Field = { value: string; onChange: (value: string) => void; disabled: boolean; problem?: string };
const common = ["8", "12", "24", "36"];
const most = 10000;

/** Bấm số thường dùng, cộng trừ từng buổi hoặc gõ thẳng vào con số. */
export function SessionCount({ value, onChange, disabled, problem, plain }: Field & { plain?: boolean }) {
  const c = useTheme();
  const { fontScale } = useWindowDimensions();
  const count = /^\d+$/.test(value) ? Number(value) : 0;
  const change = (by: number) => onChange(String(Math.min(most, Math.max(1, count + by))));
  return (
    <View style={{ gap: 12 }}>
      <View style={styles.count}>
        <Text style={[type.label, { color: c.text }]}>Số buổi</Text>
        <View style={styles.stepper}>
          <IconButton label="Bớt một buổi" soft disabled={disabled || count <= 1} onPress={() => change(-1)}>
            <Minus size={20} color={c.text} />
          </IconButton>
          <TextInput accessibilityLabel="Số buổi" value={value} onChangeText={onChange} editable={!disabled} keyboardType="number-pad"
            maxLength={5} selectTextOnFocus
            style={[styles.number, { color: c.text, width: 64 * fontScale, minHeight: Math.max(size.touch, 32 * fontScale + 8) }]} />
          <IconButton label="Thêm một buổi" soft disabled={disabled || count >= most} onPress={() => change(1)}>
            <Plus size={20} color={c.text} />
          </IconButton>
        </View>
      </View>
      {!plain && <View accessibilityRole="radiogroup" accessibilityLabel="Số buổi thường dùng" style={styles.chips}>
        {common.map(item => (
          <Chip key={item} soft label={item} accessibilityLabel={item + " buổi"} selected={value === item} disabled={disabled}
            style={{ minWidth: 52 }} onPress={() => onChange(item)} />
        ))}
      </View>}
      <Problem>{problem}</Problem>
    </View>
  );
}

export function PlaceField({ value, onChange, disabled, problem }: Field) {
  const c = useTheme();
  const [open, setOpen] = useState(false);
  const label = placeLabel(value);
  return (
    <View style={{ gap: 4 }}>
      <Text style={[type.label, { color: c.text }]}>Nơi tập</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={"Nơi tập, " + (label || "chưa chọn")} accessibilityState={{ disabled }}
        disabled={disabled} onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.place, { borderColor: c.strongBorder, backgroundColor: c.surface },
          !!problem && { borderColor: c.danger, borderWidth: 2, margin: -0.5 }, pressed && { opacity: 0.7 }]}>
        <Text style={[type.body, { flex: 1, fontSize: 16, color: label ? c.text : c.secondary }]}>{label || "Chọn nơi tập"}</Text>
        <ChevronDown size={20} color={c.secondary} />
      </Pressable>
      <Problem>{problem}</Problem>
      {open && (
        <BottomSheet label="Chọn nơi tập" close={() => setOpen(false)} backdropColor={c.shade}>
          <Text accessibilityRole="header" style={type.title}>Nơi tập</Text>
          <View accessibilityRole="radiogroup" accessibilityLabel="Nơi tập">
            {places.map(([saved, name], index) => {
              const checked = saved === value;
              return (
                <Pressable key={saved} accessibilityRole="radio" accessibilityLabel={name} accessibilityState={{ checked }}
                  onPress={() => { onChange(saved); setOpen(false); }}
                  style={({ pressed }) => [styles.option, index > 0 && { borderTopWidth: 1, borderColor: c.border }, pressed && { opacity: 0.7 }]}>
                  <Text style={[checked ? type.label : type.body, { flex: 1, color: c.text }]}>{name}</Text>
                  {checked && <Check size={22} color={c.primary} />}
                </Pressable>
              );
            })}
          </View>
        </BottomSheet>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  count: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 },
  stepper: { flexDirection: "row", alignItems: "center", gap: 8 },
  number: { fontFamily: font.display, fontSize: 24, textAlign: "center", padding: 0 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  place: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, borderRadius: 14, borderWidth: 1.5, paddingHorizontal: 16, paddingVertical: 10 },
  option: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingVertical: 12 },
});
