import type { Me } from "@htcoaching/contracts";
import { roleLabels } from "@htcoaching/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Monitor from "lucide-react-native/icons/monitor";
import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { color, size, space, type } from "../theme";
import { Action, Loading, Notice, Page } from "../ui/controls";
import { LoginScreen } from "./LoginScreen";
import type { Session } from "./session";

type Member = { profile: Me; session: Session };
const MemberContext = createContext<Member | null>(null);

export function useMember() {
  const member = useContext(MemberContext);
  if (!member) throw new Error("Cần đăng nhập để xem tài khoản.");
  return member;
}

function Customer({ children, profile, session }: Member & { children: ReactNode }) {
  // Một bộ nhớ đệm riêng cho mỗi phiên, kể cả khi đăng nhập lại cùng tài khoản.
  const [client] = useState(() => new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false, gcTime: 0 } },
  }));
  useEffect(() => () => client.clear(), [client]);
  return (
    <MemberContext.Provider value={{ profile, session }}>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </MemberContext.Provider>
  );
}

function Logout({ session }: { session: Session }) {
  const [busy, setBusy] = useState(false);
  return (
    <Action label="Đăng xuất" busy={busy} onPress={() => {
      setBusy(true);
      void session.logout();
    }} />
  );
}

type Props = { children: ReactNode; session: Session };

export function AuthGate({ children, session }: Props) {
  const state = useSyncExternalStore(session.subscribe, session.snapshot);
  useEffect(() => { void session.restore(); }, [session]);

  if (state.phase === "guest") return <LoginScreen session={session} accountDeleted={state.accountDeleted} />;
  if (state.phase === "clearFailed") {
    return (
      <Page>
        <Notice>Chưa xóa được phiên trên thiết bị. Hãy mở khóa thiết bị rồi thử lại.</Notice>
        <Action label="Thử lại" onPress={() => session.logout()} />
      </Page>
    );
  }
  if (state.phase === "unavailable") {
    return (
      <Page>
        <Notice>{state.message}</Notice>
        <Action label="Thử lại" tone="primary" onPress={() => session.restore()} />
        <Logout session={session} />
      </Page>
    );
  }
  if (state.phase !== "active") return <Page><Loading label="Đang kiểm tra phiên đăng nhập…" /></Page>;
  const { profile } = state;
  if (profile.role !== "user") {
    return (
      <Page>
        <View style={styles.staff}>
          <Monitor color={color.primary} size={size.touch} />
          <Text style={type.small}>{roleLabels[profile.role]}</Text>
          <Text style={type.screen} accessibilityRole="header">Tài khoản này làm việc trên web</Text>
          <Text style={type.body}>
            Ứng dụng dành cho khách hàng. Huấn luyện viên và quản trị viên tiếp tục dùng bản web HT Coaching trên máy tính.
          </Text>
        </View>
        <Logout session={session} />
      </Page>
    );
  }
  return <Customer session={session} profile={profile}>{children}</Customer>;
}

const styles = StyleSheet.create({
  staff: { flexGrow: 1, justifyContent: "center", gap: space.lg },
});
