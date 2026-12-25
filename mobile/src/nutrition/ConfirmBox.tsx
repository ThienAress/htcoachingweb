import type { ReactNode } from "react";
import { View } from "react-native";
import { type, useTheme } from "../theme";
import { Action, Notice } from "../ui/controls";
import { Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";

export function ConfirmBox({ text, error, cancel, busy, onCancel, children }: {
  text: string; error?: string; cancel: string; busy: boolean; onCancel: () => void; children: ReactNode;
}) {
  const c = useTheme();
  return (
    <Sheet style={{ backgroundColor: c.muted, padding: 16, gap: 12 }}>
      <Text style={type.body} accessibilityLiveRegion="polite">{text}</Text>
      {!!error && <Notice>{error}</Notice>}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Action label={cancel} disabled={busy} onPress={onCancel} style={{ backgroundColor: c.surface }} />
        <View style={{ flexGrow: 1 }}>{children}</View>
      </View>
    </Sheet>
  );
}
