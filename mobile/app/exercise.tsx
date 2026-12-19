import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Linking, StyleSheet, Text, View } from "react-native";
import { useMember } from "../src/auth/AuthGate";
import { radius, type } from "../src/theme";
import { readable, ReadStatus, sessionRead } from "../src/ui/Catalog";
import { Action, Notice, Page } from "../src/ui/controls";
import { layout } from "../src/ui/QueryContent";
import { TrackingHeader } from "../src/ui/Tracking";
import { muscleLabel } from "../src/workouts/labels";

function Video({ url }: { url: string }) {
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  async function play() {
    if (busy) return;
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
      {error && <Notice>Không mở được video. Vui lòng thử lại.</Notice>}
      <Action label={error ? "Thử lại video" : "Xem video hướng dẫn"} busy={busy} onPress={play} tone="primary" />
    </>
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
          {!item.instructions.length && <Text style={type.body}>Chưa có hướng dẫn từng bước.</Text>}
          {item.instructions.map((step, index) => (
            <View style={layout.card} key={index}>
              <Text style={type.label}>{index + 1}. {step.title}</Text>
              {!!step.description && <Text style={type.body}>{step.description}</Text>}
            </View>
          ))}
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  photo: { width: "100%", aspectRatio: 1.5, borderRadius: radius.md },
});
