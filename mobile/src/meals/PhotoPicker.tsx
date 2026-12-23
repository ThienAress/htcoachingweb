import { Image } from "expo-image";
import ArrowLeft from "lucide-react-native/icons/arrow-left";
import Trash2 from "lucide-react-native/icons/trash-2";
import Camera from "lucide-react-native/icons/camera";
import ImageIcon from "lucide-react-native/icons/image";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { userMessage } from "../api/client";
import { useTheme } from "../theme";
import { Action, Notice } from "../ui/controls";
import { IconButton } from "../ui/Surfaces";
import { MealPhoto } from "./MealPhoto";
import { pickPhoto, removeTemporary } from "./pickPhoto";

export type SelectedPhoto = { source?: string; removed?: boolean; picking?: boolean };
type Props = {
  camera?: boolean;
  close: () => void;
  photo: SelectedPhoto;
  change: (next: SelectedPhoto) => void;
  storedId?: string;
  local?: string;
};

export function PhotoPicker({ camera, photo, change, storedId, local, close }: Props) {
  const c = useTheme();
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

  const visible = preview || (!photo.removed && storedId);
  return (
    <View style={[styles.hero, { backgroundColor: c.muted }, !!visible && { minHeight: 300 }]}>
      {preview ? (
        <Image source={{ uri: preview }} style={StyleSheet.absoluteFill} cachePolicy="none" contentFit="cover"
          accessible accessibilityLabel="Ảnh bữa ăn đã chọn" />
      ) : visible && storedId ? (
        <View style={StyleSheet.absoluteFill}>
          <MealPhoto cover key={storedId} id={storedId} label="bữa ăn đã lưu" />
        </View>
      ) : null}
      <View style={styles.top}>
        <IconButton label="Quay lại" onPress={close}><ArrowLeft size={24} color={c.text} /></IconButton>
        <Action label={visible ? "Chụp lại" : "Chụp ảnh"} small disabled={photo.picking}
          style={{ backgroundColor: c.surface }} onPress={() => choose("camera")}
          icon={<Camera color={c.text} size={18} />} />
      </View>
      <View style={[styles.actions, !!visible && { marginTop: "auto" }]}>
        <IconButton label="Chọn ảnh từ thư viện" disabled={photo.picking} onPress={() => choose("library")}>
          <ImageIcon color={c.text} size={22} />
        </IconButton>
        {!!visible && (
          <IconButton label="Bỏ ảnh" disabled={photo.picking} onPress={() => change({ removed: true })}>
            <Trash2 color={c.danger} size={20} />
          </IconButton>
        )}
      </View>
      {error ? <Notice>{error}</Notice> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { paddingLeft: 12, paddingRight: 16, paddingTop: 20, paddingBottom: 42, gap: 8 },
  top: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "flex-end" },
});
