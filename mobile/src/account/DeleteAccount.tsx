import type { DeletionPreview } from "@htcoaching/contracts";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { ApiError, userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { SignInActions } from "../auth/LoginScreen";
import type { Login } from "../auth/session";
import { type } from "../theme";
import { Action, Notice, Page } from "../ui/controls";
import { shortDate } from "../ui/dates";
import { QueryContent } from "../ui/QueryContent";
import { Header, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";

const currency = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });

function Group({ title, items }: { title: string; items: string[] }) {
  return (
    <Sheet style={styles.group}>
      <Text accessibilityRole="header" style={type.heading}>{title}</Text>
      {items.map((item, index) => <Text key={index} style={type.body}>{item}</Text>)}
    </Sheet>
  );
}

function Consequences({ preview }: { preview: DeletionPreview }) {
  const { walletBalance, packages, fitnessPlus, deletedGroups, retainedGroups } = preview;
  return (
    <>
      <Notice tone="warning">Thao tác này không thể hoàn tác. Bạn sẽ bị đăng xuất trên mọi thiết bị và mất các quyền lợi còn lại.</Notice>
      <Group title="Quyền lợi sẽ mất" items={[
        "Số dư ví: " + currency.format(walletBalance),
        ...packages.length ? packages.map(entry => entry.package + ", còn " + entry.sessions + " buổi") : ["Không còn buổi tập."],
        fitnessPlus ? "HT Fitness+: " + fitnessPlus.planTitle + ", hết hạn " + shortDate.format(new Date(fitnessPlus.endDate))
          : "Không có gói HT Fitness+ còn hạn.",
      ]} />
      <Group title="Dữ liệu bị xóa" items={deletedGroups} />
      <Group title="Dữ liệu được giữ theo quy định" items={retainedGroups} />
    </>
  );
}

export function DeleteAccount({ onCancel }: { onCancel: () => void }) {
  const { session, profile } = useMember();
  const [accepted, setAccepted] = useState<DeletionPreview>();
  const [reauth, setReauth] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const sending = useRef(false);
  const query = useQuery({
    queryKey: ["deletion-preview", profile.id],
    queryFn: session.customer.deletionPreview,
  });

  const deletion = useMutation({
    mutationFn: ({ acknowledged, seen }: { acknowledged: boolean; seen: DeletionPreview }) => session.deleteAccount(acknowledged, seen),
    onError: async error => {
      if (!(error instanceof ApiError)) return;
      if (error.code === "REAUTH_REQUIRED") {
        setAccepted(undefined);
        setReauth(true);
      }
      if (error.code === "DELETION_LOSS_NOT_ACKNOWLEDGED") {
        setAccepted(undefined);
        await query.refetch();
      }
    },
    onSettled: () => { sending.current = false; },
  });

  async function reauthenticate(login: Login) {
    await session.reauthenticate(login);
    setAccepted(undefined);
    deletion.reset();
    await query.refetch();
    setReauth(false);
  }

  const busy = signingIn || deletion.isPending;
  return (
    <Page tab edge>
      <Header title="Xóa tài khoản" onBack={() => { if (!busy) onCancel(); }} />
      <View style={styles.body}>
        <Text style={type.label}>{profile.name}</Text>
        <QueryContent query={query} loading="Đang kiểm tra quyền lợi…">
          {preview => {
            const losses = preview.walletBalance > 0 || preview.packages.length > 0 || !!preview.fitnessPlus;
            const blocked = busy || query.isFetching;
            return (
              <>
                <Consequences preview={preview} />
                {deletion.isError && !reauth && <Notice>{userMessage(deletion.error)}</Notice>}
                {reauth || preview.requiresRecentLogin ? (
                  <>
                    <Text style={type.body} accessibilityLiveRegion="polite">
                      Để bảo vệ tài khoản, hãy đăng nhập lại bằng đúng tài khoản này rồi xem lại quyền lợi trước khi xóa.
                    </Text>
                    <SignInActions onLogin={reauthenticate} onBusyChange={setSigningIn} />
                  </>
                ) : losses && accepted !== preview ? (
                  <Action big label="Tôi chấp nhận mất các quyền lợi trên" disabled={blocked}
                    onPress={() => setAccepted(preview)} />
                ) : (
                  <>
                    <Text style={type.label} accessibilityLiveRegion="polite">Bạn chắc chắn muốn xóa tài khoản này?</Text>
                    <Action big label="Xóa vĩnh viễn" tone="danger" busy={deletion.isPending} disabled={blocked}
                      onPress={() => {
                        if (sending.current || blocked) return;
                        sending.current = true;
                        deletion.mutate({ acknowledged: losses && accepted === preview, seen: preview });
                      }} />
                  </>
                )}
              </>
            );
          }}
        </QueryContent>
        <Action label="Hủy" disabled={busy} onPress={onCancel} />
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  body: { gap: 20, paddingHorizontal: 16 },
  group: { gap: 6, padding: 16 },
});
