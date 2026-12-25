import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import Bell from "lucide-react-native/icons/bell";
import { View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { useTheme } from "../theme";
import { IconButton } from "../ui/Surfaces";

export function useInbox(status: "all" | "unread" = "all", page = 1) {
  const { profile, session } = useMember();
  return useQuery({
    queryKey: ["notifications", profile.id, status, page],
    queryFn: () => session.customer.notifications(status, page),
    staleTime: 20_000,
  });
}

export function NotificationBell({ ink = false }: { ink?: boolean }) {
  const c = useTheme();
  const inbox = useInbox();
  const unread = inbox.isSuccess ? inbox.data.unreadCount : undefined;
  return (
    <IconButton label={unread === undefined ? "Thông báo" : "Thông báo, " + unread + " chưa đọc"}
      ink={ink} onPress={() => router.push("/notifications")}>
      <Bell size={22} color={ink ? c.white : c.text} />
      {!!unread && <View style={{
        position: "absolute", right: 10, top: 9, width: 14, height: 14, borderRadius: 7,
        borderWidth: 2, borderColor: ink ? c.ink3 : c.surface, backgroundColor: c.brand,
      }} />}
    </IconButton>
  );
}
