import Minus from "lucide-react-native/icons/minus";
import Plus from "lucide-react-native/icons/plus";
import type { ReactNode } from "react";
import {
  Pressable, StyleSheet, Switch, TextInput, View, useWindowDimensions,
  type StyleProp, type SwitchProps, type TextInputProps, type ViewStyle,
} from "react-native";
import { font, size, type, useTheme } from "../theme";
import { IconButton } from "./Surfaces";
import { Text } from "./Text";

export function Input({ label, hideLabel, leading, trailing, style, containerStyle, boxStyle, wrong, ...props }: TextInputProps & {
  boxStyle?: StyleProp<ViewStyle>;
  /** Ô nhập chưa đúng: viền đỏ, câu báo lỗi đặt ngay dưới bằng `Problem`. */
  wrong?: boolean;
  label: string; hideLabel?: boolean; leading?: ReactNode; trailing?: ReactNode; containerStyle?: StyleProp<ViewStyle>;
}) {
  const c = useTheme();
  const { fontScale } = useWindowDimensions();
  return (
    <View style={[styles.field, containerStyle]}>
      {!hideLabel && <Text style={[type.label, { color: c.text }]}>{label}</Text>}
      <View style={[styles.input, { borderColor: c.strongBorder, backgroundColor: c.surface }, boxStyle,
        wrong && { borderColor: c.danger, borderWidth: 2, margin: -0.5 }]}>
        {leading}
        <TextInput accessibilityLabel={label} placeholderTextColor={c.secondary} {...props}
          style={[styles.value, { color: c.text, minHeight: Math.max(49, 24 * fontScale + 16) },
            props.multiline && styles.multi, style]} />
        {trailing}
      </View>
    </View>
  );
}

// Android tô núm bằng màu của hệ thống nếu không đặt thumbColor.
export function Toggle(props: SwitchProps & { accessibilityLabel: string }) {
  const c = useTheme();
  return <Switch accessibilityRole="switch" hitSlop={10} thumbColor={c.white}
    trackColor={{ true: c.primary, false: c.strongBorder }} {...props} />;
}

type ChipProps = {
  label: string; selected: boolean; onPress: () => void; disabled?: boolean;
  icon?: ReactNode; multiple?: boolean; accessibilityLabel?: string; soft?: boolean; style?: StyleProp<ViewStyle>;
};

export function Chip({ selected, onPress, label, disabled, multiple, accessibilityLabel, soft, style, icon }: ChipProps) {
  const c = useTheme();
  return (
    <Pressable accessibilityRole={multiple ? "checkbox" : "radio"} accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ checked: selected, disabled: !!disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.chip, { backgroundColor: selected ? c.picked : soft ? c.muted : c.surface },
        !!icon && { flexDirection: "row", gap: 8 }, style, (pressed || disabled) && { opacity: 0.7 }]}>
      {icon}
      <Text style={[styles.choice, { color: selected ? c.onPicked : c.text }]}>{label}</Text>
    </Pressable>
  );
}

