import { useMutation } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { View } from "react-native";
import { userMessage } from "../api/client";
import { useMember } from "../auth/member";
import { Input } from "../ui/Inputs";
import { Sheet } from "../ui/Surfaces";
import { type } from "../theme";
import { Action, Notice } from "../ui/controls";
import { layout } from "../ui/QueryContent";
import { Text } from "../ui/Text";
import { useOffline } from "../ui/useOffline";

export function ExerciseSuggestion() {
  const { session } = useMember();
  const offline = useOffline();
  const sending = useRef(false);
  const [expanded, setExpanded] = useState(false);
  const [name, setName] = useState("");
  const suggestion = useMutation({
    networkMode: "always",
    mutationFn: session.workouts.suggest,
    onSuccess: () => setName(""),
    onSettled: () => { sending.current = false; },
  });
  const disabled = offline || name.trim().length < 2;
  function submit() {
    if (sending.current || disabled) return;
    sending.current = true;
    suggestion.mutate(name.trim());
  }
  if (!expanded) return <Action label="Góp ý bài tập" onPress={() => setExpanded(true)} />;
  return (
    <Sheet style={{ padding: 16, gap: 12 }}>
      <Text style={type.heading} accessibilityRole="header">Góp ý bài tập</Text>
      <Input label="Tên bài muốn bổ sung" value={name} maxLength={160} editable={!suggestion.isPending}
        onChangeText={text => { setName(text); suggestion.reset(); }} />
      {name.length > 0 && name.trim().length < 2 && <Text style={type.small}>Nhập tên bài từ 2 ký tự.</Text>}
      {offline && <Notice tone="offline">Kết nối mạng để gửi góp ý.</Notice>}
      {suggestion.error && <Notice>{userMessage(suggestion.error)}</Notice>}
      {suggestion.isSuccess && <Notice success>Đã gửi góp ý. Cảm ơn bạn!</Notice>}
      <View style={layout.row}>
        <Action label="Thu gọn" disabled={suggestion.isPending} onPress={() => setExpanded(false)} />
        <Action label="Gửi góp ý" tone="primary" busy={suggestion.isPending} disabled={disabled} onPress={submit} />
      </View>
    </Sheet>
  );
}
