import { mealPhotoKey } from "@htcoaching/contracts";
import { randomUUID } from "expo-crypto";
import { Directory, File, Paths } from "expo-file-system";
import { openDatabaseSync } from "expo-sqlite";
import { ApiError } from "../api/client";
import { MealQueue } from "./queue";
import { createStorage } from "./storage";

const folder = () => new Directory(Paths.document, "pending-meals");
function file(key: string) {
  if (!mealPhotoKey.safeParse(key).success) throw new ApiError("Vui lòng chọn lại ảnh.", 400);
  return new File(folder(), key + ".jpg");
}

export function createLocalQueue() {
  return new MealQueue(() => createStorage(openDatabaseSync("meals.db"), {
    copy(source, key) {
      folder().create({ intermediates: true, idempotent: true });
      const original = new File(source);
      if (!original.exists || !original.size) throw new ApiError("Không đọc được ảnh. Hãy chọn lại ảnh bữa ăn.");
      if (original.size > 5 * 1024 * 1024) throw new ApiError("Vui lòng chọn ảnh nhỏ hơn 5 MB.");
      original.copySync(file(key));
    },
    uri(key) {
      const photo = file(key);
      if (!photo.exists) throw new ApiError("Không tìm thấy ảnh. Hãy chọn lại ảnh hoặc bỏ ảnh.", 400);
      return photo.uri;
    },
    prune(keep) {
      const directory = folder();
      if (!directory.exists) return;
      for (const item of directory.list()) {
        if (item instanceof File && item.name.endsWith(".jpg") && !keep.has(item.name.slice(0, -4))) item.delete();
      }
    },
  }), randomUUID);
}
