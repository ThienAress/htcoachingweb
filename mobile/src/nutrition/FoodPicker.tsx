import type { CatalogFoodItem } from "@htcoaching/contracts";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Text, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { Choice, Field } from "../meals/fields";
import { Totals } from "../meals/MealList";
import { type } from "../theme";
import { readable, ReadStatus, sessionRead } from "../ui/Catalog";
import { Action } from "../ui/controls";
import { layout, Pager } from "../ui/QueryContent";

type Props = {
  reviewedAt: string; selected: string[]; disabled: boolean; multiple?: boolean;
  onPick: (food: CatalogFoodItem) => void;
};

export function FoodPicker({ reviewedAt, selected, disabled, multiple, onPick }: Props) {
  const { session, profile } = useMember();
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
      <Field label="Tìm thực phẩm" value={draft} maxLength={100} onChangeText={setDraft}
        returnKeyType="search" onSubmitEditing={run} />
      <Action label="Tìm món" onPress={run} disabled={query.isFetching} />
      <ReadStatus query={query} loading="Đang tải thực phẩm…" />
      {list && (
        <>
          <Text style={type.small}>{list.items.length ? "Giá trị dinh dưỡng trên 100 g" : "Chưa có thực phẩm phù hợp."}</Text>
          {list.items.map(item => {
            const chosen = selected.includes(item.id);
            return (
              <View key={item.id} style={layout.stack}>
                <Choice label={item.label} multiple={!!multiple} selected={chosen} onPress={() => onPick(item)}
                  disabled={disabled || !item.nutrients || (!multiple && chosen) || (!chosen && selected.length >= 100)} />
                {item.nutrients && <Totals value={item.nutrients} />}
              </View>
            );
          })}
          <Pager page={page} count={Math.max(1, Math.ceil(list.total / list.limit))} disabled={query.isFetching} onPage={setPage} />
        </>
      )}
    </View>
  );
}
