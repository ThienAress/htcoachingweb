import Check from "lucide-react-native/icons/check";
import Repeat from "lucide-react-native/icons/repeat";
import X from "lucide-react-native/icons/x";
import { View } from "react-native";
import { light, type, useTheme } from "../theme";
import { Action, Notice } from "../ui/controls";
import { BottomSheet } from "../ui/Surfaces";
import { BookingSummary } from "./BookingSummary";
import { dayLabel, type Slot } from "./bookingTime";
import { trainerLabel } from "./labels";
import { Text } from "../ui/Text";

type Props = {
  slot: Slot;
  trainer: string;
  editing: boolean;
  busy: boolean;
  blocked: boolean;
  message?: string;
  back: () => void;
  submit: () => void;
};

export function ConfirmBooking({ slot, trainer, editing, busy, blocked, message, back, submit }: Props) {
  const c = useTheme();
  return (
    <BottomSheet label="Kiểm tra buổi tập" close={back} backdropColor={c.shade}>
      <Text style={type.title} accessibilityRole="header">{editing ? "Đổi sang buổi này?" : "Đặt buổi tập này?"}</Text>
      <View style={{ padding: 16, borderRadius: 20, backgroundColor: c.muted, marginTop: -4 }}>
        <BookingSummary slot={slot} trainer={trainer} />
      </View>
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
          <Repeat size={20} color={c.secondary} />
          <Text style={[type.body, { flex: 1 }]}>Đổi giờ được một lần trong 24 giờ.</Text>
        </View>
        <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
          <X size={20} color={c.secondary} />
          <Text style={[type.body, { flex: 1 }]}>Bận đột xuất thì hủy được trước giờ tập.</Text>
        </View>
      </View>
      {!!message && <Notice>{message}</Notice>}
      <View style={{ flexDirection: "row", gap: 12, flexWrap: "wrap", marginTop: 4 }}>
        <Action label="Xem lại" big style={{ width: "auto", flexGrow: 0, minWidth: 99 }}
          onPress={back} disabled={busy} />
        <Action label={editing ? "Đổi giờ" : "Đặt lịch"} accessibilityLabel={editing ? "Xác nhận đổi lịch" : "Xác nhận đặt lịch"}
          big tone="primary" style={{ width: "auto", flexGrow: 1, minWidth: 140 }} onPress={submit} disabled={blocked} busy={busy} />
      </View>
    </BottomSheet>
  );
}

export function BookingDone({ slot, trainer, back, another }: {
  slot: Slot; trainer: string; back: () => void; another: () => void;
}) {
  const c = useTheme();
  return (
    <BottomSheet label="Đặt lịch thành công" close={back} backdropColor={c.shade}>
      <View style={{ alignItems: "center" }}>
        <View style={{ backgroundColor: c.brand, width: 84, height: 84, borderRadius: 42, alignItems: "center",
          justifyContent: "center", marginVertical: 2 }}>
          <View style={{ width: 62, height: 62, borderRadius: 31, borderWidth: 4, borderColor: light.pressed,
            alignItems: "center", justifyContent: "center" }}>
            <Check size={42} color={c.ink} strokeWidth={3.5} />
          </View>
        </View>
        <Text style={[type.title, { fontSize: 28, lineHeight: 38, marginTop: 14 }]} accessibilityRole="header">
          Đã đặt lịch
        </Text>
        <Text style={[type.body, { textAlign: "center", fontSize: 16 }]}>
          {dayLabel(slot.occurrenceDateKey)}, {slot.startTime} đến {slot.endTime}
        </Text>
        <Text style={[type.body, { textAlign: "center", color: c.secondary }]}>
          {trainerLabel(trainer)} thấy lịch này ngay.
        </Text>
      </View>
      <View style={{ gap: 8, marginTop: 4 }}>
        <Action label="Xem lịch tập" big tone="primary" onPress={back} />
        <Action label="Đặt thêm buổi" big onPress={another} />
      </View>
    </BottomSheet>
  );
}
