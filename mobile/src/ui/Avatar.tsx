import { StyleSheet, View } from "react-native";
import { font, useTheme } from "../theme";
import { AvatarPhoto } from "./AvatarPhoto";
import { initials } from "./TabIcons";
import { Text } from "./Text";

type Props = { name: string; uri?: string; size?: 40 | 48 | 72 | 144; soft?: boolean; onInk?: boolean };

/** Chữ cái đầu của tên trên nền tròn; `soft` cho người đã xong việc, `onInk` khi nằm trên nền đen. */
export function Avatar({ name, uri, size = 48, soft, onInk }: Props) {
  const c = useTheme();
  return (
    <View style={[styles.box, { minWidth: size, minHeight: size, borderRadius: size / 2,
      backgroundColor: onInk ? c.stair : soft ? c.muted : c.panel }]}>
      <Text style={[styles.text, size === 72 && styles.large, size === 144 && styles.full, { color: soft ? c.secondary : c.white }]}>{initials(name)}</Text>
      <AvatarPhoto uri={uri} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: "center", justifyContent: "center" },
  text: { fontFamily: font.bold, fontSize: 15, lineHeight: 21 },
  large: { fontSize: 24, lineHeight: 32 },
  full: { fontSize: 46, lineHeight: 60 },
});
