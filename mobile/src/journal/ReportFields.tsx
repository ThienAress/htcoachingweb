import { Text, View } from "react-native";
import { ApiError, userMessage } from "../api/client";
import { Field } from "../meals/fields";
import { type } from "../theme";
import { Action, Notice } from "../ui/controls";
import { layout } from "../ui/QueryContent";
import { invalidNumber, type Numeric } from "./numbers";

export function NumberField({ spec, value, disabled, change }: {
  spec: Numeric; value: string; disabled: boolean; change: (next: string) => void;
}) {
  return (
    <View>
      <Field label={spec.label} maxLength={16} value={value} editable={!disabled}
        keyboardType={spec.integer ? "number-pad" : "decimal-pad"} onChangeText={change} />
      {invalidNumber(value, spec) && (
        <Notice>{`Nhập số${spec.integer ? " nguyên" : ""} từ ${spec.min} đến ${spec.max}.`}</Notice>
      )}
    </View>
  );
}

export function ConfirmMissing({ labels, send, cancel }: {
  labels: string[]; send: () => void; cancel: () => void;
}) {
  return (
    <View style={layout.stack}>
      <Text style={type.body} accessibilityRole="alert">Bạn chưa nhập {labels.join(", ")}.</Text>
      <Text style={type.label}>Bạn vẫn muốn gửi cho HLV?</Text>
      <View style={layout.row}>
        <Action label="Nhập thêm" onPress={cancel} />
        <Action label="Vẫn gửi" onPress={send} tone="primary" />
      </View>
    </View>
  );
}

export function SaveFailure({ error, retry, reload }: {
  error: Error; retry: () => void; reload: () => void;
}) {
  const conflict = error instanceof ApiError && error.status === 409;
  return (
    <View style={layout.stack}>
      <Notice>{userMessage(error)}</Notice>
      {conflict ? (
        <>
          <Text style={type.small}>Tải bản mới sẽ thay thế phần bạn đang nhập.</Text>
          <Action label="Tải bản mới" onPress={reload} />
        </>
      ) : <Action label="Thử lưu lại" onPress={retry} />}
    </View>
  );
}
