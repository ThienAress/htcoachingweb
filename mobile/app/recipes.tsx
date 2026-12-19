import type { CatalogRecipeItem } from "@htcoaching/contracts";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { RecipeFilters } from "../src/api/nutrition";
import { useMember } from "../src/auth/AuthGate";
import { Choice, Field } from "../src/meals/fields";
import { RecipeInfo, recipeLabel } from "../src/nutrition/RecipeInfo";
import { type } from "../src/theme";
import { Catalog, readable, ReadStatus, sessionRead } from "../src/ui/Catalog";
import { Action } from "../src/ui/controls";
import { layout } from "../src/ui/QueryContent";

function RecipeCard({ item }: { item: CatalogRecipeItem }) {
  const slug = item.details?.slug;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={"Xem công thức " + item.name}
      accessibilityState={{ disabled: !slug }} disabled={!slug} style={layout.card}
      onPress={() => slug && router.push({ pathname: "/recipe", params: { slug } })}>
      <Text style={type.heading}>{item.name}</Text>
      {item.details ? <RecipeInfo data={item.details} /> : <Text style={type.small}>Chưa có chi tiết.</Text>}
    </Pressable>
  );
}

export default function RecipeLibrary() {
  const { profile, session } = useMember();
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<RecipeFilters>({});
  const [draft, setDraft] = useState<RecipeFilters>({});
  const [expanded, setExpanded] = useState(false);
  const options = useQuery({
    ...sessionRead, queryKey: ["recipe-filters", profile.id], queryFn: session.nutrition.filters, enabled: expanded,
  });
  const query = useQuery({
    ...sessionRead, queryKey: ["recipes", profile.id, page, filters],
    queryFn: () => session.nutrition.recipes(filters, page),
  });
  function apply(next: RecipeFilters) {
    const clean = Object.fromEntries(Object.entries(next).map(([k, value]) => [k, value.trim()]).filter(([, v]) => v));
    setDraft(clean);
    setFilters(clean);
    setExpanded(false);
    setPage(1);
  }
  function selection(key: "area" | "category", label: string, values?: string[]) {
    if (!values) return null;
    return (
      <View style={layout.stack}>
        <Text style={type.label}>{label}</Text>
        <View style={layout.row}>
          <Choice label="Tất cả" accessibilityLabel={"Tất cả " + label.toLocaleLowerCase("vi")}
            selected={!draft[key]} onPress={() => setDraft({ ...draft, [key]: "" })} />
          {values.map(value => <Choice key={value} selected={draft[key] === value}
            label={recipeLabel(value)} onPress={() => setDraft({ ...draft, [key]: value })} />)}
        </View>
      </View>
    );
  }
  const current = [filters.area, filters.category].filter((item): item is string => !!item).map(recipeLabel);
  return (
    <Catalog title="Công thức nấu ăn" query={query} onPage={setPage} empty="Chưa tìm thấy công thức phù hợp."
      renderItem={item => <RecipeCard item={item} />}
      controls={(
        <View style={layout.stack}>
          <Field label="Tìm món ăn" placeholder="Tên tiếng Việt hoặc tiếng Anh" value={draft.search ?? ""}
            onChangeText={search => setDraft({ ...draft, search })} maxLength={100}
            returnKeyType="search" onSubmitEditing={() => apply(draft)} />
          {!!current.length && <Text style={layout.accent}>{current.join(" · ")}</Text>}
          <View style={layout.row}>
            <Action label={expanded ? "Ẩn bộ lọc" : "Bộ lọc"} onPress={() => setExpanded(!expanded)} />
            <Action label="Xóa lọc" disabled={!Object.values(draft).some(Boolean) && !current.length && !filters.search}
              onPress={() => apply({})} />
            {!expanded && <Action label="Tìm" tone="primary" onPress={() => apply(draft)} disabled={query.isFetching} />}
          </View>
          {expanded && (
            <>
              <ReadStatus query={options} loading="Đang tải bộ lọc…" />
              {selection("category", "Nhóm món", readable(options)?.categories)}
              {selection("area", "Quốc gia", readable(options)?.areas)}
              <Action label="Áp dụng bộ lọc" tone="primary" onPress={() => apply(draft)} disabled={query.isFetching} />
            </>
          )}
        </View>
      )}
    />
  );
}
