import type { ExerciseDetail } from "@htcoaching/contracts";
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import ArrowLeft from "lucide-react-native/icons/arrow-left";
import ClipboardPlus from "lucide-react-native/icons/clipboard-plus";
import Dumbbell from "lucide-react-native/icons/dumbbell";
import Star from "lucide-react-native/icons/star";
import { useRef, useState, type ReactNode } from "react";
import { Linking, Pressable, StyleSheet, View } from "react-native";
import { type, useTheme } from "../src/theme";
import { CatalogImage, readable, ReadStatus, sessionRead } from "../src/ui/Catalog";
import { useCatalog } from "../src/ui/CatalogAccess";
import { CatalogReviews } from "../src/ui/CatalogReviews";
import { Action, Notice, Page, Skeleton } from "../src/ui/controls";
import { Header, IconButton, Sheet } from "../src/ui/Surfaces";
import { Text } from "../src/ui/Text";
import { useOffline } from "../src/ui/useOffline";
import { Difficulty } from "../src/workouts/ExerciseMedia";
import { muscleLabel } from "../src/workouts/labels";

function Video({ url }: { url: string }) {
  const opening = useRef(false);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const offline = useOffline();
  async function play() {
    if (opening.current || offline) return;
    opening.current = true;
    setError(false);
    setBusy(true);
    try {
      await Linking.openURL(url);
    } catch {
      setError(true);
    } finally {
      opening.current = false;
      setBusy(false);
    }
  }
  return (
    <View style={{ gap: 8 }}>
      {offline && <Notice tone="offline">Kết nối mạng để xem video hướng dẫn.</Notice>}
      {error && !offline && <Notice>Không mở được video. Vui lòng thử lại.</Notice>}
      <Action label={error ? "Thử lại video" : "Xem video hướng dẫn"} busy={busy} disabled={offline}
        onPress={play} tone="primary" />
    </View>
  );
}

