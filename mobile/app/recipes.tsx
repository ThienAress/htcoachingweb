import type { CatalogRecipeItem } from "@htcoaching/contracts";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { RecipeFilters } from "../src/api/nutrition";
import { Choice, Field } from "../src/meals/fields";
import { RecipeInfo, recipeLabel } from "../src/nutrition/RecipeInfo";
import { type } from "../src/theme";
import { Catalog, readable, ReadStatus, sessionRead } from "../src/ui/Catalog";
import { useCatalog } from "../src/ui/CatalogAccess";
import { Action } from "../src/ui/controls";
import { layout } from "../src/ui/QueryContent";

function countryKey(value: string) {
  return value.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
}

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
  const { nutrition, cacheKey, mode } = useCatalog();
  const [saved, setSaved] = useState(false);
  const [country, setCountry] = useState("");
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<RecipeFilters>({});
  const [draft, setDraft] = useState<RecipeFilters>({});
  const [expanded, setExpanded] = useState(false);
  const options = useQuery({
    ...sessionRead, queryKey: ["recipe-filters", cacheKey], queryFn: nutrition.filters, enabled: expanded,
  });
  const query = useQuery({
    ...sessionRead, queryKey: [saved ? "recipe-bookmarks" : "recipes", cacheKey, page, filters],
    queryFn: () => nutrition.recipes(filters, page, saved),
  });
  function apply(next: RecipeFilters) {
    const clean = Object.fromEntries(Object.entries(next).map(([k, value]) => [k, value.trim()]).filter(([, v]) => v));
    setDraft(clean);
    setFilters(clean);
    setCountry("");
    setExpanded(false);
    setPage(1);
  }
  function chooseList(next: boolean) {
    if (next === saved) return;
    setSaved(next);
    apply({});
  }
  function selection(key: "area" | "category", label: string, values?: string[]) {
    if (!values) return null;
    const matches = key === "area" && country.trim()
      ? values.filter(value => countryKey(recipeLabel(value) + " " + value).includes(countryKey(country)))
      : values;
    return (
      <View style={layout.stack}>
        <Text style={type.label}>{label}</Text>
        {key === "area" && (
          <Field label="Tìm quốc gia" value={country} maxLength={100} onChangeText={setCountry} />
        )}
        <View style={layout.row}>
          <Choice label="Tất cả" accessibilityLabel={"Tất cả " + label.toLocaleLowerCase("vi")}
            selected={!draft[key]} onPress={() => setDraft({ ...draft, [key]: "" })} />
          {matches.map(value => <Choice key={value} selected={draft[key] === value}
            label={recipeLabel(value)} onPress={() => setDraft({ ...draft, [key]: value })} />)}
        </View>
        {key === "area" && !matches.length && <Text style={type.small}>Không tìm thấy quốc gia.</Text>}
      </View>
    );
  }
  const current = [filters.area, filters.category].filter((item): item is string => !!item).map(recipeLabel);
  return (
    <Catalog title="Công thức nấu ăn" query={query} onPage={setPage}
      empty={saved && !Object.keys(filters).length ? "Bạn chưa lưu công thức nào." : "Chưa tìm thấy công thức phù hợp."}
      renderItem={item => <RecipeCard item={item} />}
      footer={mode !== "coach" && (
        <View style={layout.stack}>
          <Text style={type.heading} accessibilityRole="header">Công cụ dinh dưỡng</Text>
          <Action label="Tính nhu cầu năng lượng (TDEE)" onPress={() => router.navigate("/tdee")} />
          {mode === "customer" && <Action label="Thực đơn" onPress={() => router.navigate("/meal-plans")} />}
        </View>
      )}
      controls={(
        <View style={layout.stack}>
          {mode !== "public" && (
            <View style={layout.row}>
              <Choice label="Tất cả công thức" pair selected={!saved} onPress={() => chooseList(false)} />
              <Choice label="Đã lưu" pair selected={saved} onPress={() => chooseList(true)} />
            </View>
          )}
          <Field label="Tìm món ăn" placeholder="Tên tiếng Việt hoặc tiếng Anh" value={draft.search ?? ""}
            onChangeText={search => setDraft({ ...draft, search })} maxLength={100}
            returnKeyType="search" onSubmitEditing={() => apply(draft)} />
          {!!current.length && <Text style={layout.accent}>{current.join(" · ")}</Text>}
          <View style={layout.row}>
            <Action label={expanded ? "Ẩn bộ lọc" : "Bộ lọc"} onPress={() => setExpanded(!expanded)} />
            <Action label="Xóa lọc" disabled={!country && !Object.values(draft).some(Boolean) && !current.length && !filters.search}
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
