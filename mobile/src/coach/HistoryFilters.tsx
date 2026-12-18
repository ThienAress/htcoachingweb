import { useState } from "react";
import { Modal, Text, View } from "react-native";
import type { HistoryFilters } from "../api/checkins";
import { Choice, Field } from "../meals/fields";
import { type } from "../theme";
import { Action, Page } from "../ui/controls";
import { vietnamDateKey } from "../ui/dates";
import { layout } from "../ui/QueryContent";

export const initialFilters: HistoryFilters = { page: 1, limit: 10 };

type Props = {
  filters: HistoryFilters;
  apply: (filters: HistoryFilters) => void;
  close: () => void;
};

export function FilterSheet({ filters, apply, close }: Props) {
  const currentYear = Number(vietnamDateKey().slice(0, 4));
  const [search, setSearch] = useState(filters.search ?? "");
  const [month, setMonth] = useState(filters.month);
  const [year, setYear] = useState(filters.year ?? currentYear);
  const [limit, setLimit] = useState(filters.limit);
  const years = Array.from({ length: Math.max(currentYear, 2026) - 2023 }, (_, i) => 2024 + i);

  return (
    <Modal animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <Page>
        <Text style={type.title} accessibilityRole="header">Bộ lọc lịch sử</Text>
        <Field label="Tìm theo tên khách" maxLength={50} value={search} onChangeText={setSearch} autoCorrect={false} />
        <View style={layout.stack}>
          <Text style={type.label}>Tháng</Text>
          <View style={layout.row}>
            <Choice label="Tất cả các tháng" selected={!month} onPress={() => setMonth(undefined)} />
          </View>
          <View style={layout.row}>
            {Array.from({ length: 12 }, (_, i) => i + 1).map(value => (
              <Choice key={value} label={"Tháng " + value} selected={month === value} onPress={() => setMonth(value)} />
            ))}
          </View>
        </View>
        {month && (
          <View style={layout.stack}>
            <Text style={type.label}>Năm</Text>
            <View style={layout.row}>
              {years.map(value => (
                <Choice key={value} label={String(value)} selected={year === value} onPress={() => setYear(value)} />
              ))}
            </View>
          </View>
        )}
        <View style={layout.stack}>
          <Text style={type.label}>Số buổi mỗi trang</Text>
          <View style={layout.row}>
            {[5, 10, 15].map(value => (
              <Choice key={value} label={value + " buổi"} selected={limit === value} onPress={() => setLimit(value)} />
            ))}
          </View>
        </View>
        <Action label="Áp dụng" tone="primary" onPress={() => apply({
          page: 1, limit, search: search.trim(), ...(month && { month, year }),
        })} />
        <Action label="Xóa bộ lọc" onPress={() => apply(initialFilters)} />
        <Action label="Hủy" onPress={close} />
      </Page>
    </Modal>
  );
}
