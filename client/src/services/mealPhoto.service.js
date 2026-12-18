import api from "../utils/api";

export const getMealPhotoLink = async (photoId, signal) => {
  const { data } = await api.get(
    "/daily-journals/meal-photos/" + encodeURIComponent(photoId) + "/url",
    { signal },
  );
  return data.data;
};
