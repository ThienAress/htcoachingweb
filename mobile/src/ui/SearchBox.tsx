import Search from "lucide-react-native/icons/search";
import X from "lucide-react-native/icons/x";
import { useTheme } from "../theme";
import { Input } from "./Inputs";
import { IconButton } from "./Surfaces";

/** Ô tìm trong danh sách đã tải, có nút xóa chữ đang gõ. */
export function SearchBox({ label, value, onChange }: { label: string; value: string; onChange: (text: string) => void }) {
  const c = useTheme();
  return (
    <Input label={label} hideLabel placeholder={label} value={value} maxLength={100}
      onChangeText={onChange} returnKeyType="search" autoCorrect={false} boxStyle={!!value && { paddingRight: 2 }}
      leading={<Search size={20} color={c.secondary} />} trailing={!!value && (
        <IconButton label="Xóa ô tìm" onPress={() => onChange("")} style={{ backgroundColor: "transparent" }}>
          <X size={20} color={c.secondary} />
        </IconButton>
      )} />
  );
}
