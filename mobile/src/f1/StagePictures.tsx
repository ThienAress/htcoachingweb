import type { F1StagePhotoKind, F1StagePhotos, F1StagePhotoView } from "@htcoaching/contracts";
import Camera from "lucide-react-native/icons/camera";
import Sparkles from "lucide-react-native/icons/sparkles";
import User from "lucide-react-native/icons/user";
import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { MealPhoto } from "../meals/MealPhoto";
import { type, useTheme } from "../theme";
import { Action } from "../ui/controls";
import { shortDate } from "../ui/dates";
import { Segments } from "../ui/Inputs";
import { amount } from "../ui/Nutrition";
import { Text } from "../ui/Text";
import { TimeWarning } from "../workouts/TimeWarning";

type Photos = { id: string; state: F1StagePhotos };
export const viewNames = { front: "Mặt trước", side: "Mặt bên" } as const;
const views = ["front", "side"] as const;

function Figure({ title, hint, children, action }: { title: string; hint?: string; children: ReactNode; action?: ReactNode }) {
  const c = useTheme();
  return (
    <View style={styles.figure}>
      <View style={[styles.picture, { backgroundColor: c.muted }]}>{children}</View>
      <View>
        <Text style={[type.label, { color: c.text }]}>{title}</Text>
        {!!hint && <Text style={type.small}>{hint}</Text>}
      </View>
      {action}
    </View>
  );
}

/** Ảnh lưu riêng tư. App chỉ nhận đường dẫn tạm và không ghi ảnh xuống máy. */
function Picture({ id, stage, photo, mark, label }: { id: string; stage: number; photo: F1StagePhotoKind; mark: string; label: string }) {
  const { profile, session: { f1Customers } } = useMember();
  return (
    <MealPhoto cover key={mark} id={mark} label={label}
      source={{ key: ["f1-customers", profile.id, id, "stage-photo", mark], load: () => f1Customers.stagePhoto(id, stage, photo) }} />
  );
}

export function CurrentPhotos({ id, state: { stage, photos }, busy, disabled, change }: Photos & {
  busy?: F1StagePhotoView; disabled: boolean; change: (view: F1StagePhotoView) => void;
}) {
  const c = useTheme();
  return (
    <View style={{ gap: 10 }}>
      <View>
        <Text accessibilityRole="header" style={[type.title, { color: c.text }]}>Ảnh hiện tại</Text>
        <Text style={[type.body, { color: c.secondary }]}>Chụp lại đầu mỗi giai đoạn để so sánh cho đúng.</Text>
      </View>
      <View style={styles.pair}>
        {views.map(view => {
          const photo = photos[view];
          const name = viewNames[view];
          const label = photo ? "Đổi ảnh" : "Thêm ảnh";
          return (
            <Figure key={view} title={name} hint={photo ? "Chụp " + shortDate.format(new Date(photo.createdAt)) : "Chưa có ảnh"} action={(
              <Action small label={label} accessibilityLabel={label + " " + name.toLowerCase()} busy={busy === view} disabled={disabled}
                icon={<Camera size={18} color={disabled ? c.secondary : c.text} />} style={styles.change} onPress={() => change(view)} />
            )}>
              {photo ? <Picture id={id} stage={stage} photo={view} mark={photo.id} label={name.toLowerCase() + " hiện tại"} />
                : <View aria-hidden style={styles.empty}><User size={48} color={c.secondary} /></View>}
            </Figure>
          );
        })}
      </View>
    </View>
  );
}

export function Drawing() {
  const c = useTheme();
  return (
    <>
      <Text accessibilityLiveRegion="polite" style={[type.body, { color: c.text }]}>
        Đang tạo ảnh, có thể mất vài phút. Bạn cứ rời màn này, ảnh tự lưu vào hồ sơ khi xong.
      </Text>
      <View accessibilityState={{ busy: true }} style={styles.pair}>
        {views.map(view => <Figure key={view} title={viewNames[view]}><View aria-hidden style={styles.empty}><Sparkles size={28} color={c.secondary} /></View></Figure>)}
      </View>
    </>
  );
}

const numbers = ({ weightKg, waistCm }: F1StagePhotos["now"]) =>
  [weightKg !== null && amount(weightKg) + " kg", waistCm !== null && "eo " + amount(waistCm) + " cm"].filter(Boolean).join(", ");

/** Ảnh hiện tại cạnh ảnh AI vẽ. Lời nhắc chỉ để tham khảo luôn đi kèm để khách không hiểu là cam kết. */
export function Comparison({ id, state: { stage, photos, projection, weeks, now, expected } }: Photos) {
  const c = useTheme();
  const [view, setView] = useState<F1StagePhotoView>("front");
  const name = viewNames[view].toLowerCase();
  const photo = photos[view];
  const drawn = projection[view];
  return (
    <>
      <Segments label="Góc chụp" value={view} onChange={setView} options={views.map(key => [key, viewNames[key]] as const)} />
      <View style={styles.pair}>
        <Figure title="Hiện tại" hint={numbers(now)}>
          {photo ? <Picture id={id} stage={stage} photo={view} mark={photo.id} label={name + " hiện tại"} />
            : <View aria-hidden style={styles.empty}><User size={48} color={c.secondary} /></View>}
        </Figure>
        <Figure title={"Dự đoán sau " + amount(weeks) + " tuần"} hint={numbers(expected)}>
          {drawn && <Picture id={id} stage={stage} photo={view === "front" ? "projected-front" : "projected-side"} mark={drawn} label={name + " dự đoán"} />}
        </Figure>
      </View>
      <TimeWarning>Ảnh do AI vẽ, chỉ để tham khảo, không phải cam kết kết quả.</TimeWarning>
    </>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  figure: { flex: 1, gap: 8 },
  picture: { aspectRatio: 169 / 220, borderRadius: 20, overflow: "hidden" },
  empty: { flex: 1, alignItems: "center", justifyContent: "center" },
  change: { width: "100%", paddingHorizontal: 8 },
});
