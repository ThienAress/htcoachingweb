import { useRef, useState, type ComponentRef } from "react";
import { StyleSheet, TextInput, useWindowDimensions, View } from "react-native";
import { invalidNumber, rangeMessage } from "../journal/numbers";
import { BodyFigure, regions, type Region } from "../progress/BodyRegions";
import { font, type, useTheme } from "../theme";
import { Text } from "../ui/Text";
import { measureFields, measureLimits, type Kind, type MeasureValues } from "./measureWork";

type Segments = MeasureValues["segments"];
type Props = { kind: Kind; segments: Segments; disabled: boolean; change: (segments: Segments) => void };

/** Nhập theo vùng như trên phiếu đo. Hình bên trái tô vùng đang nhập, chạm vào hình thì nhảy tới ô của vùng đó. */
export function RegionInputs({ kind, segments, disabled, change }: Props) {
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const [selected, select] = useState<Region>("leftArm");
  const inputs = useRef<Partial<Record<Region, ComponentRef<typeof TextInput> | null>>>({});
  const fields = measureFields[kind];
  const cells = [
    { field: fields.kg, unit: "kg", spoken: "kg", limits: measureLimits.kg },
    { field: fields.percent, unit: "%", spoken: "% tham chiếu", limits: measureLimits.percent },
  ];
  return (
    <View style={styles.figure}>
      {width / fontScale >= 340 && (
        <BodyFigure selected={selected} width={width >= 600 ? 180 : 92} height={width >= 600 ? 330 : 170}
          onSelect={region => { select(region); if (!disabled) inputs.current[region]?.focus(); }} />
      )}
      <View style={styles.rows}>
        {regions.map(([region, label]) => {
          const wrong = cells.find(({ field, limits }) => invalidNumber(segments[region][field], limits));
          return (
            <View key={region} style={{ gap: 4 }}>
              <Text style={[type.label, { color: c.text }]}>{label}</Text>
              <View style={styles.cells}>
                {cells.map(({ field, unit, spoken, limits }, index) => {
                  const value = segments[region][field];
                  const invalid = invalidNumber(value, limits);
                  return (
                    <View key={field} style={[styles.cell, { backgroundColor: c.muted, borderColor: invalid ? c.danger : value ? c.brand : c.strongBorder }]}>
                      <TextInput ref={index ? undefined : input => { inputs.current[region] = input; }}
                        accessibilityLabel={fields.name + " " + label.toLowerCase() + " (" + spoken + ")"} value={value}
                        editable={!disabled} maxLength={8} selectTextOnFocus keyboardType="decimal-pad" placeholder="Nhập"
                        placeholderTextColor={c.secondary} onFocus={() => select(region)}
                        onChangeText={text => change({ ...segments, [region]: { ...segments[region], [field]: text } })}
                        style={[styles.value, { color: c.text, minHeight: 48 * Math.max(1, fontScale) }]} />
                      <Text style={type.small}>{unit}</Text>
                    </View>
                  );
                })}
              </View>
              {wrong && (
                <Text style={[type.small, { color: c.danger }]} accessibilityRole="alert">{rangeMessage(wrong.limits)}</Text>
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  figure: { flexDirection: "row", alignItems: "center", gap: 16 },
  rows: { flex: 1, gap: 12 },
  cells: { flexDirection: "row", gap: 8 },
  cell: { flex: 1, flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 12, borderBottomWidth: 2, paddingHorizontal: 10 },
  value: { flex: 1, minWidth: 0, fontFamily: font.display, fontSize: 18, padding: 0 },
});
