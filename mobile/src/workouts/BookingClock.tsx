import Minus from "lucide-react-native/icons/minus";
import Plus from "lucide-react-native/icons/plus";
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, TextInput, View, useWindowDimensions } from "react-native";
import { maskTime } from "../coach/time";
import { size, type, useTheme } from "../theme";
import { Input } from "../ui/Inputs";
import { IconButton } from "../ui/Surfaces";
import { clockTime, conflict, minutes, startError, type Interval } from "./bookingTime";
import { Text } from "../ui/Text";

type Props = {
  day: string;
  now: number;
  times: Interval[];
  ready: boolean;
  loading: boolean;
  disabled: boolean;
  start: string;
  length: number;
  end: string;
  onStart: (value: string) => void;
  onEnd: (value: string) => void;
  onLength: (value: number) => void;
};

type StepProps = {
  title: string;
  afterLegend?: boolean;
  less: string;
  more: string;
  down?: () => void;
  up?: () => void;
  children: ReactNode;
};

function TimeStep({ title, afterLegend, less, more, down, up, children }: StepProps) {
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  return (
    <View style={[styles.step, afterLegend && { paddingTop: 4 }]}>
      <Text style={[type.label, { flexGrow: 1 }]}>{title}</Text>
      <View style={[styles.adjust, width / fontScale < 350 && { width: "100%" }]}>
        <IconButton label={less} soft disabled={!down} onPress={() => down?.()}>
          <Minus size={20} color={down ? c.text : c.secondary} />
        </IconButton>
        {children}
        <IconButton label={more} soft disabled={!up} onPress={() => up?.()}>
          <Plus size={20} color={up ? c.text : c.secondary} />
        </IconButton>
      </View>
    </View>
  );
}

const hours = Array.from({ length: 16 }, (_, index) => (index + 6) * 60);

export function BookingClock({
  day, times, ready, loading, disabled, now, start, length, end, onStart, onLength, onEnd,
}: Props) {
  const c = useTheme();
  const [manual, setManual] = useState(false);
  const { width, fontScale } = useWindowDimensions();
  const [hourWidth, setHourWidth] = useState(46);
  const [showRanges, setShowRanges] = useState(false);
  const columns = (Math.min(width, size.content) - 64) / 4 >= Math.max(hourWidth, 46 * fontScale) + 8 ? 4 : 2;
  const numeric = minutes(start);
  const valid = /^([01]\d|2[0-3]):(00|15|30|45)$/.test(start);
  const canStep = !disabled && valid;
  const ranges = times.map(time => time.startTime + " đến " + time.endTime).join(", ");

  return (
    <View>
      <Text style={[type.heading, { marginBottom: 9 }]} accessibilityRole="header">Giờ bắt đầu</Text>
      <View style={styles.grid}>
        {hours.map(value => {
          const time = clockTime(value);
          const taken = !!conflict(times, value, 1);
          const expired = !!startError(day, time, now);
          const locked = !ready || disabled || taken || expired;
          const active = time === start && !locked;
          const tint = active ? c.onPicked : locked ? c.secondary : c.text;
          return (
            <Pressable key={time} accessibilityRole="button" accessibilityLabel={time}
              accessibilityHint={taken ? "HLV đã có lịch" : undefined}
              accessibilityState={{ disabled: locked, selected: active }} disabled={locked}
              onPress={() => onStart(time)} style={[styles.time, { flexBasis: columns === 4 ? "22%" : "46%",
                backgroundColor: active ? c.picked : taken ? "transparent" : c.muted }]}>
              <Text style={[taken ? type.body : type.label, { color: tint, fontSize: 16,
                textDecorationLine: taken ? "line-through" : "none", opacity: expired && !taken ? 0.6 : 1 }]}
                onLayout={value === 360 ? event => setHourWidth(event.nativeEvent.layout.width) : undefined}>
                {time}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {ready && times.length > 1 ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Xem các khoảng giờ bận"
          accessibilityState={{ expanded: showRanges }} onPress={() => setShowRanges(!showRanges)}
          style={{ minHeight: 48, paddingVertical: 8 }}>
          <Text style={type.small}>{showRanges ? "HLV bận " + ranges + "." : "Giờ gạch ngang là HLV đã có lịch."}</Text>
        </Pressable>
      ) : (
        <Text style={[type.small, { marginTop: 8, marginBottom: 8 }]} accessibilityLiveRegion="polite">
          {loading ? "Đang kiểm tra giờ bận…" : !ready ? "Chưa xác định được giờ bận." :
            times.length ? "HLV bận " + ranges + "." : "HLV chưa có lịch bận trong ngày."}
        </Text>
      )}
      <TimeStep title="Chỉnh giờ" afterLegend={ready && times.length > 1} less="Sớm hơn 15 phút" more="Muộn hơn 15 phút"
        down={canStep && numeric > 0 ? () => onStart(clockTime(numeric - 15)) : undefined}
        up={canStep && numeric < 1425 ? () => onStart(clockTime(numeric + 15)) : undefined}>
        <TextInput accessibilityLabel="Giờ bắt đầu" value={start} onChangeText={value => onStart(maskTime(value, ":"))}
          style={[styles.value, { color: c.text, width: Math.max(96, 72 * fontScale, hourWidth * 1.5), minHeight: Math.max(48, 32 * fontScale) }]} editable={!disabled}
          keyboardType="number-pad" maxLength={5} />
      </TimeStep>
      <View style={{ height: 1, backgroundColor: c.border }} />
      <TimeStep title="Thời lượng" less="Ngắn hơn 15 phút" more="Dài hơn 15 phút"
        down={canStep && length > 15 ? () => onLength(length - 15) : undefined}
        up={canStep && length < 240 && numeric + length < 1440 ? () => onLength(length + 15) : undefined}>
        <Pressable accessibilityRole="button" accessibilityLabel="Chỉnh giờ kết thúc" disabled={disabled}
          accessibilityState={{ expanded: manual }} onPress={() => setManual(!manual)}
          style={{ minHeight: 48, minWidth: 96, flexShrink: 1, justifyContent: "center" }}>
          <Text style={[styles.value, { color: c.text, textAlignVertical: "center", minHeight: 0 }]}>
            {length} phút
          </Text>
        </Pressable>
      </TimeStep>
      {manual && (
        <Input label="Giờ kết thúc" value={end} maxLength={5} keyboardType="number-pad" editable={!disabled}
          onChangeText={value => onEnd(maskTime(value, ":"))} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", columnGap: 8, rowGap: 6 },
  time: { flexGrow: 1, justifyContent: "center", alignItems: "center", minHeight: 48, paddingHorizontal: 4, borderRadius: 13 },
  step: { paddingVertical: 13, flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
  adjust: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, maxWidth: "100%" },
  value: { ...type.title, fontSize: 24, lineHeight: 32, minHeight: 48, textAlign: "center", padding: 0 },
});
