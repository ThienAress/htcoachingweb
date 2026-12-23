import type { TrainingBooking } from "@htcoaching/contracts";
import { View, useWindowDimensions } from "react-native";
import { type, useTheme } from "../theme";
import { Action, Notice } from "../ui/controls";
import { dateTime } from "../ui/dates";
import { BottomSheet } from "../ui/Surfaces";
import { BookingSummary } from "./BookingSummary";
import { exerciseType } from "./labels";
import { Text } from "../ui/Text";

type Props = {
  item: TrainingBooking;
  confirm: boolean;
  busy: boolean;
  disabled: boolean;
  message?: string;
  onClose: () => void;
  onEdit: () => void;
  onCancel: () => void;
  onSave: () => void;
};

export function BookingActions({ item, confirm, busy, disabled, message, onClose, onEdit, onCancel, onSave }: Props) {
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  return (
    <BottomSheet label="Buổi tập đã đặt" backdropColor={c.shade} close={onClose}>
      <BookingSummary slot={item} trainer={item.trainerName} />
      {!item.canCancel && <Text style={type.label}>{exerciseType(item.exerciseType)}</Text>}
      {!!item.notes && (
        <View style={{ backgroundColor: c.muted, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 16 }}>
          <Text style={type.small}>{item.canCancel ? "Ghi chú của bạn" : "Ghi chú"}</Text>
          <Text style={type.body}>{item.notes}</Text>
        </View>
      )}
      {item.lastEditAt && <Text style={type.small}>Lần đổi gần nhất: {dateTime.format(new Date(item.lastEditAt))}</Text>}
      {!!message && <Notice>{message}</Notice>}
      {!item.canCancel ? (
        <Action label="Xong" big onPress={onClose} />
      ) : confirm ? (
        <View style={{ marginTop: 4 }}>
          <Text style={type.heading}>Hủy buổi này?</Text>
          <Text style={[type.body, { color: c.secondary, marginBottom: 16 }]}>HLV sẽ thấy giờ này trống trở lại.</Text>
          <View style={{ flexDirection: width / fontScale < 320 ? "column" : "row", flexWrap: "wrap", gap: 12 }}>
            <Action label="Giữ buổi" big style={{ flexGrow: 1, width: "auto", minWidth: "45%" }}
              disabled={busy} onPress={onClose} />
            <Action label="Hủy buổi" accessibilityLabel="Xác nhận hủy lịch" big tone="primary" disabled={disabled} busy={busy}
              style={{ flexGrow: 1, width: "auto", minWidth: "45%", backgroundColor: c.danger }} onPress={onSave} />
          </View>
        </View>
      ) : (
        <View style={{ gap: 8, marginTop: 4 }}>
          <Action label="Đổi giờ" big tone="primary" disabled={disabled || !item.canEdit} onPress={onEdit} />
          <Action label="Hủy buổi này" big tone="danger" style={{ backgroundColor: c.muted }} disabled={disabled} onPress={onCancel} />
          <Text style={[type.small, { marginTop: 4, textAlign: "center" }]}>Đổi giờ được một lần trong 24 giờ.</Text>
        </View>
      )}
    </BottomSheet>
  );
}
