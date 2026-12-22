import { mealPhotoUrlResponse } from "@htcoaching/contracts";
import api from "../utils/api";

export const getMealPhotoLink = async (photoId, signal) => {
  const { data } = await api.get(
    "/daily-journals/meal-photos/" + encodeURIComponent(photoId) + "/url",
    { signal },
  );
  // Trình đọc ảnh trên web chỉ nhận phần dữ liệu liên kết từ phản hồi Axios.
  return mealPhotoUrlResponse.shape.data.parse(data.data);
};
