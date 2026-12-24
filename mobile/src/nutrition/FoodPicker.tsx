import type { CatalogFoodItem } from "@htcoaching/contracts";
import { useQuery } from "@tanstack/react-query";
import CircleCheckBig from "lucide-react-native/icons/circle-check-big";
import Plus from "lucide-react-native/icons/plus";
import Search from "lucide-react-native/icons/search";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { type, useTheme } from "../theme";
import { readable, ReadStatus, sessionRead } from "../ui/Catalog";
import { Input } from "../ui/Inputs";
import { amount } from "../ui/Nutrition";
import { layout, Pager } from "../ui/QueryContent";
import { IconButton } from "../ui/Surfaces";
import { macroText } from "./targets";
import { Text } from "../ui/Text";

type Props = {
  reviewedAt: string; selected: string[]; disabled: boolean; multiple?: boolean;
  onPick: (food: CatalogFoodItem) => void;
};

export function FoodPicker({ reviewedAt, selected, disabled, multiple, onPick }: Props) {
  const { session, profile } = useMember();
  const c = useTheme();
  const [page, setPage] = useState(1);
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const query = useQuery({
    ...sessionRead, queryKey: ["builder-foods", profile.id, reviewedAt, page, search],
    queryFn: () => session.nutrition.foods(search, page),
  });
  const list = readable(query);
  function run() {
    setPage(1);
    setSearch(draft.trim());
  }
  return (
    <View style={layout.stack}>
      <Input label="Tìm thực phẩm" hideLabel placeholder="Tìm thực phẩm" value={draft} maxLength={100}
        onChangeText={setDraft} returnKeyType="search" onSubmitEditing={run} boxStyle={styles.box}
        leading={
          <IconButton label="Tìm món" onPress={run} disabled={query.isFetching} style={{ backgroundColor: "transparent" }}>
            <Search size={20} color={c.secondary} />
          </IconButton>
        } />
      <ReadStatus part query={query} loading="Đang tải thực phẩm…" />
      {list && (
        <>
          <Text style={type.small}>{list.items.length ? "Giá trị dinh dưỡng trên 100 g" : "Chưa có thực phẩm phù hợp."}</Text>
          <View>
            {list.items.map((item, index) => {
              const chosen = selected.includes(item.id);
              const blocked = disabled || !item.nutrients || (!multiple && chosen) || (!chosen && selected.length >= 100);
              const hint = item.nutrients ? amount(item.nutrients.calories) + " kcal, " + macroText(item.nutrients, "đạm")
                : "Chưa có dữ liệu dinh dưỡng.";
              return (
                <Pressable key={item.id} accessibilityRole={multiple ? "checkbox" : "button"} accessibilityLabel={item.label}
                  accessibilityHint={hint} accessibilityState={{ disabled: blocked, ...(multiple ? { checked: chosen } : { selected: chosen }) }}
                  disabled={blocked} onPress={() => onPick(item)}
                  style={({ pressed }) => [styles.item, index > 0 && { borderTopWidth: 1, borderColor: c.border },
                    (pressed || (blocked && !chosen)) && { opacity: 0.6 }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={type.label}>{item.label}</Text>
                    <Text style={type.small}>{hint}</Text>
                  </View>
                  {chosen ? <CircleCheckBig size={22} color={c.primary} /> : <Plus size={22} color={c.secondary} />}
                </Pressable>
              );
            })}
          </View>
          <Pager page={page} count={Math.max(1, Math.ceil(list.total / list.limit))} disabled={query.isFetching} onPage={setPage} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 0, paddingHorizontal: 0, paddingRight: 16 },
  item: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 64, paddingVertical: 10 },
});
