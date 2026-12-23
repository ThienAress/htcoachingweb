import type { ExerciseQuery } from "@htcoaching/contracts";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import ClipboardList from "lucide-react-native/icons/clipboard-list";
import Funnel from "lucide-react-native/icons/funnel";
import Search from "lucide-react-native/icons/search";
import X from "lucide-react-native/icons/x";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { type, useTheme } from "../src/theme";
import { Catalog, readable, sessionRead } from "../src/ui/Catalog";
import { useCatalog } from "../src/ui/CatalogAccess";
import { Action } from "../src/ui/controls";
import { Chip, Input } from "../src/ui/Inputs";
import { BottomSheet, IconButton } from "../src/ui/Surfaces";
import { Text } from "../src/ui/Text";
import { Difficulty, ExerciseThumbnail } from "../src/workouts/ExerciseMedia";
import { ExerciseSuggestion } from "../src/workouts/ExerciseSuggestion";
import { muscleLabel } from "../src/workouts/labels";

const equipment = {
  dumbbell: "Tạ đơn", barbell: "Tạ đòn", kettlebell: "Tạ ấm", band: "Dây kháng lực",
  cable: "Dây cáp", machine: "Máy tập", bodyweight: "Trọng lượng cơ thể",
};
const levels = ["1", "2", "3", "4", "5", "unrated"] as const;
const levelLabel = (value: string) => value === "unrated" ? "Chưa đánh giá" : "Mức " + value;

type FilterProps = {
  groups: string[];
  filters: ExerciseQuery;
  close: () => void;
  apply: (value: ExerciseQuery) => void;
};

function Filters({ groups, filters, close, apply }: FilterProps) {
  const c = useTheme();
  const [draft, setDraft] = useState(filters);
  return (
    <BottomSheet label="Bộ lọc bài tập" close={close} backdropColor={c.shade}>
      <View style={styles.line}>
        <Text accessibilityRole="header" style={[type.title, { flex: 1 }]}>Bộ lọc</Text>
        <Action label="Xóa lọc" tone="link" onPress={() => apply({})} />
      </View>
      {!!groups.length && (
        <>
          <Text style={type.label}>Nhóm cơ</Text>
          <View style={styles.options}>
            {groups.map(value => (
              <Chip key={value} soft style={styles.pair} label={muscleLabel(value)} selected={draft.muscleGroup === value}
                onPress={() => setDraft({ ...draft, muscleGroup: draft.muscleGroup === value ? undefined : value })} />
            ))}
          </View>
        </>
      )}
      <Text style={type.label}>Dụng cụ trong tên hoặc mô tả</Text>
      <View style={styles.options}>
        {(Object.keys(equipment) as (keyof typeof equipment)[]).map(value => (
          <Chip key={value} soft style={styles.pair} label={equipment[value]} selected={draft.equipment === value}
            onPress={() => setDraft({ ...draft, equipment: draft.equipment === value ? undefined : value })} />
        ))}
      </View>
      <Text style={type.label}>Độ phức tạp kỹ thuật</Text>
      <View style={styles.options}>
        {levels.map(value => (
          <Chip key={value} soft label={levelLabel(value)} selected={draft.technicalDifficultyRating === value}
            onPress={() => setDraft({
              ...draft, technicalDifficultyRating: draft.technicalDifficultyRating === value ? undefined : value,
            })} />
        ))}
      </View>
      <Action label="Áp dụng bộ lọc" tone="primary" big onPress={() => apply(draft)} />
    </BottomSheet>
  );
}

