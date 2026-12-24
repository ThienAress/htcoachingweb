import { roleLabels } from "@htcoaching/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Monitor from "lucide-react-native/icons/monitor";
import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { ApiError } from "../api/client";
import { FormWorkProvider } from "../coach/formWork";
import { MeasureWorkProvider } from "../coach/measureWork";
import { OnlineWorkProvider } from "../coach/onlineWork";
import { PlanWorkProvider } from "../coach/planWork";
import { F1WorkProvider } from "../f1/work";
import { IntroScreen } from "../intro/IntroScreen";
import { introSeen, markIntroSeen } from "../intro/seen";
import { AssessWorkProvider } from "../selfAssessment/work";
import { size, space, type, useTheme } from "../theme";
import { CatalogContext } from "../ui/CatalogAccess";
import { Action, Loading, Notice, Page } from "../ui/controls";
import { LoadFailure } from "../ui/LoadFailure";
import { useReconnect } from "../ui/useReconnect";
import { LoginScreen } from "./LoginScreen";
import { MemberContext, type SignedIn } from "./member";
import type { Session } from "./session";
import { UpdateScreen } from "./UpdateScreen";
import { useCapabilities } from "./useCapabilities";
import { Text } from "../ui/Text";

export { useMember } from "./member";

function Workspace({ children, profile, session }: SignedIn & { children: ReactNode }) {
  // Một bộ nhớ đệm riêng cho mỗi phiên, kể cả khi đăng nhập lại cùng tài khoản.
  const [client] = useState(() => new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false, gcTime: 0 } },
  }));
  useEffect(() => () => client.clear(), [client]);
  return (
    <QueryClientProvider client={client}>
      <Capabilities profile={profile} session={session}>{children}</Capabilities>
    </QueryClientProvider>
  );
}

function Logout({ session, big }: { session: Session; big?: boolean }) {
  const [busy, setBusy] = useState(false);
  return (
    <Action big={big} label="Đăng xuất" busy={busy} onPress={() => {
      setBusy(true);
      void session.logout();
    }} />
  );
}

/** Mở app lúc mất mạng: có mạng lại thì tự kiểm tra phiên, không cần bấm. */
function Unavailable({ session, message, offline }: { session: Session; message: string; offline?: boolean }) {
  useReconnect(useCallback(() => { void session.restore(); }, [session]));
  return (
    <Page>
      <LoadFailure error={new ApiError(message, offline ? 0 : 400)} title="Chưa mở được HT Coaching" retry={() => { void session.restore(); }} />
      <Logout session={session} />
    </Page>
  );
}

type Props = { children: ReactNode; session: Session };

export function AuthGate({ children, session }: Props) {
  const state = useSyncExternalStore(session.subscribe, session.snapshot);
  const [introduced, setIntroduced] = useState(introSeen);
  useEffect(() => { void session.restore(); }, [session]);

  if (state.phase === "guest") {
    if (introduced || state.accountDeleted) return <LoginScreen session={session} accountDeleted={state.accountDeleted} />;
    return <IntroScreen onDone={() => { markIntroSeen(); setIntroduced(true); }} />;
  }
  if (state.phase === "clearFailed") {
    return (
      <Page>
        <Notice>Chưa xóa được phiên trên thiết bị. Hãy mở khóa thiết bị rồi thử lại.</Notice>
        <Action label="Thử lại" onPress={() => session.logout()} />
      </Page>
    );
  }
  if (state.phase === "outdated") return <UpdateScreen>{state.signedIn && <Logout big session={session} />}</UpdateScreen>;
  if (state.phase === "unavailable") return <Unavailable session={session} message={state.message} offline={state.offline} />;
  if (state.phase !== "active") return <Page><Loading label="Đang kiểm tra phiên đăng nhập…" /></Page>;
  return <Workspace key={state.profile.id} session={session} profile={state.profile}>{children}</Workspace>;
}

function Capabilities({ children, profile, session }: SignedIn & { children: ReactNode }) {
  const c = useTheme();
  const [customer, setCustomer] = useState(false);
  const { data, error, denied, isFetching, refetch } = useCapabilities({ profile, session });

  if (!data || (denied && data.clientsEnabled && !customer && !data.checkinEnabled && !data.mealFeedEnabled)) {
    if (!error) return <Page><Loading label="Đang kiểm tra quyền truy cập…" /></Page>;
    return (
      <Page>
        <LoadFailure error={error} title="Chưa mở được HT Coaching" busy={isFetching} retry={() => { void refetch(); }} />
        <Logout session={session} />
      </Page>
    );
  }

  const mode = data.coachMode && !(customer && data.customerMode) ? "coach" : "customer";
  const switchMode = data.customerMode && data.coachMode ? () => setCustomer(value => !value) : undefined;
  const checkinEnabled = mode === "coach" && data.checkinEnabled;
  const mealFeedEnabled = mode === "coach" && data.mealFeedEnabled === true;
  const clientsEnabled = mode === "coach" && !denied && data.clientsEnabled === true;
  const f1Enabled = clientsEnabled && data.f1Enabled === true;
  if (mode === "coach" ? !checkinEnabled && !mealFeedEnabled && !clientsEnabled : !data.customerMode) {
    return (
      <Page>
        <View style={styles.staff}>
          <Monitor color={c.primary} size={size.touch} />
          <Text style={type.small}>{roleLabels[profile.role === "user" ? "trainer" : profile.role]}</Text>
          <Text style={type.screen} accessibilityRole="header">Tài khoản này làm việc trên web</Text>
          <Text style={type.body}>Check-in trên app chưa bật cho tài khoản của bạn. Hãy tiếp tục dùng bản web HT Coaching trên máy tính.</Text>
          {switchMode && <Action label="Chuyển sang Khách" tone="primary" onPress={switchMode} />}
        </View>
        <Logout session={session} />
      </Page>
    );
  }
  const canDelete = mode === "coach" && data.canDelete;
  const assistantEnabled = mode === "customer" && !denied && data.assistantEnabled === true;
  const mealScanEnabled = mode === "customer" && data.mealScanEnabled === true;
  return (
    <MemberContext.Provider key={mode + canDelete} value={{
      profile, session, mode, canDelete, checkinEnabled, clientsEnabled, f1Enabled, mealFeedEnabled, mealScanEnabled, assistantEnabled,
      switchMode,
    }}>
      <CatalogContext.Provider value={{ mode, cacheKey: profile.id, workouts: session.workouts, nutrition: session.nutrition }}>
        <PlanWorkProvider><MeasureWorkProvider><OnlineWorkProvider>
          <AssessWorkProvider><F1WorkProvider><FormWorkProvider>{children}</FormWorkProvider></F1WorkProvider></AssessWorkProvider>
        </OnlineWorkProvider></MeasureWorkProvider></PlanWorkProvider>
      </CatalogContext.Provider>
    </MemberContext.Provider>
  );
}

const styles = StyleSheet.create({
  staff: { flexGrow: 1, justifyContent: "center", gap: space.lg },
});
