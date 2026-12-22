import type { DeletionPreview } from "@htcoaching/contracts";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Text, View } from "react-native";
import { ApiError, userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { SignInActions } from "../auth/LoginScreen";
import type { Login } from "../auth/session";
import { type } from "../theme";
import { Action, Notice, Page } from "../ui/controls";
import { shortDate } from "../ui/dates";
import { layout, QueryContent } from "../ui/QueryContent";

const currency = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });

function Consequences({ preview }: { preview: DeletionPreview }) {
  const { walletBalance, packages, fitnessPlus, deletedGroups, retainedGroups } = preview;
  return (
    <>
      <Notice>Thao tác này không thể hoàn tác. Bạn sẽ bị đăng xuất trên mọi thiết bị và mất các quyền lợi còn lại.</Notice>
      <View style={layout.card}>
        <Text accessibilityRole="header" style={type.heading}>Quyền lợi sẽ mất</Text>
        <Text style={type.label}>Số dư ví: {currency.format(walletBalance)}</Text>
        {packages.length ? packages.map((entry, index) => (
          <Text key={index} style={type.body}>{entry.package} · Còn {entry.sessions} buổi</Text>
        )) : <Text style={type.body}>Không còn buổi tập.</Text>}
        <Text style={type.body}>{fitnessPlus
          ? "HT Fitness+ · " + fitnessPlus.planTitle + " · Hết hạn " + shortDate.format(new Date(fitnessPlus.endDate))
          : "Không có gói HT Fitness+ còn hạn."}</Text>
      </View>
      <View style={layout.card}>
        <Text accessibilityRole="header" style={type.heading}>Dữ liệu bị xoá</Text>
        {deletedGroups.map(group => <Text key={group} style={type.body}>{group}</Text>)}
      </View>
      <View style={layout.card}>
        <Text accessibilityRole="header" style={type.heading}>Dữ liệu được giữ theo quy định</Text>
        {retainedGroups.map(group => <Text key={group} style={type.body}>{group}</Text>)}
      </View>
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
    mutationFn: (acknowledged: boolean) => session.deleteAccount(acknowledged),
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
    <Page tab>
      <Text style={type.screen} accessibilityRole="header">Xoá tài khoản</Text>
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
                    Để bảo vệ tài khoản, hãy đăng nhập lại bằng đúng tài khoản này rồi xem lại quyền lợi trước khi xoá.
                  </Text>
                  <SignInActions onLogin={reauthenticate} onBusyChange={setSigningIn} />
                </>
              ) : losses && accepted !== preview ? (
                <Action label="Tôi chấp nhận mất các quyền lợi trên" disabled={blocked}
                  onPress={() => setAccepted(preview)} />
              ) : (
                <>
                  <Text style={type.label} accessibilityLiveRegion="polite">Bạn chắc chắn muốn xoá tài khoản này?</Text>
                  <Action label="Xoá vĩnh viễn" tone="danger" busy={deletion.isPending} disabled={blocked}
                    onPress={() => {
                      if (sending.current || blocked) return;
                      sending.current = true;
                      deletion.mutate(losses && accepted === preview);
                    }} />
                </>
              )}
            </>
          );
        }}
      </QueryContent>
      <Action label="Huỷ" disabled={busy} onPress={onCancel} />
    </Page>
  );
}
