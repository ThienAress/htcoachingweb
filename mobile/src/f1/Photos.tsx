import type { F1PhotoView, F1Photos } from "@htcoaching/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Camera from "lucide-react-native/icons/camera";
import ImageIcon from "lucide-react-native/icons/image";
import Trash2 from "lucide-react-native/icons/trash-2";
import User from "lucide-react-native/icons/user";
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { ConfirmSheet } from "../coach/ConfirmSheet";
import { useMealAccessError } from "../coach/mealAccess";
import { MealPhoto } from "../meals/MealPhoto";
import { pickPhoto, removeTemporary } from "../meals/pickPhoto";
import { type, useTheme } from "../theme";
import { Action, Notice, Page } from "../ui/controls";
import { shortDate } from "../ui/dates";
import { QueryContent } from "../ui/QueryContent";
import { Header, IconButton, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { useOffline } from "../ui/useOffline";
import { TimeWarning } from "../workouts/TimeWarning";
import { useF1Read } from "./queries";

const views: readonly (readonly [F1PhotoView, string])[] = [["front", "mặt trước"], ["back", "mặt sau"], ["side", "mặt bên"]];
type Change = { view: F1PhotoView; source?: "camera" | "library" };

/** Ảnh lưu riêng tư. App chỉ nhận đường dẫn tạm và không ghi ảnh xuống máy. */
export function Photos({ id, close }: { id: string; close: () => void }) {
  const c = useTheme();
  const { profile, session: { f1Customers } } = useMember();
  const cache = useQueryClient();
  const offline = useOffline();
  const query = useF1Read([id, "photos"], () => f1Customers.photos(id));
  const [deleting, setDeleting] = useState<F1PhotoView>();
  const [done, setDone] = useState("");
  const active = useRef(false);
  const change = useMutation({
    networkMode: "always",
    mutationFn: async ({ view, source }: Change) => {
      if (!source) return f1Customers.deletePhoto(id, view);
      const uri = await pickPhoto(source);
      if (!uri) return undefined;
      try {
        return await f1Customers.savePhoto(id, view, uri);
      } finally {
        removeTemporary(uri);
      }
    },
    onSuccess: (state: F1Photos | undefined, { view, source }) => {
      if (!state) return;
      cache.setQueryData(["f1-customers", profile.id, id, "photos"], state);
      setDeleting(undefined);
      setDone((source ? "Đã lưu ảnh " : "Đã xóa ảnh ") + views.find(([key]) => key === view)![1] + ".");
    },
    onSettled: () => { active.current = false; },
  });
  useMealAccessError(change.error);
  const busy = change.isPending;
  const working = (view: F1PhotoView, source: Change["source"]) => busy && change.variables.view === view && change.variables.source === source;
  function run(next: Change) {
    if (active.current) return;
    active.current = true;
    setDone("");
    change.mutate(next);
  }
  return (
    <Page tab edge refreshing={query.isRefetching} onRefresh={() => { if (!busy) void query.refetch(); }}>
      <Header title="Ảnh tư thế" backLabel="Hồ sơ khách F1" onBack={() => { if (!busy) close(); }} />
      <Sheet one flat style={{ gap: 20 }}>
        <QueryContent query={query} loading="Đang tải ảnh tư thế…">
          {({ consented, photos }) => {
            const locked = busy || offline || !consented;
            return (
              <>
                {consented
                  ? <Text style={type.body}>Chụp toàn thân, đứng thẳng tự nhiên trước nền trống. Mỗi lần chụp nên giữ cùng khoảng cách.</Text>
                  : <TimeWarning>Khách chưa đồng ý lưu ảnh. Hỏi khách rồi bật ở bước Đồng ý của khảo sát.</TimeWarning>}
                {offline && <Notice tone="offline">Đang mất mạng. Hãy kết nối lại để thêm hoặc xóa ảnh.</Notice>}
                {!!done && <Notice success>{done}</Notice>}
                {change.error && !deleting && <Notice>{userMessage(change.error, "Không đọc được ảnh. Hãy chọn lại ảnh khác.")}</Notice>}
                {views.map(([view, name]) => {
                  const photo = photos.find(item => item.view === view);
                  return (
                    <View key={view} style={[styles.card, { borderColor: c.border }]}>
                      {photo ? (
                        <MealPhoto tile key={photo.id} id={photo.id} label={name}
                          source={{ key: ["f1-customers", profile.id, id, "photo", photo.id], load: () => f1Customers.photo(id, view) }} />
                      ) : (
                        <View aria-hidden style={[styles.empty, { backgroundColor: c.muted }]}><User size={36} color={c.secondary} /></View>
                      )}
                      <View style={styles.side}>
                        <View style={styles.top}>
                          <Text accessibilityRole="header" style={[type.heading, { flex: 1, color: c.text }]}>{name[0]!.toUpperCase() + name.slice(1)}</Text>
                          {photo && (
                            <IconButton label={"Xóa ảnh " + name} disabled={busy || offline} onPress={() => { change.reset(); setDeleting(view); }}>
                              <Trash2 size={20} color={c.danger} />
                            </IconButton>
                          )}
                        </View>
                        <Text style={type.small}>{photo ? "Lưu ngày " + shortDate.format(new Date(photo.createdAt)) : "Chưa có ảnh"}</Text>
                        <View style={styles.actions}>
                          <Action small label="Chụp" accessibilityLabel={"Chụp ảnh " + name} busy={working(view, "camera")} disabled={locked}
                            style={styles.action} icon={<Camera size={18} color={locked ? c.secondary : c.text} />}
                            onPress={() => run({ view, source: "camera" })} />
                          <Action small label="Chọn ảnh" accessibilityLabel={"Chọn ảnh " + name + " từ thư viện"} busy={working(view, "library")} disabled={locked}
                            style={styles.action} icon={<ImageIcon size={18} color={locked ? c.secondary : c.text} />}
                            onPress={() => run({ view, source: "library" })} />
                        </View>
                      </View>
                    </View>
                  );
                })}
                <Text style={type.small}>Ảnh lưu riêng tư trong hồ sơ khách. Mỗi góc giữ một ảnh, ảnh mới thay ảnh cũ.</Text>
                {deleting && (
                  <ConfirmSheet title={"Xóa ảnh " + views.find(([key]) => key === deleting)![1] + "?"} confirm="Xóa ảnh" cancel="Giữ lại" danger busy={busy}
                    text="Ảnh bị xóa khỏi hồ sơ khách, cả trên web, và không khôi phục được." error={change.error ? userMessage(change.error) : undefined}
                    close={() => setDeleting(undefined)} onConfirm={() => run({ view: deleting })} />
                )}
              </>
            );
          }}
        </QueryContent>
      </Sheet>
    </Page>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", gap: 14, borderRadius: 22, borderWidth: 1, padding: 14, alignItems: "center" },
  empty: { width: 104, height: 104, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  side: { flex: 1, gap: 6 },
  top: { flexDirection: "row", alignItems: "center", gap: 8 },
  actions: { marginTop: 4, flexDirection: "row", flexWrap: "wrap", gap: 8 },
  action: { flexGrow: 1 },
});
