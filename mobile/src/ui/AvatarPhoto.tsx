import { Image } from "expo-image";
import { useState } from "react";
import { StyleSheet } from "react-native";

/** Ảnh phủ lên chữ cái đầu của tên. Chưa có ảnh hoặc không tải được thì vẫn thấy chữ. */
export function AvatarPhoto({ uri }: { uri?: string }) {
  const [failed, setFailed] = useState<string>();
  if (!uri || uri === failed) return null;
  return <Image source={{ uri }} style={styles.photo} contentFit="cover" accessible={false} onError={() => setFailed(uri)} />;
}

const styles = StyleSheet.create({ photo: { ...StyleSheet.absoluteFill, borderRadius: 999 } });
