import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import { useMember } from "../auth/member";
import { type } from "../theme";
import { Action } from "../ui/controls";
import { Chip, Input as Field } from "../ui/Inputs";
import { layout, Pager, QueryContent } from "../ui/QueryContent";
import { Text } from "../ui/Text";

export { Field };

type ChoiceProps = {
  label: string; selected: boolean; onPress: () => void; pair?: boolean;
  disabled?: boolean; multiple?: boolean; accessibilityLabel?: string;
};

export function Choice({ pair, ...props }: ChoiceProps) {
  return <Chip {...props} style={{ alignSelf: "stretch", flexGrow: 1, flexBasis: pair ? "42%" : "28%" }} />;
}

type Catalog = "plans" | "recipes" | "foods";
type Props = { kind: Catalog; onSelect: (item: { id: string; label: string }) => void; disabled?: boolean };

export function CatalogPicker({ kind, onSelect, disabled }: Props) {
  const { profile, session: { meals } } = useMember();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [value, setValue] = useState("");
  const query = useQuery({
    queryKey: ["meal-options", profile.id, kind, page, search],
    queryFn: async () => {
      if (kind === "foods") return meals.foods(search, page);
      if (kind === "plans") {
        const result = await meals.plans(page);
        return { ...result, items: result.items.map(({ id, title }) => ({ id, label: title })) };
      }
      const result = await meals.recipes(search, page);
      return { ...result, items: result.items.map(({ id, name }) => ({ id, label: name })) };
    },
  });
  const run = () => {
    setPage(1);
    setSearch(value.trim());
  };
  return (
    <View style={layout.stack}>
      {kind !== "plans" && (
        <>
          <Field label={kind === "foods" ? "Tìm thực phẩm" : "Tìm công thức"} value={value}
            maxLength={100} onChangeText={setValue} onSubmitEditing={run} returnKeyType="search" />
          <Action label="Tìm" onPress={run} disabled={disabled} />
        </>
      )}
      <QueryContent part query={query} loading="Đang tải danh sách…">
        {data => (
          <>
            {!data.items.length && <Text style={type.small}>
              {kind === "plans" ? "Bạn chưa có thực đơn đã lưu." : "Chưa có kết quả phù hợp."}
            </Text>}
            {data.items.map(item => (
              <Action key={item.id} label={item.label} disabled={disabled}
                onPress={() => onSelect(item)} />
            ))}
            <Pager page={page} onPage={setPage} count={Math.ceil(data.total / data.limit)} disabled={disabled} />
          </>
        )}
      </QueryContent>
    </View>
  );
}