export function Segments<T extends string>({ label, options, value, onChange, disabled }: {
  label: string; options: readonly (readonly [T, string, string?])[]; value: T; onChange: (value: T) => void; disabled?: boolean;
}) {
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const longest = Math.max(...options.map(([, text]) => text.length));
  const compact = Math.min(width, size.content) - 48 < options.length * (longest * 8 * fontScale + 12);
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label}
      style={[styles.segments, { backgroundColor: c.muted }, compact && { flexDirection: "column" }]}>
      {options.map(([key, text, spoken]) => (
        <Pressable key={key} accessibilityRole="radio" accessibilityLabel={spoken ?? text} disabled={disabled}
          accessibilityState={{ checked: value === key, disabled: !!disabled }} onPress={() => onChange(key)}
          style={[styles.segment, !compact && { flex: 1 }, value === key && { backgroundColor: c.surface }]}>
          <Text style={[styles.choice, { color: value === key ? c.text : c.secondary }]}>{text}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function GramStepper({ label, inputLabel, value, onChange, onBlur, max, disabled, maxLength = 7 }: {
  label: string; inputLabel: string; value: string; onChange: (grams: string) => void;
  onBlur?: () => void; max: number; disabled?: boolean; maxLength?: number;
}) {
  const c = useTheme();
  const { fontScale, width } = useWindowDimensions();
  const parsed = Number(value.replace(",", "."));
  const grams = Number.isFinite(parsed) ? parsed : 0;
  function adjust(delta: number) {
    onChange(String(Math.max(1, Math.min(max, Math.round((grams + delta) * 10) / 10))));
  }
  return (
    <View style={[styles.stepper, { gap: 6 }]}>
      <IconButton label={"Bớt " + label} soft disabled={disabled || grams <= 1} onPress={() => adjust(-10)}>
        <Minus size={20} color={c.text} />
      </IconButton>
      <View style={[styles.grams, { borderColor: c.strongBorder, width: Math.min(width - 160, 92 * fontScale) }]}>
        <TextInput accessibilityLabel={inputLabel} value={value} onChangeText={onChange} onBlur={onBlur}
          keyboardType="decimal-pad" editable={!disabled} maxLength={maxLength} selectTextOnFocus
          style={[styles.value, { fontFamily: font.semibold, color: c.text, textAlign: "right", minHeight: 48 }]} />
        <Text style={type.small}>g</Text>
      </View>
      <IconButton label={"Thêm " + label} soft disabled={disabled || grams >= max} onPress={() => adjust(10)}>
        <Plus size={20} color={c.text} />
      </IconButton>
    </View>
  );
}

export function Stepper({ label, value, onChange, min, max, step = 1, disabled, unit = "", large }: {
  label: string; value: number; onChange: (amount: number) => void; min: number; max: number;
  step?: number; disabled?: boolean; unit?: string; large?: boolean;
}) {
  const c = useTheme();
  return (
    <View style={[styles.stepper, large && { gap: 8 }]}>
      <IconButton label={"Giảm " + label} soft disabled={disabled || value <= min}
        onPress={() => onChange(Math.max(min, value - step))}>
        <Minus size={20} color={c.text} />
      </IconButton>
      <Text accessibilityLiveRegion="polite" style={[large ? styles.largeValue : type.label, { textAlign: "center", color: c.text }]}>
        {value}{unit}
      </Text>
      <IconButton label={"Tăng " + label} soft disabled={disabled || value >= max}
        onPress={() => onChange(Math.min(max, value + step))}>
        <Plus size={20} color={c.text} />
      </IconButton>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 4, maxWidth: "100%" },
  input: {
    flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, borderRadius: 14,
    paddingHorizontal: 16, borderWidth: 1.5,
  },
  value: { fontFamily: font.regular, fontSize: 16, flex: 1, minWidth: 0, paddingHorizontal: 0, paddingVertical: 10 },
  multi: { minHeight: 96, textAlignVertical: "top" },
  chip: {
    maxWidth: "100%", minWidth: size.touch, minHeight: size.touch, alignItems: "center", justifyContent: "center",
    paddingHorizontal: 16, paddingVertical: 6, borderRadius: 24,
  },
  choice: { fontFamily: font.semibold, fontSize: 14, lineHeight: 20, textAlign: "center", flexShrink: 1 },
  segments: { flexDirection: "row", borderRadius: 14, padding: 4 },
  segment: { justifyContent: "center", alignItems: "center", borderRadius: 11, minHeight: size.touch, padding: 6 },
  grams: { flexDirection: "row", gap: 5, alignItems: "center", borderWidth: 1, borderRadius: 12, paddingHorizontal: 8 },
  largeValue: { fontFamily: font.display, fontSize: 24, lineHeight: 32, minWidth: 52, flexShrink: 1 },
  stepper: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12, justifyContent: "space-between" },
});
