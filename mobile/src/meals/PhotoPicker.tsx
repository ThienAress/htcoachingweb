import { Image } from "expo-image";
import Camera from "lucide-react-native/icons/camera";
import ImageIcon from "lucide-react-native/icons/image";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { userMessage } from "../api/client";
import { color, radius, space, type } from "../theme";
import { Action, Notice } from "../ui/controls";
import { layout } from "../ui/QueryContent";
import { MealPhoto } from "./MealPhoto";
import { pickPhoto, removeTemporary } from "./pickPhoto";

export type SelectedPhoto = { source?: string; removed?: boolean; picking?: boolean };
type Props = {
  camera?: boolean;
  photo: SelectedPhoto;
  change: (next: SelectedPhoto) => void;
  storedId?: string;
  local?: string;
};

export function PhotoPicker({ camera, photo, change, storedId, local }: Props) {
  const [error, setError] = useState("");
  const mounted = useRef(true);
  const active = useRef(false);
  const preview = photo.source ?? (photo.removed ? undefined : local);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => () => removeTemporary(photo.source), [photo.source]);

  const openCamera = useEffectEvent(() => { void choose("camera"); });
  useEffect(() => {
    if (camera) openCamera();
  }, [camera]);

  async function choose(source: "camera" | "library") {
    if (active.current) return;
    active.current = true;
    change({ ...photo, picking: true });
    setError("");
    try {
      const selected = await pickPhoto(source);
      if (!mounted.current) return removeTemporary(selected);
      change(selected ? { source: selected } : photo);
    } catch (reason) {
      if (!mounted.current) return;
      change(photo);
      setError(userMessage(reason, "Không đọc được ảnh. Hãy chọn lại ảnh khác."));
    } finally {
      active.current = false;
    }
  }

  return (
    <View style={layout.stack}>
      <Text style={type.label}>Ảnh bữa ăn</Text>
      {preview ? <Image source={{ uri: preview }} style={styles.preview} cachePolicy="none" contentFit="contain"
        accessible accessibilityLabel="Ảnh bữa ăn đã chọn" /> :
        !photo.removed && storedId ? <MealPhoto key={storedId} id={storedId} label="bữa ăn đã lưu" /> : null}
      <View style={styles.actions}>
        <Action label="Chụp ảnh" disabled={photo.picking} onPress={() => choose("camera")}
          icon={<Camera color={color.text} size={20} />} />
        <Action label="Thư viện" accessibilityLabel="Chọn ảnh từ thư viện" disabled={photo.picking}
          onPress={() => choose("library")} icon={<ImageIcon color={color.text} size={20} />} />
      </View>
      {(preview || (!photo.removed && storedId)) && (
        <Action label="Bỏ ảnh" tone="danger" disabled={photo.picking} onPress={() => change({ removed: true })} />
      )}
      {error ? <Notice>{error}</Notice> : null}
    </View>
  );
}
const styles = StyleSheet.create({
  preview: { width: "100%", aspectRatio: 4 / 3, backgroundColor: color.muted, borderRadius: radius.lg },
  actions: { flexDirection: "row", gap: space.sm, flexWrap: "wrap" },
});
