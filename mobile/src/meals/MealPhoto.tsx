import type { MealPhotoLink } from "@htcoaching/contracts";
import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import RotateCw from "lucide-react-native/icons/rotate-cw";
import X from "lucide-react-native/icons/x";
import { useState } from "react";
import { ActivityIndicator, Modal, Pressable, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ApiError } from "../api/client";
import { useMember } from "../auth/member";
import { useMealAccessError } from "../coach/mealAccess";
import { radius, size, space, type, useTheme } from "../theme";
import { Action, Loading } from "../ui/controls";
import { Text } from "../ui/Text";

type PhotoProps = {
  cover?: boolean; tile?: boolean; id: string; label: string; coachJournalId?: string; coachClientId?: string;
  /** Ảnh riêng tư ngoài nhật ký ăn: khóa bộ nhớ đệm và cách lấy đường dẫn tạm. */
  source?: { key: string[]; load: () => Promise<MealPhotoLink> };
};

export function MealPhoto({ cover, tile, id, label, coachJournalId, coachClientId, source }: PhotoProps) {
  const { session, profile } = useMember();
  const c = useTheme();
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retried, setRetried] = useState(false);
  function loadPhoto() {
    if (source) return source.load();
    if (!coachJournalId) return session.meals.link(id);
    if (coachClientId) return session.coachClients.link(coachClientId, coachJournalId, id);
    return session.coachMeals.link(coachJournalId, id);
  }
  const link = useQuery({
    queryKey: source ? source.key : coachClientId ? ["coach-clients", profile.id, coachClientId, "photo", coachJournalId, id]
      : coachJournalId ? ["coach-meals", profile.id, coachJournalId, "photo", id] : ["meal-photo", profile.id, id],
    queryFn: loadPhoto,
    staleTime: 270_000,
    gcTime: 0,
    refetchInterval: open ? 270_000 : false,
  });
  useMealAccessError(link.error, coachClientId ? undefined : coachJournalId, coachClientId);
  function renew() {
    if (link.isFetching) return;
    if (retried) setFailed(true);
    else {
      setRetried(true);
      void link.refetch();
    }
  }
  function retry() {
    setFailed(false);
    setRetried(false);
    void link.refetch();
  }
  function photo(large: boolean) {
    const small = tile && !large;
    if (small && (link.isFetching || link.isPending)) return (
      <View style={[styles.tile, styles.state, { backgroundColor: c.muted }]} accessible accessibilityLabel="Đang tải ảnh…"><ActivityIndicator color={c.primary} /></View>
    );
    if (link.isFetching || link.isPending) return <Loading label="Đang tải ảnh…" />;
    if (link.error instanceof ApiError && link.error.status === 404) {
      const gone = <Text style={[type.small, small && styles.center]}>{coachJournalId || source ? "Ảnh không còn khả dụng." : "Ảnh đã bị xóa"}</Text>;
      return small ? <View style={[styles.tile, styles.state, { backgroundColor: c.muted }]}>{gone}</View> : gone;
    }
    if (small && (link.isError || failed)) return (
      <Pressable accessibilityRole="button" accessibilityLabel="Thử tải lại ảnh" onPress={retry} style={[styles.tile, styles.state, { backgroundColor: c.muted }]}>
        <RotateCw size={20} color={c.text} />
        <Text style={[type.small, styles.center]}>Không tải được ảnh</Text>
      </Pressable>
    );
    if (link.isError || failed) return (
      <View style={[styles.problem, cover && styles.middle]}>
        <Text style={[type.small, cover && styles.center]}>Không tải được ảnh</Text>
        <Action label="Thử tải lại ảnh" onPress={retry} />
      </View>
    );
    return (
      <Image accessible accessibilityLabel={"Ảnh " + label} style={large ? styles.full : cover ? styles.cover : [styles.thumb, { backgroundColor: c.muted }, tile && styles.tile]}
        contentFit={large ? "contain" : "cover"} cachePolicy="memory" source={{ uri: link.data.url }}
        recyclingKey={id} onError={renew} onLoad={() => setRetried(false)} />
    );
  }
  return (
    <>
      {link.data && !failed && !link.isError && !link.isFetching ? (
        <Pressable style={cover && styles.cover} accessibilityRole="button" accessibilityLabel={"Xem ảnh " + label} onPress={() => {
          if (Date.now() - link.dataUpdatedAt >= 270_000) retry();
          setOpen(true);
        }}>
          {photo(false)}
        </Pressable>
      ) : photo(false)}
      <Modal visible={open} animationType="fade" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={[styles.viewer, { backgroundColor: c.bg }]}>
          <View style={styles.content}>
            <View style={styles.top}>
              <Text accessibilityRole="header" style={[type.heading, styles.name]}>{label.slice(0, 1).toUpperCase() + label.slice(1)}</Text>
              <Action label="Đóng" accessibilityLabel="Đóng ảnh" onPress={() => setOpen(false)}
                icon={<X color={c.text} size={20} />} />
            </View>
            {open && photo(true)}
          </View>
        </SafeAreaView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  viewer: { flex: 1, padding: space.lg },
  content: { flex: 1, width: "100%", maxWidth: 620, alignSelf: "center", gap: space.lg },
  top: { flexDirection: "row", alignItems: "center", gap: space.sm },
  name: { flex: 1 },
  full: { flex: 1, width: "100%" },
  cover: { width: "100%", height: "100%" },
  tile: { width: 104, height: 104, borderRadius: 18 },
  state: { alignItems: "center", justifyContent: "center", gap: 6, padding: 8 },
  center: { textAlign: "center" },
  thumb: { width: size.thumb, height: size.thumb, borderRadius: radius.md },
  middle: { flex: 1, maxWidth: "100%", alignItems: "center", justifyContent: "center" },
  problem: { maxWidth: 130, gap: space.sm, padding: space.sm },
});
