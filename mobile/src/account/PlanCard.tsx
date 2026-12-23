import { useQuery } from "@tanstack/react-query";
import { StyleSheet, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { font, type, useTheme } from "../theme";
import { Text } from "../ui/Text";

/** Số buổi còn lại của các gói đang tập. Chưa có gói hoặc chưa tải được thì không chiếm chỗ. */
export function PlanCard() {
  const c = useTheme();
  const { profile, session } = useMember();
  const query = useQuery({
    queryKey: ["training", profile.id], queryFn: () => session.customer.training(), staleTime: 60_000,
  });
  const active = query.data?.packages.filter(item => (item.sessions ?? 0) > 0) ?? [];
  if (!active.length) return null;
  const left = active.reduce((sum, item) => sum + (item.sessions ?? 0), 0);
  return (
    <View style={[styles.card, { backgroundColor: c.panel }]} accessible>
      <View style={styles.name}>
        <Text style={[type.body, { color: c.silver }]}>{active.length > 1 ? active.length + " gói đang tập" : "Gói đang tập"}</Text>
        <Text style={[type.heading, { color: c.white }]}>{active.map(item => item.package).join(", ")}</Text>
      </View>
      <Text style={[type.body, { color: c.silver }]}>
        <Text style={[styles.left, { color: c.white }]}>{left}</Text>  buổi còn lại
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 16, rowGap: 4,
    borderRadius: 22, paddingVertical: 18, paddingHorizontal: 20,
  },
  name: { flexGrow: 1, flexShrink: 1, flexBasis: 140 },
  left: { fontFamily: font.display, fontSize: 36, lineHeight: 44 },
});
