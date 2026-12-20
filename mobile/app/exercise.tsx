import type { ExerciseDetail } from "@htcoaching/contracts";
import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Linking, StyleSheet, Text, View } from "react-native";
import { useMember } from "../src/auth/AuthGate";
import { Choice } from "../src/meals/fields";
import { radius, type } from "../src/theme";
import { readable, ReadStatus, sessionRead } from "../src/ui/Catalog";
import { CatalogReviews } from "../src/ui/CatalogReviews";
import { Action, Notice, Page } from "../src/ui/controls";
import { layout } from "../src/ui/QueryContent";
import { TrackingHeader } from "../src/ui/Tracking";
import { useOffline } from "../src/ui/useOffline";
import { muscleLabel } from "../src/workouts/labels";

function Video({ url }: { url: string }) {
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const offline = useOffline();
  async function play() {
    if (busy || offline) return;
    setError(false);
    setBusy(true);
    try {
      await Linking.openURL(url);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {offline && <Notice>Kết nối mạng để xem video hướng dẫn.</Notice>}
      {error && !offline && <Notice>Không mở được video. Vui lòng thử lại.</Notice>}
      <Action label={error ? "Thử lại video" : "Xem video hướng dẫn"} busy={busy} disabled={offline}
        onPress={play} tone="primary" />
    </>
  );
}

function ExerciseSteps({ steps }: { steps: ExerciseDetail["instructions"] }) {
  const [index, setIndex] = useState(0);
  const current = steps[index] ? index : 0;
  const step = steps[current];
  if (!step) return <Text style={type.body}>Chưa có hướng dẫn từng bước.</Text>;
  return (
    <View style={layout.card}>
      <Text style={type.heading} accessibilityRole="header">Các bước thực hiện</Text>
      {steps.length > 1 && (
        <View style={layout.row}>
          {steps.map((item, i) => (
            <Choice key={i} label={"Bước " + (i + 1)} selected={current === i}
              accessibilityLabel={"Bước " + (i + 1) + ", " + item.title} onPress={() => setIndex(i)} />
          ))}
        </View>
      )}
      <View style={layout.stack} accessibilityLiveRegion="polite">
        <Text style={layout.accent}>Bước {current + 1} / {steps.length} · {step.title}</Text>
        <Text style={type.body}>{step.description || "Hướng dẫn cho bước này đang được cập nhật."}</Text>
      </View>
    </View>
  );
}

export default function ExerciseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile, session } = useMember();
  const query = useQuery({
    ...sessionRead, queryKey: ["exercise", profile.id, id], queryFn: () => session.workouts.exercise(id),
  });
  const item = readable(query);
  return (
    <Page tab refreshing={query.isRefetching} onRefresh={() => query.refetch()}>
      <TrackingHeader title="Hướng dẫn bài tập" />
      <ReadStatus query={query} loading="Đang tải hướng dẫn…" />
      {item && (
        <>
          {item.imageUrl && <Image source={{ uri: item.imageUrl }} style={styles.photo} contentFit="contain"
            cachePolicy="memory-disk" accessibilityLabel={"Minh họa " + item.name} />}
          <View style={layout.stack}>
            <Text style={type.title}>{item.name}</Text>
            <Text style={layout.accent}>{muscleLabel(item.muscleGroup)}</Text>
            <Text style={type.small}>{item.technicalDifficultyRating
              ? "Độ phức tạp kỹ thuật · " + item.technicalDifficultyRating + "/5" : "Chưa đánh giá độ phức tạp"}</Text>
            {!!item.description && <Text style={type.body}>{item.description}</Text>}
          </View>
          {item.videoUrl && <Video url={item.videoUrl} key={item.id} />}
          <Action label="Thêm vào lịch tập PDF" onPress={() => router.push({
            pathname: "/workout-planner", params: { exerciseId: item.id },
          })} />
          <ExerciseSteps key={"steps-" + item.id} steps={item.instructions} />
          <CatalogReviews key={"reviews-" + item.id} target="exercises" id={item.id} />
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  photo: { width: "100%", aspectRatio: 1.5, borderRadius: radius.md },
});
