import Check from "lucide-react-native/icons/check";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { ConfirmSheet } from "../coach/ConfirmSheet";
import { type, useTheme } from "../theme";
import { Action, Page } from "../ui/controls";
import { Header, ListRow, Sheet } from "../ui/Surfaces";
import { PrivacyLink } from "../ui/PrivacyLink";
import { Text } from "../ui/Text";
import { readChoice, saveChoice } from "./choices";

/** Lựa chọn đồng ý chỉ lưu trên máy này, nên rút lại cũng chỉ có hiệu lực trên máy này. */
export function Privacy({ back, memory, withdrawn }: { back: () => void; memory: () => void; withdrawn: () => void }) {
  const c = useTheme();
  const { profile } = useMember();
  const agreed = readChoice("agreed", profile.id);
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);

  function withdraw() {
    saveChoice("agreed", profile.id, false);
    // Không xóa được dấu đồng ý thì phải nói ra, không để khách tưởng đã rút.
    if (readChoice("agreed", profile.id)) setFailed(true);
    else withdrawn();
  }

  return (
    <Page tab edge>
      <Header title="Quyền riêng tư của trợ lý" backLabel="Quay lại lịch sử" onBack={back} />
      <Sheet one flat style={{ gap: 24 }}>
        <View style={{ gap: 12 }}>
          <Text style={[type.title, { color: c.text }]} accessibilityRole="header">Dữ liệu gửi cho AI</Text>
          <Text style={[type.body, { color: c.text }]}>
            Để trả lời, HT Coaching gửi tin nhắn và dữ liệu tập luyện liên quan của bạn cho DeepSeek và Google Gemini.
          </Text>
          <Text style={[type.body, { color: c.text }]}>
            Khi bật tìm kiếm thông minh, câu hỏi đã lọc được gửi thêm tới Brave Search.
          </Text>
          <PrivacyLink label="Đọc Quyền riêng tư" />
        </View>
        {agreed ? (
          <View accessible style={[styles.state, { backgroundColor: c.successBg }]}>
            <Check size={20} color={c.success} />
            <Text style={[type.body, { flex: 1, color: c.success }]}>Bạn đã đồng ý trên máy này.</Text>
          </View>
        ) : (
          <View accessible style={[styles.state, { backgroundColor: c.muted }]}>
            <Text style={[type.body, { flex: 1, color: c.text }]}>
              Bạn chưa đồng ý trên máy này. Trợ lý sẽ hỏi trước câu đầu tiên.
            </Text>
          </View>
        )}
        <View style={{ borderRadius: 20, backgroundColor: c.muted }}>
          <ListRow title="Trí nhớ AI" hint="Chọn điều trợ lý được nhớ về bạn" onPress={memory} />
        </View>
        {agreed && <Action big label="Rút lại đồng ý" onPress={() => { setFailed(false); setAsking(true); }} />}
      </Sheet>
      {asking && (
        <ConfirmSheet title="Rút lại đồng ý?" confirm="Rút lại" cancel="Giữ nguyên" close={() => setAsking(false)}
          text="HT Assistant sẽ ngừng nhận câu hỏi trên máy này. Các cuộc trò chuyện cũ vẫn còn. Muốn dùng lại, bạn chỉ cần đồng ý lần nữa."
          error={failed ? "Chưa rút lại được trên máy này. Hãy thử lại." : undefined} onConfirm={withdraw} />
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  state: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 14 },
});