function ExerciseSteps({ steps }: { steps: ExerciseDetail["instructions"] }) {
  const c = useTheme();
  const [selected, setSelected] = useState<number>();
  if (!steps.length) return <Text style={type.body}>Chưa có hướng dẫn từng bước.</Text>;
  return (
    <View>
      <Text style={[type.title, { marginBottom: 8 }]} accessibilityRole="header">Cách tập</Text>
      <View style={{ gap: 16 }}>
        {steps.map((item, index) => {
          const active = index === selected;
          const label = "Bước " + (index + 1);
          return (
            <Pressable key={index} accessibilityRole="button" accessibilityLabel={label + ", " + item.title}
              accessibilityHint={item.description} accessibilityState={{ selected: active }}
              onPress={() => setSelected(active ? undefined : index)} style={styles.step}>
              <Text style={[type.title, styles.number, { color: c.primary }]}>{index + 1}</Text>
              <View style={{ flex: 1 }}>
                {active && (
                  <Text accessibilityLiveRegion="polite" style={[type.label, { color: c.pressed }]}>
                    {label} / {steps.length}{item.title ? ": " + item.title : ""}
                  </Text>
                )}
                <Text style={[type.body, { fontSize: 16, lineHeight: 24 }]}>
                  {item.description || item.title || "Hướng dẫn cho bước này đang được cập nhật."}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function ExerciseInfo({ item, rating }: { item: ExerciseDetail; rating?: ReactNode }) {
  const c = useTheme();
  const difficulty = item.technicalDifficultyRating;
  return (
    <>
      <View>
        <Text style={[type.screen, { fontSize: 30, lineHeight: 40 }]} accessibilityRole="header">{item.name}</Text>
        {!!item.muscleGroup && <Text style={[type.body, { color: c.secondary }]}>{muscleLabel(item.muscleGroup)}</Text>}
        {!!item.description && <Text style={[type.body, { color: c.secondary }]}>{item.description.replace(/ (\S+)$/, "\u00a0$1")}</Text>}
      </View>
      <View style={styles.stats}>
        <Sheet style={styles.stat}>
          <Text style={type.small}>Độ phức tạp</Text>
          {difficulty ? (
            <View style={styles.line}>
              <Difficulty value={difficulty} />
              <Text style={type.label}>{difficulty}/5</Text>
            </View>
          ) : <Text style={type.body}>Chưa đánh giá độ phức tạp</Text>}
        </Sheet>
        {rating && <Sheet style={styles.stat}>{rating}</Sheet>}
      </View>
      <ExerciseSteps steps={item.instructions} />
      {item.videoUrl && <Video url={item.videoUrl} />}
    </>
  );
}

export default function ExerciseScreen() {
  const c = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { workouts, cacheKey, mode } = useCatalog();
  const query = useQuery({
    ...sessionRead, queryKey: ["exercise", cacheKey, id], queryFn: () => workouts.exercise(id),
  });
  const item = readable(query);
  const status = <ReadStatus query={query} loading="Đang tải hướng dẫn…" errorTitle="Chưa tải được hướng dẫn" />;
  if (!item) return (
    <Page tab edge>
      {query.isPending ? (
        <View style={[styles.cover, { backgroundColor: c.surface }]}>
          <Skeleton height={312} width={248} />
          <View style={styles.actions}><Back /></View>
        </View>
      ) : <Header title="Hướng dẫn bài tập" />}
      <View style={styles.body}>{status}</View>
    </Page>
  );
  return (
    <Page tab edge refreshing={query.isRefetching} onRefresh={() => query.refetch()}>
      {/* Ảnh minh họa có nền trắng sẵn nên phần viền cũng để trắng ở cả hai nền. */}
      <View style={[styles.cover, { backgroundColor: item.imageUrl ? c.white : c.surface }]}>
        <CatalogImage uri={item.imageUrl} style={styles.photo} contentFit="contain"
          accessibilityLabel={"Minh họa " + item.name} fallback={<Dumbbell color={c.secondary} size={76} />} />
        <View style={styles.actions}>
          <Back />
          <IconButton label="Thêm vào lịch tập PDF" soft onPress={() => router.push({
            pathname: "/workout-planner", params: { exerciseId: item.id },
          })}>
            <ClipboardPlus size={22} color={c.text} />
          </IconButton>
        </View>
      </View>
      <View key={item.id} style={styles.body}>
        {query.error && status}
        {mode === "public" ? <ExerciseInfo item={item} /> : (
          <CatalogReviews target="exercises" id={item.id}>
            {(summary, loading) => (
              <ExerciseInfo item={item} rating={(summary || loading) && (
                <>
                  <Text style={type.small}>Đánh giá</Text>
                  <View style={styles.line}>
                    {!summary ? <Skeleton height={14} width={112} /> : !summary.total ? <Text style={type.body}>Chưa có</Text> : (
                      <>
                        <Star size={17} color={c.fat} />
                        <Text style={[type.label, { fontSize: 15, flexShrink: 1 }]}>
                          {summary.averageRating.toLocaleString("vi-VN")} từ {summary.total} người
                        </Text>
                      </>
                    )}
                  </View>
                </>
              )} />
            )}
          </CatalogReviews>
        )}
      </View>
    </Page>
  );
}

function Back() {
  const c = useTheme();
  return (
    <IconButton label="Quay lại" soft onPress={() => router.canGoBack() ? router.back() : router.replace("/exercises")}>
      <ArrowLeft size={24} color={c.text} />
    </IconButton>
  );
}

const styles = StyleSheet.create({
  cover: { height: 340, justifyContent: "center", alignItems: "center" },
  photo: { width: "100%", maxWidth: 312, height: 312 },
  actions: { position: "absolute", left: 12, right: 12, top: 20, flexDirection: "row", justifyContent: "space-between" },
  body: { flexGrow: 1, paddingTop: 22, paddingHorizontal: 20, gap: 20 },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  stat: { flexBasis: 158, flexGrow: 1, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14 },
  line: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8, minHeight: 24 },
  step: { flexDirection: "row", gap: 12, minHeight: 48, alignItems: "flex-start" },
  number: { minWidth: 28, fontSize: 24, lineHeight: 28 },
});
