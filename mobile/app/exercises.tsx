import type { ExerciseQuery } from "@htcoaching/contracts";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Choice, Field } from "../src/meals/fields";
import { radius, size, type } from "../src/theme";
import { Catalog, CatalogImage, readable, sessionRead } from "../src/ui/Catalog";
import { useCatalog } from "../src/ui/CatalogAccess";
import { Action } from "../src/ui/controls";
import { layout } from "../src/ui/QueryContent";
import { Text } from "../src/ui/Text";
import { ExerciseSuggestion } from "../src/workouts/ExerciseSuggestion";
import { muscleLabel } from "../src/workouts/labels";

const equipment = {
  dumbbell: "Tạ đơn", barbell: "Tạ đòn", kettlebell: "Tạ ấm", band: "Dây kháng lực",
  cable: "Dây cáp", machine: "Máy tập", bodyweight: "Trọng lượng cơ thể",
};
const levels = ["1", "2", "3", "4", "5", "unrated"] as const;

export default function ExerciseLibrary() {
  const { workouts, cacheKey, mode } = useCatalog();
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<ExerciseQuery>({});
  const [draft, setDraft] = useState<ExerciseQuery>({});
  const [expanded, setExpanded] = useState(false);
  const query = useQuery({
    ...sessionRead, queryKey: ["exercises", cacheKey, page, filters],
    queryFn: () => workouts.exercises(page, filters),
  });
  const groups = readable(query)?.muscleGroups ?? [];
  function apply(next: ExerciseQuery) {
    setPage(1);
    setExpanded(false);
    setDraft(next);
    setFilters(next);
  }
  const search = () => apply({ ...draft, search: draft.search?.trim() });
  const selected = [
    filters.muscleGroup && muscleLabel(filters.muscleGroup), filters.equipment && equipment[filters.equipment],
    filters.technicalDifficultyRating === "unrated" ? "Chưa đánh giá" :
      filters.technicalDifficultyRating && "Mức " + filters.technicalDifficultyRating,
  ].filter(Boolean);
  const controls = (
    <View style={layout.stack}>
      <Field label="Tìm bài tập" placeholder="Tên bài, nhóm cơ hoặc mô tả" maxLength={100}
        value={draft.search ?? ""} onChangeText={text => setDraft({ ...draft, search: text })}
        returnKeyType="search" onSubmitEditing={search} />
      {!!selected.length && <Text style={layout.accent}>{selected.join(" · ")}</Text>}
      <View style={layout.row}>
        <Action label={expanded ? "Ẩn bộ lọc" : "Bộ lọc"} onPress={() => setExpanded(!expanded)} />
        <Action label="Xóa lọc" onPress={() => apply({})} disabled={!Object.values(draft).some(Boolean) &&
          !Object.values(filters).some(Boolean)} />
        {!expanded && <Action label="Tìm" tone="primary" onPress={search} disabled={query.isFetching} />}
      </View>
      {expanded && (
        <>
          <Text style={type.label}>Nhóm cơ</Text>
          <View style={layout.row}>
            {groups.map(value => (
              <Choice key={value} label={muscleLabel(value)} pair selected={draft.muscleGroup === value}
                onPress={() => setDraft({ ...draft, muscleGroup: draft.muscleGroup === value ? undefined : value })} />
            ))}
          </View>
          <Text style={type.label}>Dụng cụ trong tên hoặc mô tả</Text>
          <View style={layout.row}>
            {(Object.keys(equipment) as (keyof typeof equipment)[]).map(value => (
              <Choice key={value} label={equipment[value]} pair selected={draft.equipment === value}
                onPress={() => setDraft({ ...draft, equipment: draft.equipment === value ? undefined : value })} />
            ))}
          </View>
          <Text style={type.label}>Độ phức tạp kỹ thuật</Text>
          <View style={layout.row}>
            {levels.map(level => (
              <Choice key={level} label={level === "unrated" ? "Chưa đánh giá" : "Mức " + level}
                selected={draft.technicalDifficultyRating === level} onPress={() => setDraft({
                  ...draft, technicalDifficultyRating: draft.technicalDifficultyRating === level ? undefined : level,
                })} />
            ))}
          </View>
          <Action label="Áp dụng bộ lọc" tone="primary" onPress={search} disabled={query.isFetching} />
        </>
      )}
    </View>
  );
  return (
    <Catalog title="Hệ thống bài tập" empty="Chưa tìm thấy bài tập phù hợp." query={query}
      onRefresh={workouts.refreshExercises} controls={(
      <>
        <Action label="Tạo lịch tập PDF" tone="primary" onPress={() => router.push("/workout-planner")} />
        <Text style={type.heading} accessibilityRole="header">Thư viện bài tập</Text>
        {controls}
      </>
    )}
      footer={(
        <View style={layout.stack}>
          {mode !== "public" && <ExerciseSuggestion />}
          {mode !== "coach" && <Action label="Tính nhu cầu năng lượng (TDEE)" onPress={() => router.navigate("/tdee")} />}
          <Action label="Công thức nấu ăn" onPress={() => router.navigate("/recipes")} />
        </View>
      )}
      onPage={setPage} renderItem={item => (
        <Pressable accessibilityRole="button" accessibilityLabel={"Xem bài " + item.name} style={[layout.card, layout.row]}
          onPress={() => router.push({ pathname: "/exercise", params: { id: item.id } })}>
          <CatalogImage uri={item.imageUrl} style={styles.image} />
          <View style={layout.fill}>
            <Text style={type.heading}>{item.name}</Text>
            <Text style={type.body}>{muscleLabel(item.muscleGroup)}</Text>
            {!!item.preview && <Text style={type.small} numberOfLines={3}>{item.preview}</Text>}
            {item.technicalDifficultyRating !== null &&
              <Text style={type.small}>Độ phức tạp · {item.technicalDifficultyRating}/5</Text>}
          </View>
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  image: { width: size.thumb, height: size.thumb, borderRadius: radius.md },
});
