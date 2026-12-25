import type { CoachCheckin } from "@htcoaching/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { ApiError, userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { SignInActions } from "../auth/LoginScreen";
import { type, useTheme } from "../theme";
import { Avatar } from "../ui/Avatar";
import { Action, Notice } from "../ui/controls";
import { dateTime } from "../ui/dates";
import { BottomSheet } from "../ui/Surfaces";
import { CheckinForm } from "./CheckinForm";
import { checkAccess, useCheckinMutation, useReceipt } from "./queries";
import { SheetTitle } from "./SheetTitle";
import { Text } from "../ui/Text";

type Props = {
  item: CoachCheckin;
  close: () => void;
  onSaved: (message: string) => void;
};

export function CheckinDetail({ item, close, onSaved }: Props) {
  const c = useTheme();
  const { session, canDelete, profile } = useMember();
  const client = useQueryClient();
  const { replace } = useReceipt();
  const [edit, setEdit] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  const remove = useCheckinMutation(() => session.checkins.remove(item.id), () => {
    replace(item.id, null);
    onSaved("Đã xóa check-in. " + item.name + " được hoàn lại 1 buổi.");
  });
  const reauth = remove.error instanceof ApiError && remove.error.code === "REAUTH_REQUIRED";
  const busy = signingIn || remove.busy;

  function back() {
    if (busy) return;
    if (confirm) {
      remove.reset();
      setConfirm(false);
    } else close();
  }

  if (edit) {
    return <CheckinForm target={item} onCancel={() => setEdit(false)}
      onSaved={updated => onSaved("Đã lưu thay đổi check-in của " + updated.name)} />;
  }

  const facts = [
    ["Thời gian", dateTime.format(new Date(item.time))], ["Nhóm cơ", item.muscle],
    ["Ghi chú", item.note || "Không có ghi chú"], ["Còn lại sau buổi này", item.remainingSessions + " buổi"],
  ] as const;
  return (
    <BottomSheet label={confirm ? "Xóa check-in này?" : "Thông tin check-in"} close={back}>
      <SheetTitle title={confirm ? "Xóa check-in này?" : item.name} hint={confirm ? item.name + ", " + item.package : item.package}
        leading={confirm ? undefined : <Avatar name={item.name} />} closeLabel="Đóng thông tin check-in" disabled={busy} onClose={close} />
      <View style={[styles.facts, { backgroundColor: c.muted }]}>
        {facts.map(([title, value]) => (
          <View key={title}>
            <Text style={type.small}>{title}</Text>
            <Text style={type.label}>{value}</Text>
          </View>
        ))}
      </View>
      {canDelete && confirm ? (
        <>
          <Notice tone="warning">Xóa check-in sẽ hoàn 1 buổi cho khách. Bạn không thể hoàn tác.</Notice>
          {reauth ? (
            <>
              <Text style={type.heading}>Đăng nhập lại để xóa</Text>
              <Text style={type.body}>Dùng đúng tài khoản quản trị để xác nhận xóa buổi tập này.</Text>
              <SignInActions adminSession={session} onBusyChange={setSigningIn} onLogin={async login => {
                if (!active.current) return;
                try {
                  await session.reauthenticate(login);
                  if (!active.current) return;
                  void client.invalidateQueries({ queryKey: ["devices", profile.id] });
                  remove.submit();
                } catch (error) {
                  checkAccess(error, session);
                  throw error;
                }
              }} />
            </>
          ) : (
            <>
              {remove.error && <Notice>{userMessage(remove.error)}</Notice>}
              <Action label={remove.busy ? "Đang xóa…" : "Xác nhận xóa"} tone="danger"
                busy={busy} onPress={remove.submit} />
            </>
          )}
          <Action label="Giữ lại" disabled={busy} onPress={back} />
        </>
      ) : (
        <>
          <Action big label="Sửa check-in" tone="primary" onPress={() => setEdit(true)} />
          {canDelete ? (
            <Action label="Xóa check-in" tone="danger" onPress={() => setConfirm(true)} />
          ) : (
            <Text style={type.small}>Chọn nhầm khách? Báo quản trị viên xóa check-in để hoàn lại buổi cho khách.</Text>
          )}
        </>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  facts: { gap: 12, padding: 16, borderRadius: 16 },
});
