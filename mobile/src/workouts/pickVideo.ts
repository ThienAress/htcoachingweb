import { File } from "expo-file-system";
import * as Picker from "expo-image-picker";
import { ApiError } from "../api/client";
import type { WorkoutVideo } from "../api/onlineWorkouts";
import { removeTemporary } from "../meals/pickPhoto";
import { whilePicking } from "../ui/systemPicker";

const maxBytes = 25 * 1024 * 1024;

/** Cùng giới hạn với trang web: tối đa 25 MB, riêng video khách tập dài 15 đến 20 giây, có sai số nhỏ. */
function problemOf({ uri, duration, fileSize }: Picker.ImagePickerAsset, demo: boolean) {
  const heavy = (fileSize ?? new File(uri).size) > maxBytes;
  if (demo) return heavy ? "Video nặng hơn 25 MB. Hãy cắt ngắn hoặc quay ở 720p rồi thử lại." : undefined;
  if (!duration) return "Không đọc được video. Hãy chọn video khác.";
  if (duration > 20_900) return "Video dài hơn 20 giây. Hãy cắt ngắn lại hoặc quay video mới.";
  if (duration < 14_500) return "Video ngắn hơn 15 giây. Hãy quay lâu hơn một chút để HLV xem rõ động tác.";
  if (heavy) return "Video nặng hơn 25 MB. Hãy chỉnh máy quay xuống 720p hoặc thấp hơn rồi quay lại.";
}

/** Quay hoặc chọn một video tập. Trả về undefined khi người dùng thôi không chọn. `demo` là video mẫu của HLV, dài bao lâu cũng được. */
export const pickVideo = (source: "camera" | "library", demo = false) => whilePicking(() => chooseVideo(source, demo));

async function chooseVideo(source: "camera" | "library", demo: boolean): Promise<WorkoutVideo | undefined> {
  if (source === "camera" && !(await Picker.requestCameraPermissionsAsync()).granted) {
    throw new ApiError("Hãy cho phép dùng máy ảnh trong cài đặt hoặc chọn video có sẵn.");
  }
  const options: Picker.ImagePickerOptions = {
    mediaTypes: ["videos"], allowsMultipleSelection: false, ...(!demo && { videoMaxDuration: 20 }),
    // iPhone: video dài thì cắt ngay trong bộ chọn, rồi thu nhỏ để không vượt 25 MB.
    allowsEditing: true, videoExportPreset: Picker.VideoExportPreset.H264_960x540,
    videoQuality: Picker.UIImagePickerControllerQualityType.VGA640x480,
  };
  const result = source === "camera"
    ? await Picker.launchCameraAsync(options)
    : await Picker.launchImageLibraryAsync(options);
  if (result.canceled) return;
  const asset = result.assets[0];
  if (!asset) throw new ApiError("Không đọc được video. Hãy chọn video khác.");
  const problem = problemOf(asset, demo);
  if (problem) {
    removeTemporary(asset.uri);
    throw new ApiError(problem);
  }
  const mov = /\.mov$/i.test(asset.uri);
  return { uri: asset.uri, name: mov ? "video.mov" : "video.mp4", type: mov ? "video/quicktime" : "video/mp4" };
}