function LibraryLinks() {
  const c = useTheme();
  const { mode } = useCatalog();
  return (
    <View style={{ gap: 12, paddingTop: 12 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Tạo lịch tập PDF"
        onPress={() => router.push("/workout-planner")} style={[styles.planner, { backgroundColor: c.panel }]}>
        <ClipboardList size={26} color={c.brand} />
        <View style={{ flex: 1 }}>
          <Text style={[type.heading, { fontSize: 16, color: c.white }]}>Tạo lịch tập của bạn</Text>
          <Text style={[type.small, { fontSize: 14, lineHeight: 20, color: c.silver }]}>Chọn bài rồi lưu thành PDF</Text>
        </View>
        <ChevronRight size={20} color={c.silver} />
      </Pressable>
      {mode !== "public" && <ExerciseSuggestion />}
      {mode !== "coach" && <Action label="Tính nhu cầu năng lượng (TDEE)" onPress={() => router.navigate("/tdee")} />}
      <Action label="Công thức nấu ăn" accessibilityLabel="Công thức nấu ăn" onPress={() => router.navigate("/recipes")} />
    </View>
  );
}

export default function ExerciseLibrary() {
  const c = useTheme();
  const { workouts, cacheKey } = useCatalog();
  const { width, fontScale } = useWindowDimensions();
  const [inputHeight, setInputHeight] = useState(49);
  const large = inputHeight > 55 || fontScale > 1.5;
  const compact = width < 360 || (large && width < 480);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<ExerciseQuery>({});
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState(false);
  const query = useQuery({
    ...sessionRead, queryKey: ["exercises", cacheKey, page, filters],
    queryFn: () => workouts.exercises(page, filters),
  });
  const groups = readable(query)?.muscleGroups ?? [];
  const selected = [
    filters.equipment && equipment[filters.equipment],
    filters.technicalDifficultyRating && levelLabel(filters.technicalDifficultyRating),
  ].filter(Boolean);
  function apply(next: ExerciseQuery) {
    setPage(1);
    setExpanded(false);
    setSearch(next.search ?? "");
    setFilters(next);
  }
  const current = { ...filters, search: search.trim() || undefined };
  const submit = () => apply(current);
  const filtered = Object.values(filters).some(Boolean);

  return (
    <Catalog title="Thư viện bài tập" empty="Chưa tìm thấy bài tập phù hợp." query={query}
      errorTitle="Chưa tải được thư viện"
      onRefresh={workouts.refreshExercises} onPage={setPage} footer={<LibraryLinks />}
      controls={(
        <>
          <View style={[styles.line, { paddingHorizontal: 20 }]}>
            <Input label="Tìm bài tập" placeholder={compact ? "Tên bài" : "Tên bài, nhóm cơ"} hideLabel maxLength={100}
              onLayout={event => setInputHeight(event.nativeEvent.layout.height)} style={{ lineHeight: 24 }}
              value={search} onChangeText={setSearch} returnKeyType="search" onSubmitEditing={submit}
              containerStyle={{ flex: 1 }} boxStyle={{ paddingLeft: 2, gap: 0 }}
              leading={(
                <IconButton label="Tìm" onPress={submit}>
                  <Search size={20} color={c.secondary} />
                </IconButton>
              )} />
            <IconButton label="Bộ lọc" selected={!!selected.length} onPress={() => setExpanded(true)}
              style={[styles.filter, !!selected.length && { backgroundColor: c.picked }]}>
              <Funnel size={22} color={selected.length ? c.onPicked : c.text} />
            </IconButton>
          </View>
          <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}>
            {filtered && (
              <IconButton label="Xóa lọc" onPress={() => apply({})}>
                <X size={20} color={c.text} />
              </IconButton>
            )}
            <Chip label="Tất cả" selected={!filters.muscleGroup}
              onPress={() => apply({ ...current, muscleGroup: undefined })} />
            {groups.map(value => (
              <Chip key={value} label={muscleLabel(value)} accessibilityLabel={"Lọc theo " + muscleLabel(value)}
                selected={filters.muscleGroup === value} onPress={() => apply({ ...current, muscleGroup: value })} />
            ))}
          </ScrollView>
          {!!selected.length && <Text style={[type.small, { marginHorizontal: 20, marginTop: 4 }]}>{selected.join(", ")}</Text>}
          {expanded && <Filters filters={current} groups={groups} apply={apply} close={() => setExpanded(false)} />}
        </>
      )}
      renderItem={item => (
        <Pressable accessibilityRole="button" accessibilityLabel={"Xem bài " + item.name}
          accessibilityHint={[muscleLabel(item.muscleGroup), item.technicalDifficultyRating &&
            "Độ phức tạp " + item.technicalDifficultyRating + " trên 5"].filter(Boolean).join(", ")}
          style={[styles.row, compact && { gap: 8 }]} onPress={() => router.push({ pathname: "/exercise", params: { id: item.id } })}>
          <ExerciseThumbnail uri={item.imageUrl} size={compact ? 60 : 84} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={type.label}>{item.name}</Text>
            {!!item.muscleGroup && <Text style={[type.body, { color: c.secondary }]}>{muscleLabel(item.muscleGroup)}</Text>}
            {!!item.technicalDifficultyRating && <Difficulty value={item.technicalDifficultyRating} />}
            {!!item.preview && <Text style={type.small}>{item.preview}</Text>}
          </View>
          <ChevronRight size={20} color={c.secondary} />
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: "row", gap: 8, alignItems: "center" },
  filter: { width: 52, height: 52, borderRadius: 14 },
  chips: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 4, gap: 8 },
  options: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  pair: { flexGrow: 1, flexBasis: "42%" },
  row: { flexDirection: "row", gap: 16, alignItems: "center", paddingVertical: 10, minHeight: 104 },
  planner: { flexDirection: "row", alignItems: "center", gap: 16, paddingVertical: 16,
    paddingHorizontal: 18, borderRadius: 20, minHeight: 80 },
});
