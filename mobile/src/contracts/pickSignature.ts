import { maxSignatureBytes } from "@htcoaching/contracts";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as Picker from "expo-image-picker";
import { ApiError } from "../api/client";
import { removeTemporary } from "../meals/pickPhoto";
import { whilePicking } from "../ui/systemPicker";

/** PNG giữ được nền trong suốt nên thử trước, nặng quá thì chuyển sang JPEG. */
const attempts = [[1, SaveFormat.PNG, 1], [1, SaveFormat.JPEG, 0.8], [0.6, SaveFormat.JPEG, 0.6]] as const;
const box = { width: 1200, height: 400 };

/** Ảnh chữ ký có sẵn trong máy, thu về vừa khung như trên web rồi trả thành chuỗi để gửi. */
export const pickSignature = () => whilePicking(async () => {
  const result = await Picker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsMultipleSelection: false, quality: 1, exif: false });
  if (result.canceled) return;
  const { uri, width, height } = result.assets[0]!;
  if (!width || !height) throw new ApiError("Không đọc được ảnh. Vui lòng chọn ảnh khác.");
  const fit = Math.min(1, box.width / width, box.height / height);
  try {
    for (const [ratio, format, compress] of attempts) {
      const context = ImageManipulator.manipulate(uri);
      try {
        const rendered = await context.resize({ width: Math.max(1, Math.round(width * fit * ratio)) }).renderAsync();
        try {
          const saved = await rendered.saveAsync({ format, compress, base64: true });
          removeTemporary(saved.uri);
          if (saved.base64 && saved.base64.length * 3 / 4 <= maxSignatureBytes) return `data:image/${format};base64,` + saved.base64;
        } finally {
          rendered.release();
        }
      } finally {
        context.release();
      }
    }
    throw new ApiError("Ảnh chữ ký quá nặng. Bạn chọn ảnh khác hoặc ký tay nhé.");
  } finally {
    removeTemporary(uri);
  }
});
