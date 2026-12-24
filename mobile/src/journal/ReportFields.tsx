import { View } from "react-native";
import { ApiError, keptMessage } from "../api/client";
import { ConfirmBox } from "../nutrition/ConfirmBox";
import { type } from "../theme";
import { Action, Notice } from "../ui/controls";
import { layout } from "../ui/QueryContent";
import { Text } from "../ui/Text";

export function ConfirmMissing({ labels, send, cancel }: {
  labels: string[]; send: () => void; cancel: () => void;
}) {
  return (
    <ConfirmBox text={`Bạn chưa nhập ${labels.join(", ").toLocaleLowerCase("vi-VN")}. Bạn vẫn muốn gửi cho HLV?`} cancel="Nhập thêm" busy={false}
      onCancel={cancel}>
      <Action label="Vẫn gửi" onPress={send} tone="primary" />
    </ConfirmBox>
  );
}

/** verb "gửi" dành cho việc gửi tới HLV, để khách biết HLV chưa nhận được. */
export function SaveFailure({ error, retry, reload, verb = "lưu" }: {
  error: Error; retry: () => void; reload: () => void; verb?: "gửi" | "lưu";
}) {
  const conflict = error instanceof ApiError && error.status === 409;
  return (
    <View style={layout.stack}>
      <Notice>{keptMessage(error, verb)}</Notice>
      {conflict ? (
        <>
          <Text style={type.small}>Tải bản mới sẽ thay thế phần bạn đang nhập.</Text>
          <Action label="Tải bản mới" onPress={reload} />
        </>
      ) : <Action label={`Thử ${verb} lại`} onPress={retry} />}
    </View>
  );
}
