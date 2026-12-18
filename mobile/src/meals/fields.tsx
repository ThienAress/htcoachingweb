import { useQuery } from "@tanstack/react-query";
import Check from "lucide-react-native/icons/check";
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";
import { useMember } from "../auth/AuthGate";
import { color, radius, size, space, type } from "../theme";
import { Action } from "../ui/controls";
import { layout, Pager, QueryContent } from "../ui/QueryContent";

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={styles.field}>
      <Text style={type.label}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={color.secondary}
        style={[styles.input, props.multiline && styles.multi]} {...props} />
    </View>
  );
}

type ChoiceProps = {
  label: string; selected: boolean; onPress: () => void; pair?: boolean;
  disabled?: boolean; multiple?: boolean; accessibilityLabel?: string;
};

export function Choice({ label, selected, onPress, pair, disabled, multiple, accessibilityLabel }: ChoiceProps) {
  return (
    <Pressable accessibilityRole={multiple ? "checkbox" : "radio"}
      disabled={disabled} accessibilityState={{ checked: selected, disabled: !!disabled }}
      accessibilityLabel={accessibilityLabel ?? label} onPress={onPress}
      style={({ pressed }) => [styles.option, pair && styles.pair, selected && styles.checked,
        pressed && styles.pressed, disabled && !selected && styles.inactive]}>
      {selected && <Check size={18} color={color.primary} />}
      <Text style={[styles.label, selected && styles.activeLabel]}>{label}</Text>
    </Pressable>
  );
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
      <QueryContent query={query} loading="Đang tải danh sách…">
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

const styles = StyleSheet.create({
  field: { gap: space.xs },
  input: {
    ...type.body, color: color.text, minHeight: size.touch, backgroundColor: color.surface,
    borderWidth: 1, borderColor: color.strongBorder, borderRadius: radius.md, padding: space.md,
  },
  multi: { minHeight: 100, textAlignVertical: "top" },
  option: {
    alignSelf: "stretch",
    minHeight: size.touch, flexGrow: 1, flexBasis: "28%", justifyContent: "center", padding: space.sm,
    borderRadius: radius.md, borderColor: color.border,
    backgroundColor: color.surface, borderWidth: 1, flexDirection: "row", gap: space.xs, alignItems: "center",
  },
  pair: { flexBasis: "42%" },
  label: { ...type.small, fontFamily: type.label.fontFamily, color: color.text, flexShrink: 1, textAlign: "center" },
  activeLabel: { color: color.primary },
  checked: { backgroundColor: color.subtle, borderColor: color.primary },
  pressed: { backgroundColor: color.muted },
  inactive: { backgroundColor: color.muted, opacity: 0.7 },
});
