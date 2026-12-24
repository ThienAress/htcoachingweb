import type { MyContract } from "@htcoaching/contracts";
import { useMutation } from "@tanstack/react-query";
import Check from "lucide-react-native/icons/check";
import RotateCcw from "lucide-react-native/icons/rotate-ccw";
import { useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { keptMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { type, useTheme } from "../theme";
import { Action, Notice, Page } from "../ui/controls";
import { Header, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { useOffline } from "../ui/useOffline";
import { hasInk, type Stroke } from "./signature";
import { SignaturePad, signaturePng, type PadSize } from "./SignaturePad";

/** `check` tải lại hợp đồng sau một lần ký chưa rõ kết quả, để không ai phải ký hai lần. */
export function SignContract({ contract, back, signed, check }: {
  contract: MyContract; back: () => void; signed: (contract: MyContract) => void; check: () => Promise<unknown>;
}) {
  const c = useTheme();
  const { session: { contracts } } = useMember();
  const offline = useOffline();
  const [accepted, setAccepted] = useState(false);
  const [drawing, setDrawing] = useState<{ strokes: Stroke[]; size?: PadSize }>({ strokes: [] });
  const [still, setStill] = useState(false);
  const active = useRef(false);
  const { strokes, size } = drawing;
  const sign = useMutation({
    networkMode: "always",
    mutationFn: async () => {
      try {
        return await contracts.sign(contract.id, signaturePng(strokes, size!));
      } catch (error) {
        // Máy chủ có thể đã nhận chữ ký dù app chưa nhận được trả lời.
        await check();
        throw error;
      }
    },
    onSuccess: signed,
    onSettled: () => { active.current = false; },
  });
  const busy = sign.isPending;

  function submit() {
    if (active.current || offline || !accepted || !hasInk(strokes)) return;
    active.current = true;
    sign.mutate();
  }
  return (
    <Page tab edge still={still}>
      <Header title="Ký hợp đồng" backLabel="Quay lại hợp đồng" onBack={() => { if (!busy) back(); }} />
      <Sheet one flat style={{ gap: 20 }}>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: accepted, disabled: busy }} disabled={busy}
          accessibilityLabel="Tôi đã đọc, hiểu rõ và đồng ý với toàn bộ các điều khoản trong hợp đồng này." onPress={() => setAccepted(!accepted)}
          style={({ pressed }) => [styles.agree, pressed && { opacity: 0.7 }]}>
          <View style={[styles.box, accepted ? { backgroundColor: c.primary, borderColor: c.primary } : { borderColor: c.strongBorder }]}>
            {accepted && <Check size={18} color={c.onPrimary} />}
          </View>
          <Text style={[type.body, { flex: 1 }]}>Tôi đã đọc, hiểu rõ và đồng ý với toàn bộ các điều khoản trong hợp đồng này.</Text>
        </Pressable>
        <SignaturePad height={210} strokes={strokes} disabled={busy} onDrawing={setStill} onChange={(next, pad) => {
          sign.reset();
          setDrawing({ strokes: next, size: pad });
        }} />
        <Action label="Ký lại" disabled={busy || !strokes.length} icon={<RotateCcw size={20} color={busy || !strokes.length ? c.secondary : c.text} />}
          onPress={() => setDrawing({ strokes: [] })} />
        <View style={{ gap: 12 }}>
          {sign.error && <Notice>{keptMessage(sign.error, "gửi")}</Notice>}
          {offline && <Notice tone="offline">Đang mất mạng. Có mạng lại thì bạn ký tiếp, nét ký vẫn còn.</Notice>}
          <Action big tone="primary" label="Xác nhận ký" busy={busy} disabled={offline || !accepted || !hasInk(strokes)} onPress={submit} />
          <Text style={[type.small, { textAlign: "center" }]}>Sau khi ký, hợp đồng không sửa được nữa.</Text>
        </View>
      </Sheet>
    </Page>
  );
}

const styles = StyleSheet.create({
  agree: { flexDirection: "row", alignItems: "flex-start", gap: 14, minHeight: 48 },
  box: { width: 28, height: 28, borderRadius: 9, borderWidth: 2, alignItems: "center", justifyContent: "center" },
});
