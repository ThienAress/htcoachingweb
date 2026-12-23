import type { ReactNode } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { font, type, useTheme } from "../theme";
import { Chip, Input } from "../ui/Inputs";
import { Text } from "../ui/Text";
import type { Numeric } from "../journal/numbers";
import { numbers, type Form, type NumberKey } from "./form";

export function Problem({ children }: { children?: string }) {
  const c = useTheme();
  if (!children) return null;
  return <Text accessibilityRole="alert" style={[type.small, { color: c.danger }]}>{children}</Text>;
}

export function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  const c = useTheme();
  return (
    <View style={{ gap: 16 }}>
      <View>
        <Text accessibilityRole="header" style={[type.title, { color: c.text }]}>{title}</Text>
        {!!hint && <Text style={[type.body, { color: c.secondary }]}>{hint}</Text>}
      </View>
      {children}
    </View>
  );
}

type GridForm<K extends string> = {
  values: Record<K, string>; problems: Partial<Record<K, string>>; disabled: boolean; change: (part: Record<K, string>) => void;
};

/** Các ô số đứng cạnh nhau, tự xuống dòng khi màn hẹp hoặc chữ to. */
export function NumberGrid<K extends string>({ form: { values, problems, disabled, change }, fields, names, width = 132 }: {
  form: GridForm<K>; fields: Record<K, Numeric & { unit: string }>; names: readonly K[]; width?: number;
}) {
  const c = useTheme();
  const { fontScale } = useWindowDimensions();
  return (
    <View style={styles.fields}>
      {names.map(name => {
        const { label, unit, integer } = fields[name];
        const problem = problems[name];
        return (
          <View key={name} style={[styles.field, { flexBasis: width * fontScale }]}>
            <Text style={[type.small, { color: c.secondary }]}>{label}</Text>
            <Input hideLabel label={label + " (" + unit + ")"} value={values[name]} editable={!disabled} maxLength={6}
              keyboardType={integer ? "number-pad" : "decimal-pad"} onChangeText={value => change({ [name]: value } as Record<K, string>)}
              style={{ fontFamily: font.semibold }}
              trailing={<Text style={type.small}>{unit}</Text>}
              boxStyle={[{ paddingHorizontal: 12, gap: 4 }, !!problem && { borderColor: c.danger }]} />
            <Problem>{problem}</Problem>
          </View>
        );
      })}
    </View>
  );
}

export function NumberFields(props: { form: Form; names: readonly NumberKey[]; width?: number }) {
  return <NumberGrid<NumberKey> fields={numbers} {...props} />;
}

type Choice<T extends string> = { title: string; options: readonly (readonly [T, string])[]; disabled: boolean; problem?: string };

export function Choices<T extends string>({ title, options, value, onChange, disabled, problem }: Choice<T> & {
  value: string | null; onChange: (value: T) => void;
}) {
  const c = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <Text style={[type.label, { color: c.text }]}>{title}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={title} style={styles.chips}>
        {options.map(([key, label]) => (
          <Chip key={key} soft label={label} selected={value === key} disabled={disabled} onPress={() => onChange(key)} />
        ))}
      </View>
      <Problem>{problem}</Problem>
    </View>
  );
}

export function Marks<T extends string>({ title, options, value, onChange, disabled }: Choice<T> & {
  value: readonly T[]; onChange: (value: T[]) => void;
}) {
  const c = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <Text style={[type.label, { color: c.text }]}>{title}</Text>
      <View style={styles.chips}>
        {options.map(([key, label]) => {
          const selected = value.includes(key);
          return (
            <Chip key={key} soft multiple label={label} selected={selected} disabled={disabled}
              onPress={() => onChange(selected ? value.filter(item => item !== key) : [...value, key])} />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fields: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  field: { flexGrow: 1, flexShrink: 1, gap: 4 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
