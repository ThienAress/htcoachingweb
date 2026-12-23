import { useMutation } from "@tanstack/react-query";
import Play from "lucide-react-native/icons/play";
import { Linking, View } from "react-native";
import { userMessage } from "../api/client";
import { useTheme } from "../theme";
import { Action, Notice } from "../ui/controls";
import { useOffline } from "../ui/useOffline";

/** Mở video bằng ứng dụng ngoài. `find` lấy đường dẫn ngay trước khi mở vì video riêng tư chỉ mở được vài phút. */
export function VideoLink({ label, spoken, find }: { label: string; spoken: string; find: () => string | Promise<string> }) {
  const c = useTheme();
  const offline = useOffline();
  const open = useMutation({ networkMode: "always", mutationFn: async () => { await Linking.openURL(await find()); } });
  return (
    <View style={{ gap: 8 }}>
      {open.error && <Notice>{userMessage(open.error, "Không mở được video. Vui lòng thử lại.")}</Notice>}
      <Action small label={label} accessibilityLabel={spoken} busy={open.isPending} disabled={offline}
        icon={<Play size={18} color={offline ? c.secondary : c.text} />} style={{ alignSelf: "flex-start" }} onPress={() => open.mutate()} />
    </View>
  );
}
