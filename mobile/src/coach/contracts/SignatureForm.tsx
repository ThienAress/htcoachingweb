import ImageIcon from "lucide-react-native/icons/image";
import RotateCcw from "lucide-react-native/icons/rotate-ccw";
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { userMessage } from "../../api/client";
import { pickSignature } from "../../contracts/pickSignature";
import { hasInk, type Stroke } from "../../contracts/signature";
import { SignaturePad, signaturePng, type PadSize } from "../../contracts/SignaturePad";
import { type, useTheme } from "../../theme";
import { Action, Notice } from "../../ui/controls";
import { Text } from "../../ui/Text";
import { useKept } from "../formWork";
import { PartFrame, usePartSave, type PartProps } from "./PartForm";

type Drawing = { strokes: Stroke[]; size?: PadSize; photo?: string; cleared?: boolean };
const blank: Drawing = { strokes: [] };

export function SignatureForm({ contract, close, reopen }: PartProps) {
  const c = useTheme();
  const form = usePartSave({ contract, close });
  const [drawing, setDrawing] = useKept("signature", blank);
  const [still, setStill] = useState(false);
  const [picking, setPicking] = useState(false);
  const [problem, setProblem] = useState("");
  const active = useRef(false);
  const { strokes, size, photo, cleared } = drawing;
  const image = photo ?? (cleared ? undefined : contract.coachSignature ?? undefined);
  const ready = strokes.length ? hasInk(strokes) : !!photo;
  const locked = form.busy || picking;

  function change(next: Drawing) {
    form.reset();
    setProblem("");
    setDrawing(next);
  }
  async function choose() {
    if (active.current) return;
    active.current = true;
    setPicking(true);
    setProblem("");
    try {
      const picked = await pickSignature();
      if (picked) change({ strokes: [], photo: picked });
    } catch (error) {
      setProblem(userMessage(error, "Không đọc được ảnh. Hãy chọn lại ảnh khác."));
    } finally {
      active.current = false;
      setPicking(false);
    }
  }
  return (
    <PartFrame title="Chữ ký của bạn" label="Dùng chữ ký này" form={form} still={still} disabled={!ready || locked}
      changed={!!strokes.length || !!photo} close={close} reopen={reopen}
      onSave={() => form.submit({ signature: strokes.length ? signaturePng(strokes, size!) : photo! })}>
      <Text style={type.body}>Chữ ký này nằm trên hợp đồng gửi khách và trong bản PDF hoàn tất.</Text>
      <SignaturePad height={190} strokes={strokes} image={image} disabled={locked} onDrawing={setStill}
        onChange={(next, pad) => change({ strokes: next, size: pad, cleared: true })} />
      {!!problem && <Notice>{problem}</Notice>}
      <View style={styles.row}>
        <Action label="Ký lại" disabled={locked || !(strokes.length || image)} style={styles.half}
          icon={<RotateCcw size={20} color={c.text} />} onPress={() => change({ strokes: [], cleared: true })} />
        <Action label="Chọn ảnh" busy={picking} disabled={locked} style={styles.half} icon={<ImageIcon size={20} color={c.text} />}
          onPress={() => { void choose(); }} />
      </View>
    </PartFrame>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  half: { flexGrow: 1, flexBasis: 130 },
});
