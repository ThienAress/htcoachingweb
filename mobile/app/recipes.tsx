import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import Funnel from "lucide-react-native/icons/funnel";
import Heart from "lucide-react-native/icons/heart";
import Search from "lucide-react-native/icons/search";
import { useState } from "react";
import { ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import type { RecipeFilters } from "../src/api/nutrition";
import { Choice, Field } from "../src/meals/fields";
import { RecipeCard, recipeLabel } from "../src/nutrition/RecipeInfo";
import { type, useTheme } from "../src/theme";
import { Catalog, readable, ReadStatus, sessionRead } from "../src/ui/Catalog";
import { useCatalog } from "../src/ui/CatalogAccess";
import { Action } from "../src/ui/controls";
import { Chip } from "../src/ui/Inputs";
import { layout } from "../src/ui/QueryContent";
import { IconButton } from "../src/ui/Surfaces";
import { Text } from "../src/ui/Text";

function countryKey(value: string) {
  return value.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
}

export default function RecipeLibrary() {
  const { nutrition, cacheKey, mode } = useCatalog();
  const [saved, setSaved] = useState(false);
  const [country, setCountry] = useState("");
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<RecipeFilters>({});
  const [draft, setDraft] = useState<RecipeFilters>({});
  const [expanded, setExpanded] = useState(false);
  const query = useQuery({
    ...sessionRead, queryKey: [saved ? "recipe-bookmarks" : "recipes", cacheKey, page, filters],
    queryFn: () => nutrition.recipes(filters, page, saved),
  });
  const options = useQuery({
    ...sessionRead, queryKey: ["recipe-filters", cacheKey], queryFn: nutrition.filters, staleTime: 5 * 60_000,
    enabled: expanded || !!readable(query)?.items.length || !!filters.category,
  });
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const compact = width / fontScale < 310;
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
  const choices = readable(options);
  const clearable = !!country || Object.values(draft).some(Boolean) || Object.values(filters).some(Boolean);
  const showSaved = mode !== "public" && (
    <Chip multiple soft label="Đã lưu" selected={saved} onPress={() => chooseList(!saved)}
      icon={<Heart size={18} color={saved ? c.onPicked : c.text} fill={saved ? c.onPicked : "none"} />}
      style={{ backgroundColor: saved ? c.picked : c.bg, paddingHorizontal: 12, maxWidth: "52%" }} />
  );
  return (
    <Catalog title="Công thức" query={query} onPage={setPage}
      empty={saved && !Object.keys(filters).length ? "Bạn chưa lưu công thức nào." : "Chưa tìm thấy công thức phù hợp."}
      gallery={{ actions: showSaved, feature: item => <RecipeCard item={item} featured /> }}
      renderItem={item => <RecipeCard item={item} />}
      footer={mode !== "coach" && (
        <View style={layout.stack}>
          <Text style={type.heading} accessibilityRole="header">Công cụ dinh dưỡng</Text>
          <Action label="Tính nhu cầu năng lượng (TDEE)" onPress={() => router.navigate("/tdee")} />
          {mode === "customer" && <Action label="Thực đơn" onPress={() => router.navigate("/meal-plans")} />}
        </View>
      )}
      controls={(
        <>
          <View style={[styles.search, compact && { flexDirection: "column" }]}>
            <Field label="Tìm món ăn" hideLabel placeholder={compact || width < 390 ? "Tên món" : "Tên món, tiếng Việt hoặc Anh"}
              value={draft.search ?? ""} onChangeText={search => setDraft({ ...draft, search })} maxLength={100}
              returnKeyType="search" onSubmitEditing={() => apply(draft)}
              containerStyle={!compact && { flex: 1 }} boxStyle={styles.box}
              leading={
                <IconButton label="Tìm" style={{ backgroundColor: "transparent" }} onPress={() => apply(draft)}
                  disabled={query.isFetching}><Search size={20} color={c.secondary} /></IconButton>
              } />
            <IconButton label={expanded ? "Ẩn bộ lọc" : "Bộ lọc"} selected={expanded} style={styles.filter}
              onPress={() => setExpanded(!expanded)}>
              <Funnel size={22} color={expanded || filters.area ? c.primary : c.text} />
            </IconButton>
          </View>
          {(clearable || saved) && (
            <View style={[layout.row, { paddingHorizontal: 20 }]}>
              {saved && <Action small label="Tất cả công thức" tone="link" onPress={() => chooseList(false)} />}
              {filters.area && <Text style={layout.accent}>{recipeLabel(filters.area)}</Text>}
              {clearable && <Action small label="Xóa lọc" tone="link" onPress={() => apply({})} />}
            </View>
          )}
          {expanded ? (
            <View style={styles.panel}>
              <ReadStatus query={options} loading="Đang tải bộ lọc…" />
              {selection("category", "Nhóm món", choices?.categories)}
              {selection("area", "Quốc gia", choices?.areas)}
              <Action label="Áp dụng bộ lọc" tone="primary" onPress={() => apply(draft)} disabled={query.isFetching} />
            </View>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
              accessibilityLabel="Nhóm món" contentContainerStyle={styles.categories}>
              <Chip label="Tất cả" selected={!filters.category} onPress={() => apply({ ...draft, category: "" })} />
              {choices?.categories.map(value => (
                <Chip key={value} label={recipeLabel(value).replace(/^Thịt /, "").replace(/^Món chay$/, "Chay")
                  .replace(/^./, first => first.toLocaleUpperCase("vi-VN"))} accessibilityLabel={recipeLabel(value)}
                  selected={filters.category === value} onPress={() => apply({ ...draft, category: value })} />
              ))}
            </ScrollView>
          )}
        </>
      )}
    />
  );
}

const styles = StyleSheet.create({
  search: { paddingHorizontal: 20, gap: 8, flexDirection: "row" },
  box: { gap: 0, paddingHorizontal: 0, paddingRight: 8, borderWidth: 1 },
  filter: { width: 52, height: 52, borderRadius: 14 },
  panel: { padding: 20, gap: 16 },
  categories: { flexDirection: "row", gap: 8, paddingHorizontal: 20, paddingVertical: 13 },
});
