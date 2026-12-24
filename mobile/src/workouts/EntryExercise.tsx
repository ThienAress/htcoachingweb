import type { ExerciseDetail } from "@htcoaching/contracts";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { type, useTheme } from "../theme";
import { readable, ReadStatus, sessionRead } from "../ui/Catalog";
import { useCatalog } from "../ui/CatalogAccess";
import { Action } from "../ui/controls";
import { Input } from "../ui/Inputs";
import { Pager } from "../ui/QueryContent";
import { ListRow, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { useOffline } from "../ui/useOffline";
import { ExerciseThumbnail } from "./ExerciseMedia";
import { muscleLabel } from "./labels";
import type { PlanEntry } from "./planner";

export type PickedExercise = Pick<ExerciseDetail, "id" | "name" | "muscleGroup" | "imageUrl">;

export function ExercisePicker({ onSelect }: { onSelect: (item: PickedExercise) => void }) {
  const { workouts, cacheKey } = useCatalog();
  const [page, setPage] = useState(1);
  const [value, setValue] = useState("");
  const [search, setSearch] = useState("");
  const filters = search ? { search } : {};
  const query = useQuery({
    ...sessionRead, queryKey: ["exercises", cacheKey, page, filters],
    queryFn: () => workouts.exercises(page, filters),
  });
  const data = readable(query);
  function find() {
    setSearch(value.trim());
    setPage(1);
  }
  return (
    <Sheet one flat style={{ gap: 12 }}>
      <Input label="Tìm trong thư viện" value={value} onChangeText={setValue} maxLength={100}
        returnKeyType="search" onSubmitEditing={find} placeholder="Tên bài tập" />
      <Action label="Tìm bài" onPress={find} disabled={query.isFetching} />
      <ReadStatus part query={query} loading="Đang tải thư viện…" errorTitle="Chưa tải được thư viện" />
      {data && (
        <>
          {!data.items.length && <Text style={type.small}>Chưa có kết quả. Bạn có thể tự nhập tên bài.</Text>}
          {data.items.map((item, index) => (
            <ListRow key={item.id} title={item.name} hint={muscleLabel(item.muscleGroup)} flat divider={index > 0}
              leading={<ExerciseThumbnail uri={item.imageUrl} size={60} />}
              label={"Chọn " + item.name} onPress={() => onSelect(item)} />
          ))}
          <Pager page={page} count={Math.ceil(data.total / data.limit)} onPage={setPage} disabled={query.isFetching} />
        </>
      )}
    </Sheet>
  );
}

type Props = {
  draft: Pick<PlanEntry, "id" | "name" | "muscle" | "imageUrl">;
  compact: boolean;
  rename: (name: string) => void;
  pick: () => void;
  offlineHint: string;
};

export function EntryExercise({ draft, rename, pick, compact, offlineHint }: Props) {
  const c = useTheme();
  const offline = useOffline();
  const [height, setHeight] = useState(24);
  const small = compact || draft.name.length > 28;
  const selected = draft.imageUrl !== undefined || !!draft.muscle || !!draft.id;
  const choose = (
    <Action label={selected ? "Đổi bài" : "Chọn từ thư viện"} accessibilityLabel="Chọn từ thư viện"
      onPress={pick} disabled={offline} small={selected} style={{ backgroundColor: c.surface, alignSelf: "center" }} />
  );
  return (
    <View style={styles.top}>
      {selected ? (
        <View style={styles.selected}>
          <ExerciseThumbnail uri={draft.imageUrl} size={64} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <TextInput accessibilityLabel="Tên bài tập" value={draft.name} onChangeText={rename} maxLength={160}
              placeholder="Tên bài tập" placeholderTextColor={c.secondary} multiline scrollEnabled={false} numberOfLines={1}
              onContentSizeChange={event => setHeight(event.nativeEvent.contentSize.height)}
              style={[type.heading, { color: c.text, paddingHorizontal: 0, paddingTop: 5, paddingBottom: 10, minHeight: Math.max(48, height) }]} />
            {!!draft.muscle && <Text style={[type.body, { color: c.secondary, marginTop: -14 }]}>{draft.muscle}</Text>}
          </View>
          {!small && choose}
        </View>
      ) : (
        <Input label="Tên bài tập" placeholder="Ví dụ Squat" maxLength={160} value={draft.name} onChangeText={rename} />
      )}
      {(!selected || small) && choose}
      {offline && <Text style={type.small}>{offlineHint}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  top: { paddingTop: 4, paddingBottom: 18, paddingHorizontal: 20, gap: 8 },
  selected: { flexDirection: "row", gap: 12, alignItems: "center" },
});
