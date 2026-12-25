import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import type { HistoryFilters } from "../api/checkins";
import { type } from "../theme";
import { Action } from "../ui/controls";
import { vietnamDateKey } from "../ui/dates";
import { Chip, Input } from "../ui/Inputs";
import { BottomSheet } from "../ui/Surfaces";
import { SheetTitle } from "./SheetTitle";
import { Text } from "../ui/Text";

export const initialFilters: HistoryFilters = { page: 1, limit: 10 };

type Props = {
  filters: HistoryFilters;
  apply: (filters: HistoryFilters) => void;
  close: () => void;
};

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <Text style={type.heading}>{title}</Text>
      <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={title}>{children}</View>
    </View>
  );
}

export function FilterSheet({ filters, apply, close }: Props) {
  const currentYear = Number(vietnamDateKey().slice(0, 4));
  const [search, setSearch] = useState(filters.search ?? "");
  const [month, setMonth] = useState(filters.month);
  const [year, setYear] = useState(filters.year ?? currentYear);
  const [limit, setLimit] = useState(filters.limit);
  const years = Array.from({ length: Math.max(currentYear, 2026) - 2023 }, (_, i) => 2024 + i);

  return (
    <BottomSheet label="Bộ lọc lịch sử" close={close}>
      <SheetTitle title="Lọc lịch sử" closeLabel="Đóng bộ lọc" onClose={close} />
      <Input label="Tìm theo tên khách" maxLength={50} value={search} onChangeText={setSearch} autoCorrect={false} />
      <Group title="Tháng">
        <Chip soft label="Tất cả các tháng" style={styles.all} selected={!month} onPress={() => setMonth(undefined)} />
        {Array.from({ length: 12 }, (_, i) => i + 1).map(value => (
          <Chip key={value} soft label={"Tháng " + value} style={styles.month} selected={month === value} onPress={() => setMonth(value)} />
        ))}
      </Group>
      {month && (
        <Group title="Năm">
          {years.map(value => (
            <Chip key={value} soft label={String(value)} selected={year === value} onPress={() => setYear(value)} />
          ))}
        </Group>
      )}
      <Group title="Số buổi mỗi trang">
        {[5, 10, 15].map(value => (
          <Chip key={value} soft label={value + " buổi"} style={styles.month} selected={limit === value} onPress={() => setLimit(value)} />
        ))}
      </Group>
      <Action big label="Áp dụng" tone="primary" onPress={() => apply({
        page: 1, limit, search: search.trim(), ...(month && { month, year }),
      })} />
      <Action label="Xóa bộ lọc" onPress={() => apply(initialFilters)} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  all: { flexBasis: "100%", borderRadius: 14 },
  month: { flexGrow: 1, flexBasis: "28%", borderRadius: 14, paddingHorizontal: 4 },
});
