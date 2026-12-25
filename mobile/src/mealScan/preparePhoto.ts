import { File } from "expo-file-system";
import { ImageManipulator, SaveFormat, type ImageRef } from "expo-image-manipulator";
import { ApiError } from "../api/client";
import { removeTemporary } from "../meals/pickPhoto";
import { assess, measureJpeg } from "./imageQuality";

const limit = 300 * 1024;

async function resize(image: ImageRef, edge: number, compress: number) {
  const context = ImageManipulator.manipulate(image);
  try {
    const ratio = Math.min(1, edge / Math.max(image.width, image.height));
    context.resize({
      width: Math.max(3, Math.round(image.width * ratio)),
      height: Math.max(3, Math.round(image.height * ratio)),
    });
    const rendered = await context.renderAsync();
    try {
      return await rendered.saveAsync({ format: SaveFormat.JPEG, compress });
    } finally {
      rendered.release();
    }
  } finally {
    context.release();
  }
}

function fits(uri: string) {
  const bytes = new File(uri).size;
  return bytes > 0 && bytes <= limit;
}

async function compress(image: ImageRef, source: string) {
  if (fits(source)) return source;
  for (const edge of [1280, 1024, 800, 640]) {
    const { uri } = await resize(image, edge, edge > 1000 ? 0.68 : 0.58);
    if (fits(uri)) return uri;
    removeTemporary(uri);
  }
  throw new ApiError("Ảnh vẫn quá lớn. Hãy thử chụp gần món ăn hơn.");
}

// Đầu vào đã qua bộ chọn ảnh bữa ăn, mã hoá JPEG và bỏ EXIF.
export async function preparePhoto(source: string) {
  const context = ImageManipulator.manipulate(source);
  try {
    const image = await context.renderAsync();
    try {
      const sample = await resize(image, 160, 1);
      try {
        const metrics = measureJpeg(await new File(sample.uri).bytes());
        const quality = assess(image.width, image.height, metrics);
        if (quality.blocked) throw new ApiError(quality.blocked);
        const uri = await compress(image, source);
        // Chỉ giữ ảnh thu nhỏ trong bộ nhớ khi xem kết quả, tệp tạm vẫn được xóa ngay sau khi quét.
        let preview: string | undefined;
        try {
          preview = "data:image/jpeg;base64," + await new File(uri).base64();
        } catch {
          // Vẫn có thể gửi tệp khi không đọc được bản xem trước.
        }
        return { uri, warnings: quality.warnings, preview };
      } finally {
        removeTemporary(sample.uri);
      }
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
}
