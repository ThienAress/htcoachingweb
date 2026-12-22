import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import Bell from "lucide-react-native/icons/bell";
import { Pressable, StyleSheet, Text } from "react-native";
import { useMember } from "../auth/AuthGate";
import { color, radius, size, space, type } from "../theme";

export function useInbox(status: "all" | "unread" = "all", page = 1) {
  const { profile, session } = useMember();
  return useQuery({
    queryKey: ["notifications", profile.id, status, page],
    queryFn: () => session.customer.notifications(status, page),
    staleTime: 20_000,
  });
}

export function NotificationBell() {
  const unread = useInbox().data?.unreadCount;
  return (
    <Pressable accessibilityRole="button"
      accessibilityLabel={unread === undefined ? "Thông báo" : "Thông báo, " + unread + " chưa đọc"}
      style={({ pressed }) => [styles.bell, pressed && styles.pressed]}
      onPress={() => router.push("/notifications")}>
      <Bell size={size.icon} color={color.text} />
      {!!unread && <Text style={styles.count}>{unread > 99 ? "99+" : unread}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bell: {
    minWidth: size.touch, minHeight: size.touch, justifyContent: "center", alignItems: "center",
    borderRadius: radius.lg, backgroundColor: color.surface, borderWidth: 1, borderColor: color.border,
  },
  pressed: { backgroundColor: color.muted },
  count: {
    ...type.caption, color: color.surface, backgroundColor: color.primary, position: "absolute",
    right: -space.xs, top: -space.xs, minWidth: 20, paddingHorizontal: space.xs,
    textAlign: "center", borderRadius: radius.md,
  },
});
